// -----------------------------------------------------------------------------
// The hub: one Z-Way server, its devices discovered and published to Gladys,
// read on a timer of the container (`GET /devices?since=`: only what changed),
// their states published when they change, the presses of remotes and scenes
// turned into scene events, and the commands of Gladys sent to Z-Way.
//
// Why a timer: Z-Way pushes nothing to a client of its HTTP API, and Gladys
// never polls these devices (should_poll: false; Gladys 5.2 also never polls
// a device created without it, Gladys#3198).
// -----------------------------------------------------------------------------

import { DEVICE_TRANSPORTS, createLogger } from '@gladysassistant/integration-sdk';
import { buildDevice, deviceIds, zwayName } from './devices.js';
import { ZwayClient } from './zway/client.js';
import { PRESS_COMMANDS, pressOf, profileOf } from './zway/profiles.js';
import {
  ACTION_TEXT,
  ActionFailure,
  CONNECTION_TEXT,
  ERROR_TEXT,
  REPORT_TEXT,
  each,
  pick,
} from './texts.js';

const logger = createLogger({ name: 'zway-hub' });

export const WIDGET_KEY = 'zway_status';

// Scene trigger keys (manifest `scene_triggers`): permanent once published.
export const TRIGGERS = Object.freeze({ BUTTON_PRESSED: 'button_pressed' });
export { PRESS_COMMANDS };

// A battery at or below this level counts as low in the widget.
export const LOW_BATTERY = 20;

export const HUB_TIMINGS = {
  // A command is followed by a reading this soon, to show its effect.
  afterCommandMs: 1_500,
  // Every device is read in full this often (not only the changed ones), so
  // Gladys gets its unchanged values again (it shows "no recent value" after
  // 48 h) and a missed change is caught up.
  fullReadMs: 6 * 60 * 60_000,
};

const sameConnection = (a, b) =>
  a &&
  b &&
  a.url === b.url &&
  a.username === b.username &&
  a.password === b.password &&
  a.token === b.token;

const normalize = (text) =>
  String(text ?? '')
    .trim()
    .replace(/\s+/g, ' ')
    .toLowerCase();

const isFailed = (raw) => raw?.metrics?.isFailed === true;

export class ZwayHub {
  /**
   * @param {object} options
   * @param {object} options.gladys GladysIntegration (or the SDK's fake Gladys)
   * @param {Function} [options.request] HTTP seam (src/zway/http.js)
   * @param {boolean} [options.timers] periodic timers (off in tests)
   * @param {object} [options.timings] HUB_TIMINGS overrides
   * @param {() => number} [options.now]
   */
  constructor({ gladys, request, timers = true, timings, now }) {
    this.gladys = gladys;
    this.request = request;
    this.timersEnabled = timers;
    this.timings = { ...HUB_TIMINGS, ...timings };
    this.now = now ?? (() => Date.now());
    this.config = null;
    this.client = null;
    /** Every Z-Way device of the last reading, by Z-Way id. */
    this.raw = new Map();
    /** The devices published to Gladys, by Gladys external id. */
    this.known = new Map();
    this.discovered = false;
    this.cursor = null; // `updateTime` of the last answer, for `?since=`
    this.fullReadAt = 0;
    this.readAt = 0;
    this.error = null; // { kind, message } of the last failed request
    this.pressSeen = new Map(); // Z-Way id → { at, metrics } of the remote last read
    this.transports = new Map();
    this.connection = null;
    this.summaryKey = null;
    this.pollTimer = null;
    this.soonTimer = null;
    this.cycling = null;
    this.wasConnected = false;
    this.stopped = false;
    /** Problems already logged at their level, by key: repeats go to debug. */
    this.warned = new Set();
  }

  // --- Logs ------------------------------------------------------------------------
  // Info keeps the lifecycle only (Z-Way connected, lost, back, user commands).
  // A problem that repeats every cycle is logged once, then at debug until it
  // clears. LOG_LEVEL=debug shows everything.

  problem(key, message, level = 'warn') {
    if (this.warned.has(key)) {
      logger.debug(message);
      return;
    }
    this.warned.add(key);
    logger[level](message);
  }

  resolved(key, message) {
    if (this.warned.delete(key) && message) {
      logger.info(message);
    }
  }

  // --- Lifecycle ---------------------------------------------------------------------

  async start(config) {
    await this.reconfigure(config);
  }

  /** Gladys reconnected (it restarted): send everything again. */
  async resync(config) {
    this.transports.clear();
    this.connection = null;
    this.summaryKey = null;
    this.gladys.forgetPublishedStates();
    await this.reconfigure(config);
  }

  async reconfigure(config) {
    const previous = this.config;
    this.config = config;
    if (!sameConnection(previous, config) || !this.client) {
      this.client = config.url
        ? new ZwayClient({
            url: config.url,
            username: config.username,
            password: config.password,
            token: config.token,
            request: this.request,
            now: this.now,
          })
        : null;
      this.error = null;
      this.raw.clear();
      this.pressSeen.clear();
    }
    try {
      await this.freshDiscovery();
    } finally {
      // Even after a failure (Gladys refusing the devices...): the next
      // readings try again.
      this.schedulePoll();
    }
  }

  /**
   * Discover again, after the reading in progress if any: that one may have
   * been built with the previous configuration (a door lock still controllable).
   */
  async freshDiscovery() {
    await this.cycling?.catch(() => {});
    this.discovered = false;
    await this.cycle();
  }

  async stop() {
    this.stopped = true;
    clearTimeout(this.pollTimer);
    clearTimeout(this.soonTimer);
    await this.cycling?.catch(() => {});
  }

  schedulePoll() {
    clearTimeout(this.pollTimer);
    if (!this.timersEnabled || this.stopped || !this.config) {
      return;
    }
    this.pollTimer = setTimeout(async () => {
      try {
        await this.cycle();
        this.resolved('cycle', 'Reading cycle works again');
      } catch (err) {
        this.problem('cycle', `Reading cycle failed: ${err.message}`, 'error');
      }
      this.schedulePoll();
    }, this.config.pollIntervalMs);
  }

  /** One reading soon (after a command), on top of the regular timer. */
  scheduleSoon() {
    clearTimeout(this.soonTimer);
    if (!this.timersEnabled || this.stopped) {
      return;
    }
    this.soonTimer = setTimeout(() => {
      this.cycle().catch((err) => logger.debug(`Reading after a command failed: ${err.message}`));
    }, this.timings.afterCommandMs);
    this.soonTimer.unref?.();
  }

  /** Discover when not done yet, then read. Concurrent calls share the work. */
  cycle() {
    this.cycling ??= (async () => {
      try {
        if (!this.client) {
          await this.publishNoServer();
          return;
        }
        if (!this.discovered) {
          await this.discover();
        } else {
          await this.poll();
        }
      } finally {
        this.cycling = null;
      }
    })();
    return this.cycling;
  }

  async publishNoServer() {
    this.known.clear();
    this.raw.clear();
    await this.gladys.publishDiscoveredDevices([]);
    await this.publishConnectionStatus();
  }

  // --- Discovery -----------------------------------------------------------------------

  /**
   * Read every device and the rooms of Z-Way, publish the devices, then
   * their states. A failure is reported, not thrown: the next cycle tries again.
   * @returns {Promise<boolean>}
   */
  async discover() {
    let list;
    let rooms;
    try {
      [list, rooms] = await Promise.all([
        this.client.listDevices(),
        this.client.listLocations().catch((err) => {
          // Rooms are a hint only: a user without access to them still works.
          logger.debug(`Rooms unavailable: ${err.message}`);
          return [];
        }),
      ]);
    } catch (err) {
      if (!err.kind) {
        throw err;
      }
      await this.failed(err);
      return false;
    }
    const roomNames = new Map(
      rooms
        .filter((room) => room && room.id !== 0 && typeof room.title === 'string')
        .map((room) => [room.id, room.title.trim()]),
    );
    const known = new Map();
    const devices = [];
    this.raw.clear();
    for (const raw of list.devices) {
      if (!raw || typeof raw.id !== 'string' || !raw.id) {
        continue;
      }
      this.raw.set(raw.id, raw);
      if (raw.permanently_hidden === true) {
        continue;
      }
      const profile = profileOf(raw, { lockControl: this.config.lockControl });
      if (!profile) {
        continue;
      }
      const payload = buildDevice(this.gladys, raw, profile, {
        language: this.config.language,
        room: roomNames.get(raw.location),
      });
      const ids = deviceIds(this.gladys, raw.id);
      known.set(payload.external_id, {
        id: raw.id,
        profile,
        features: new Map(profile.features.map((spec) => [ids.feature(spec.key), spec])),
      });
      devices.push(payload);
    }
    devices.sort((a, b) => a.name.localeCompare(b.name));
    this.known = known;
    this.cursor = list.updateTime;
    this.fullReadAt = this.now();
    this.readAt = this.now();
    await this.gladys.publishDiscoveredDevices(devices);
    this.discovered = true;
    await this.succeeded(`Z-Way devices found: ${devices.length} for Gladys`);
    await this.afterRead([...this.raw.values()], { presses: false });
    return true;
  }

  /** "Search" in the Discovery tab, or a new configuration. */
  async rediscover() {
    if (!this.client) {
      await this.publishNoServer();
      return;
    }
    await this.freshDiscovery();
    if (this.error) {
      // The Discovery tab shows the reason.
      throw new Error(pick(ERROR_TEXT[this.error.kind] ?? ERROR_TEXT.api, this.config.language));
    }
  }

  /** A device deleted in Gladys: its transport badge is sent again if it comes back. */
  forgetDevice(device) {
    this.transports.delete(device.external_id);
    this.gladys.requestWidgetRefresh(WIDGET_KEY);
  }

  /**
   * The user added (or updated) a device: Gladys dropped what was sent
   * before, send it again.
   */
  async onDeviceCreated(device) {
    const entry = this.known.get(device.external_id);
    if (!entry) {
      return;
    }
    const raw = this.raw.get(entry.id);
    if (raw) {
      await this.afterRead([raw], { presses: false });
    }
    this.gladys.requestWidgetRefresh(WIDGET_KEY);
  }

  // --- Reading -----------------------------------------------------------------------------

  /** The devices the user added to Gladys, with what the discovery knows of them. */
  createdDevices() {
    const created = [];
    for (const device of this.gladys.devices ?? []) {
      const entry = this.known.get(device.external_id);
      if (entry) {
        created.push({ gladysDevice: device, ...entry, raw: this.raw.get(entry.id) });
      }
    }
    return created;
  }

  /** Gladys asks for a refresh (onPoll): read now, unless a reading is recent. */
  async pollDevice() {
    if (this.now() - this.readAt < this.config.pollIntervalMs / 2) {
      return;
    }
    await this.cycle();
  }

  async poll() {
    const full = this.now() - this.fullReadAt >= this.timings.fullReadMs || this.cursor === null;
    let list;
    try {
      list = await this.client.listDevices(full ? undefined : this.cursor);
    } catch (err) {
      if (!err.kind) {
        throw err;
      }
      await this.failed(err);
      return;
    }
    if (list.structureChanged) {
      // A device was added to or removed from Z-Way: discover again.
      logger.info('Z-Way devices changed: discovering again');
      this.discovered = false;
      await this.discover();
      return;
    }
    if (full) {
      // Every value is sent again, changed or not (Gladys shows "no recent
      // value" after 48 h).
      this.fullReadAt = this.now();
      this.gladys.forgetPublishedStates();
    }
    this.readAt = this.now();
    if (list.updateTime !== null) {
      this.cursor = list.updateTime;
    }
    const changed = list.devices.filter((raw) => raw && typeof raw.id === 'string');
    for (const raw of changed) {
      this.raw.set(raw.id, raw);
    }
    await this.succeeded();
    await this.afterRead(changed, { presses: true });
  }

  /** States, presses, transports and widget after a reading of `devices`. */
  async afterRead(devices, { presses }) {
    const ids = new Set(devices.map((raw) => raw.id));
    const created = this.createdDevices().filter((entry) => ids.has(entry.id) && entry.raw);
    await this.publishStates(created);
    await this.trackPresses(devices, { fire: presses });
    await this.publishTransports();
    this.refreshWidgetIfChanged();
  }

  async succeeded(discoveryMessage) {
    if (this.error) {
      logger.info('Z-Way answers again');
    } else if (!this.wasConnected) {
      logger.info('Connected to Z-Way');
    }
    if (discoveryMessage) {
      logger.info(discoveryMessage);
    }
    this.wasConnected = true;
    const hadError = Boolean(this.error);
    this.error = null;
    await this.publishConnectionStatus();
    if (hadError) {
      this.gladys.requestWidgetRefresh(WIDGET_KEY);
    }
  }

  async failed(err) {
    const previous = this.error?.kind;
    this.error = { kind: err.kind, message: err.message };
    // One line when the problem starts or changes, not one per reading.
    if (previous !== err.kind) {
      logger.warn(`Z-Way: ${err.message}`);
    } else {
      logger.debug(`Z-Way: ${err.message} (again)`);
    }
    await this.publishConnectionStatus();
    if (previous !== err.kind) {
      this.gladys.requestWidgetRefresh(WIDGET_KEY);
    }
  }

  async publishStates(created) {
    const states = [];
    for (const { features, raw } of created) {
      const metrics = raw.metrics ?? {};
      for (const [externalId, spec] of features) {
        if (!spec.value) {
          continue;
        }
        const value = spec.value(metrics);
        if (value !== null && value !== undefined) {
          states.push({ device_feature_external_id: externalId, state: value });
        }
      }
    }
    if (states.length === 0) {
      return;
    }
    try {
      await this.gladys.publishChangedStates(states, { heartbeat: this.timings.fullReadMs });
      this.resolved('states', 'Gladys accepts the states again');
    } catch (err) {
      this.problem('states', `States refused by Gladys: ${err.message}`);
    }
  }

  /**
   * A press is a newer `updateTime` on a remote (switchControl, or a Central
   * Scene sensorDiscrete) whose press metrics changed (pressOf). Every remote
   * read is remembered, added to Gladys or not, so an old press is never
   * replayed: only the presses of a short reading of added remotes fire.
   */
  async trackPresses(devices, { fire }) {
    const created = new Map(this.createdDevices().map((entry) => [entry.id, entry]));
    for (const raw of devices) {
      const entry = this.known.get(deviceIds(this.gladys, raw.id).device);
      if (!entry?.profile.press) {
        continue;
      }
      const at = Number(raw.updateTime) || 0;
      const previous = this.pressSeen.get(raw.id);
      this.pressSeen.set(raw.id, { at, metrics: { ...raw.metrics } });
      const target = created.get(raw.id);
      if (!fire || !target || !previous || at <= previous.at) {
        continue;
      }
      const { gladysDevice, features } = target;
      const press = pressOf(raw, previous.metrics);
      if (!press) {
        logger.debug(`${raw.id}: change without a known press ignored`);
        continue;
      }
      // Gladys keeps the button state: one state per press.
      const [externalId] = features.keys();
      try {
        await this.gladys.publishStates([
          { device_feature_external_id: externalId, state: press.status },
        ]);
      } catch (err) {
        this.problem('states', `States refused by Gladys: ${err.message}`);
      }
      try {
        await this.gladys.publishSceneEvent(TRIGGERS.BUTTON_PRESSED, {
          device: gladysDevice.external_id,
          device_name: gladysDevice.name ?? zwayName(raw),
          command: press.command,
          button: press.button,
          count: press.count,
        });
        this.resolved('scene-event', 'Gladys accepts the scene events again');
      } catch (err) {
        this.problem('scene-event', `Scene event refused by Gladys: ${err.message}`);
      }
    }
  }

  async publishTransports() {
    const entries = [];
    for (const { gladysDevice, raw } of this.createdDevices()) {
      if (!raw) {
        continue;
      }
      const transport = isFailed(raw) ? DEVICE_TRANSPORTS.UNREACHABLE : DEVICE_TRANSPORTS.LOCAL;
      if (this.transports.get(gladysDevice.external_id) !== transport) {
        entries.push({ external_id: gladysDevice.external_id, transport });
      }
    }
    for (let at = 0; at < entries.length; at += 100) {
      const batch = entries.slice(at, at + 100);
      try {
        await this.gladys.publishTransports(batch);
        for (const entry of batch) {
          this.transports.set(entry.external_id, entry.transport);
        }
        this.resolved('transports', 'Gladys accepts the transports again');
      } catch (err) {
        this.problem('transports', `Transports refused by Gladys: ${err.message}`);
      }
    }
  }

  // --- Connection status and summary --------------------------------------------------------

  connectionStatus() {
    if (!this.config?.url) {
      return {
        connected: false,
        message: this.config?.hostTyped ? CONNECTION_TEXT.invalidHost : CONNECTION_TEXT.noHost,
      };
    }
    if (this.error) {
      return { connected: false, message: ERROR_TEXT[this.error.kind] ?? ERROR_TEXT.api };
    }
    return { connected: true };
  }

  async publishConnectionStatus() {
    const status = this.connectionStatus();
    const key = JSON.stringify(status);
    if (key === this.connection) {
      return;
    }
    try {
      await this.gladys.setConnectionStatus(status.connected, status.message);
      this.connection = key;
      this.resolved('connection-status');
    } catch (err) {
      this.problem('connection-status', `Connection status refused by Gladys: ${err.message}`);
    }
  }

  /** What the widget shows: counts over the devices added to Gladys. */
  summary() {
    const created = this.createdDevices().filter((entry) => entry.raw);
    let failed = 0;
    let lowBattery = 0;
    let open = 0;
    for (const { raw, profile, features } of created) {
      if (isFailed(raw)) {
        failed += 1;
      }
      const level = raw.metrics?.level;
      if (profile.kind === 'battery' && typeof level === 'number' && level <= LOW_BATTERY) {
        lowBattery += 1;
      }
      const [spec] = features.values();
      if (spec?.category === 'opening-sensor' && spec.value(raw.metrics ?? {}) === 0) {
        open += 1;
      }
    }
    return {
      configured: Boolean(this.config?.url),
      error: this.error,
      read: this.discovered,
      devices: created.length,
      failed,
      lowBattery,
      open,
    };
  }

  refreshWidgetIfChanged() {
    const key = JSON.stringify(this.summary());
    if (key !== this.summaryKey) {
      this.summaryKey = key;
      this.gladys.requestWidgetRefresh(WIDGET_KEY);
    }
  }

  // --- Commands ----------------------------------------------------------------------------------

  requireClient() {
    if (!this.client) {
      throw new ActionFailure(ACTION_TEXT.notConfigured);
    }
    return this.client;
  }

  /** The error of Gladys for a failed Z-Way request (red, in every language). */
  failure(err) {
    if (err.kind) {
      return new ActionFailure(ERROR_TEXT[err.kind] ?? ERROR_TEXT.api);
    }
    return err;
  }

  /** A Gladys command on a feature. */
  async setValue(device, feature, value) {
    const language = this.config?.language;
    const client = this.client;
    if (!client) {
      throw new Error(pick(ACTION_TEXT.notConfigured, language));
    }
    const entry = this.known.get(device.external_id);
    const spec = entry?.features.get(feature.external_id);
    if (!entry || !spec) {
      throw new Error(pick(ACTION_TEXT.unknownDevice, language));
    }
    if (!spec.write) {
      throw new Error(pick(ACTION_TEXT.readOnly, language));
    }
    if (entry.profile.kind === 'lock' && !this.config.lockControl) {
      // Defense in depth: a device published before the option was turned off.
      throw new Error(pick(ACTION_TEXT.readOnly, language));
    }
    const { command, params } = spec.write(value);
    try {
      await client.command(entry.id, command, params);
    } catch (err) {
      if (err.kind) {
        logger.warn(`${entry.id}: command refused: ${err.message}`);
        throw new Error(pick(ERROR_TEXT[err.kind] ?? ERROR_TEXT.api, language), { cause: err });
      }
      throw err;
    }
    logger.info(`${entry.id}: ${spec.key} set to ${value} (${command})`);
    this.scheduleSoon();
  }

  /**
   * Activate a scene of Z-Way (a toggleButton device: the scenes of the
   * Scenes app, the scene buttons of other apps), by name (case and spaces
   * ignored) or by Z-Way id. It need not be added to Gladys.
   * @returns {Promise<{ id: string, name: string }>}
   */
  async activateScene(reference) {
    const client = this.requireClient();
    const wanted =
      typeof reference === 'string' || typeof reference === 'number'
        ? String(reference).trim()
        : '';
    if (!wanted) {
      throw new ActionFailure(ACTION_TEXT.noScene);
    }
    let scene;
    try {
      const { devices } = await client.listDevices();
      const scenes = devices.filter((raw) => raw?.deviceType === 'toggleButton');
      scene =
        scenes.find((raw) => normalize(raw.metrics?.title) === normalize(wanted)) ??
        scenes.find((raw) => raw.id === wanted);
      if (!scene) {
        throw new ActionFailure(each(ACTION_TEXT.sceneNotFound, (text) => text(wanted)));
      }
      await client.command(scene.id, 'on');
    } catch (err) {
      if (err.kind) {
        logger.warn(`Scene "${wanted}": ${err.message}`);
      }
      throw this.failure(err);
    }
    const name = zwayName(scene);
    logger.info(`Z-Way scene "${name}" activated`);
    this.scheduleSoon();
    return { id: scene.id, name };
  }

  // --- Reports ------------------------------------------------------------------------------------

  /** "Test the connection": discover now and report in every language. */
  async testConnection() {
    if (!this.client) {
      throw new ActionFailure(this.connectionStatus().message);
    }
    await this.freshDiscovery();
    if (this.error) {
      throw new ActionFailure(ERROR_TEXT[this.error.kind] ?? ERROR_TEXT.api);
    }
    const scenes = [...this.raw.values()].filter((raw) => raw.deviceType === 'toggleButton').length;
    return each(REPORT_TEXT, (text) => text(this.known.size, scenes));
  }
}
