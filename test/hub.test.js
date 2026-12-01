// -----------------------------------------------------------------------------
// The hub against the fake Z-Way: discovery, states, `?since=` readings,
// commands, presses, errors and authentication.
// -----------------------------------------------------------------------------

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ERROR_TEXT } from '../src/texts.js';
import { OPENING } from '../src/zway/profiles.js';
import {
  DEFAULT_TEST_CONFIG,
  FakeZway,
  ZWAVE_DEVICES,
  create,
  createAll,
  createWorld,
  discovered,
  idsOf,
} from './helpers/world.js';

const PLUG = 'ZWayVDev_zway_2-0-37';
const POWER = 'ZWayVDev_zway_2-0-50-2';
const DOOR = 'ZWayVDev_zway_5-0-113-6-Door-A';
const DIMMER = 'ZWayVDev_zway_3-0-38';
const SHUTTER = 'ZWayVDev_zway_4-0-38';
const LOCK = 'ZWayVDev_zway_10-0-98';
const REMOTE = 'ZWayVDev_zway_Remote_11-0-0-1';
const RGB = 'ZWayVDev_zway_12-0-51-rgb';
const THERMOSTAT = 'ZWayVDev_zway_9-0-67-1';
const SCENE = 'Code_Device_toggleButton_28';

const feature = (world, id, key) => idsOf(world, id).feature(key);
const setValue = (world, id, key, value) => {
  const device = discovered(world, id);
  const target = device.features.find((f) => f.external_id === feature(world, id, key));
  return world.fake.setValue(device, target, value);
};

test('discovery: one device per Z-Way device Gladys can show, with its room', async (t) => {
  const world = await createWorld();
  t.after(() => world.app.stop());
  const ids = world.fake.discoveredDevices.map((device) => device.params[0].value);
  // Hidden, unknown (seismic, text) and summary devices are left out.
  for (const id of [
    'ZWayVDev_zway_15-0-37',
    'ZWayVDev_zway_13-0-49-56',
    'InfoWidget_4_Int',
    'BatteryPolling_6',
    // A virtual "energy" sensor in °C has no Gladys type.
    'Code_Device_sensorMultilevel_27',
  ]) {
    assert.ok(!ids.includes(id), id);
  }
  assert.ok(ids.includes(PLUG) && ids.includes(SCENE) && ids.includes('DummyDevice_14'));
  const plug = discovered(world, PLUG);
  assert.equal(plug.name, 'Wall Plug (2.0.1)');
  assert.equal(plug.should_poll, false);
  assert.deepEqual(plug.params, [
    { name: 'ZWAY_ID', value: PLUG },
    { name: 'ZWAY_ROOM', value: 'Living room' },
  ]);
  assert.equal(plug.external_id, 'ext:test-integration:zway:ZWayVDev_zway_2-0-37');
  assert.equal(world.fake.connectionStatus.connected, true);
});

test('states: published for the devices added, and again when one is added', async (t) => {
  const world = await createWorld();
  t.after(() => world.app.stop());
  assert.equal(world.fake.states.length, 0, 'nothing before a device is added');
  await create(world, [PLUG, POWER, DOOR, THERMOSTAT]);
  assert.equal(world.fake.lastState(feature(world, PLUG, 'state')), 1);
  assert.equal(world.fake.lastState(feature(world, POWER, 'level')), 42.7);
  assert.equal(world.fake.lastState(feature(world, THERMOSTAT, 'setpoint')), 20.5);
  // Z-Way "on" is an open door; Gladys says 0 for open.
  assert.equal(world.fake.lastState(feature(world, DOOR, 'state')), OPENING.OPEN);
  world.zway.update(DOOR, { level: 'off' });
  await world.hub.cycle();
  assert.equal(world.fake.lastState(feature(world, DOOR, 'state')), OPENING.CLOSED);
  assert.ok(world.fake.widgetRefreshes.includes('zway_status'));
});

test('readings: only what changed since the last one, every value again after the full read', async (t) => {
  const world = await createWorld();
  t.after(() => world.app.stop());
  await createAll(world);
  const before = world.fake.states.length;
  await world.hub.cycle();
  assert.match(world.zway.requests.at(-1).url, /\/devices\?since=\d+$/);
  assert.equal(world.fake.states.length, before, 'nothing changed, nothing sent');
  world.zway.update(POWER, { level: 50 });
  await world.hub.cycle();
  assert.equal(world.fake.states.length, before + 1);
  assert.equal(world.fake.lastState(feature(world, POWER, 'level')), 50);
  world.clock.advance(world.hub.timings.fullReadMs);
  await world.hub.cycle();
  assert.match(world.zway.requests.at(-1).url, /\/devices$/);
  assert.ok(world.fake.states.length > before + 10, 'the heartbeat sends every value again');
});

test('a device added in Z-Way is discovered at the next reading', async (t) => {
  const world = await createWorld();
  t.after(() => world.app.stop());
  const count = world.fake.discoveredDevices.length;
  world.zway.add({
    ...world.zway.device(PLUG),
    id: 'ZWayVDev_zway_30-0-37',
    metrics: { level: 'off', title: 'New plug' },
  });
  await world.hub.cycle();
  assert.equal(world.fake.discoveredDevices.length, count + 1);
  world.zway.remove('ZWayVDev_zway_30-0-37');
  await world.hub.cycle();
  assert.equal(world.fake.discoveredDevices.length, count);
});

test('commands: switch, dimmer, shutter, color and set point', async (t) => {
  const world = await createWorld();
  t.after(() => world.app.stop());
  await createAll(world);
  const cases = [
    [PLUG, 'state', 0, { command: 'off', params: {} }],
    [DIMMER, 'brightness', 100, { command: 'exact', params: { level: '99' } }],
    [DIMMER, 'power', 1, { command: 'on', params: {} }],
    [SHUTTER, 'position', 40, { command: 'exact', params: { level: '40' } }],
    [SHUTTER, 'state', 1, { command: 'up', params: {} }],
    [SHUTTER, 'state', -1, { command: 'down', params: {} }],
    [SHUTTER, 'state', 0, { command: 'stop', params: {} }],
    [RGB, 'color', 0x00ff80, { command: 'exact', params: { red: '0', green: '255', blue: '128' } }],
    [THERMOSTAT, 'setpoint', 21.5, { command: 'exact', params: { level: '21.5' } }],
    [SCENE, 'push', 1, { command: 'on', params: {} }],
  ];
  for (const [id, key, value, expected] of cases) {
    const ack = await setValue(world, id, key, value);
    assert.equal(ack.success, true, `${id} ${key}: ${ack.error}`);
    assert.deepEqual(world.zway.commands.at(-1), { id, ...expected }, `${id} ${key}`);
  }
  await world.hub.cycle();
  assert.equal(world.fake.lastState(feature(world, DIMMER, 'brightness')), 100);
});

test('door locks: read-only unless the user allows control', async (t) => {
  const world = await createWorld();
  t.after(() => world.app.stop());
  await create(world, [LOCK]);
  const lock = discovered(world, LOCK).features[0];
  assert.equal(lock.read_only, true);
  assert.equal(world.fake.lastState(lock.external_id), 1, 'locked');
  const ack = await setValue(world, LOCK, 'state', 0);
  assert.equal(ack.success, false);
  assert.equal(world.zway.commands.length, 0);

  const allowed = await createWorld({ config: { ...DEFAULT_TEST_CONFIG, lock_control: true } });
  t.after(() => allowed.app.stop());
  await create(allowed, [LOCK]);
  assert.equal(discovered(allowed, LOCK).features[0].read_only, false);
  assert.equal((await setValue(allowed, LOCK, 'state', 0)).success, true);
  assert.deepEqual(allowed.zway.commands.at(-1), { id: LOCK, command: 'open', params: {} });
});

test('a command on a device removed from Z-Way fails with a clear message', async (t) => {
  const world = await createWorld();
  t.after(() => world.app.stop());
  await create(world, [PLUG]);
  world.zway.devices.delete(PLUG);
  const ack = await setValue(world, PLUG, 'state', 1);
  assert.equal(ack.success, false);
  assert.match(JSON.stringify(ack.error), /no longer exists in Z-Way/);
});

const CENTRAL = 'ZWayVDev_zway_16-0-91-DS';

test('presses: each change of a remote fires the trigger, an old one never', async (t) => {
  const world = await createWorld();
  t.after(() => world.app.stop());
  await create(world, [REMOTE, CENTRAL]);
  await world.hub.cycle();
  assert.equal(world.fake.sceneEvents.length, 0, 'the presses of the fixtures are old');
  world.zway.update(REMOTE, { level: 'off' });
  await world.hub.cycle();
  // The same command again changes nothing in Z-Way: no event (a limit of Z-Way).
  world.zway.update(REMOTE, { level: 'off' });
  await world.hub.cycle();
  world.zway.update(REMOTE, { change: 'upstart' });
  await world.hub.cycle();
  world.zway.update(REMOTE, { level: 'on' });
  await world.hub.cycle();
  // Central Scene: button 3 pressed twice, then button 1 held.
  world.zway.update(CENTRAL, { state: 'press', currentScene: 3, level: '33', cnt: 2 });
  await world.hub.cycle();
  world.zway.update(CENTRAL, { state: 'hold', currentScene: 1, level: '12', cnt: 1 });
  await world.hub.cycle();
  const events = world.fake.sceneEvents.map((event) => event.data);
  assert.deepEqual(
    events.map((data) => [data.device_name, data.command, data.button, data.count]),
    [
      ['Wall Controller (11.0.0) Button', 'off', 0, 1],
      ['Wall Controller (11.0.0) Button', 'upstart', 0, 1],
      ['Wall Controller (11.0.0) Button', 'on', 0, 1],
      ['WallMote Quad Control (16.0.91)', 'press', 3, 2],
      ['WallMote Quad Control (16.0.91)', 'hold', 1, 1],
    ],
  );
  assert.equal(events[0].device, idsOf(world, REMOTE).device);
  // The button state too, once per press (Gladys BUTTON_STATUS).
  const statesOf = (id) =>
    world.fake.states
      .filter((state) => state.device_feature_external_id === feature(world, id, 'button'))
      .map((state) => state.state);
  assert.deepEqual(statesOf(REMOTE), [8, 10, 7]);
  assert.deepEqual(statesOf(CENTRAL), [2, 5]);
});

test('a Z-Way scene has no press to read: activating it fires nothing', async (t) => {
  const world = await createWorld();
  t.after(() => world.app.stop());
  await create(world, [SCENE]);
  await setValue(world, SCENE, 'push', 1);
  await world.hub.cycle();
  assert.equal(world.fake.sceneEvents.length, 0);
});

test('scene action: activates a Z-Way scene by name, fails in red otherwise', async (t) => {
  const world = await createWorld();
  t.after(() => world.app.stop());
  const ok = await world.fake.sceneAction('activate_scene', { scene: '  code BUTTON ' });
  assert.equal(ok.success, true);
  assert.deepEqual(ok.data.outputs, { scene: 'Code button' });
  assert.deepEqual(world.zway.commands.at(-1), { id: SCENE, command: 'on', params: {} });
  const missing = await world.fake.sceneAction('activate_scene', { scene: 'Nope' });
  assert.equal(missing.success, false);
  assert.match(missing.error.fr, /Aucune scène de Z-Way ne s'appelle « Nope »/);
  const empty = await world.fake.sceneAction('activate_scene', {});
  assert.equal(empty.success, false);
  assert.ok(empty.error.fr);
});

test('test the connection: a report in green, a refused password in red', async (t) => {
  const world = await createWorld();
  t.after(() => world.app.stop());
  const ok = await world.fake.action('test_connection', {});
  assert.equal(ok.success, true);
  assert.match(
    ok.data.message.fr,
    /^Connecté à Z-Way : \d+ appareil\(s\) pour Gladys, 1 scène\(s\)\.$/,
  );

  const refused = await createWorld({ config: { ...DEFAULT_TEST_CONFIG, password: 'wrong' } });
  t.after(() => refused.app.stop());
  assert.equal(refused.fake.connectionStatus.connected, false);
  assert.deepEqual(refused.fake.connectionStatus.message, ERROR_TEXT.auth);
  const ack = await refused.fake.action('test_connection', {});
  assert.equal(ack.success, false);
  assert.equal(ack.error.fr, ERROR_TEXT.auth.fr);
});

test('a refused password is not tried again at every reading', async (t) => {
  const world = await createWorld({ config: { ...DEFAULT_TEST_CONFIG, password: 'wrong' } });
  t.after(() => world.app.stop());
  const logins = world.zway.logins;
  await world.hub.cycle();
  assert.equal(world.zway.logins, logins);
  world.clock.advance(61_000);
  await world.hub.cycle();
  assert.equal(world.zway.logins, logins + 1);
});

test('a token goes in a Bearer header, without login', async (t) => {
  const zway = new FakeZway();
  const world = await createWorld({
    zway,
    config: { host: 'http://192.0.2.20:8083', token: 'c0ffee00-0000-4000-8000-000000000001' },
  });
  t.after(() => world.app.stop());
  assert.equal(zway.logins, 0);
  assert.equal(world.fake.connectionStatus.connected, true);
  assert.ok(world.fake.discoveredDevices.length > 20);
  const bad = await createWorld({ config: { host: '192.0.2.20', token: 'x/nope' } });
  t.after(() => bad.app.stop());
  assert.deepEqual(bad.fake.connectionStatus.message, ERROR_TEXT.auth);
});

test('an expired session: one new login, no error', async (t) => {
  const world = await createWorld();
  t.after(() => world.app.stop());
  world.zway.expireSessions();
  world.zway.update(PLUG, { level: 'off' });
  await world.hub.cycle();
  assert.equal(world.zway.logins, 2);
  assert.equal(world.hub.error, null);
});

test('Z-Way down, then back; something else at the address', async (t) => {
  const world = await createWorld();
  t.after(() => world.app.stop());
  await create(world, [PLUG]);
  world.zway.down = true;
  await world.hub.cycle();
  assert.equal(world.fake.connectionStatus.connected, false);
  assert.deepEqual(world.fake.connectionStatus.message, ERROR_TEXT.unreachable);
  const widget = await world.fake.widgetGet('zway_status', { settings: {} });
  assert.deepEqual(widget.data.content.components[0].text, ERROR_TEXT.unreachable);
  world.zway.down = false;
  await world.hub.cycle();
  assert.equal(world.fake.connectionStatus.connected, true);
  world.zway.notZway = true;
  await world.hub.cycle();
  assert.deepEqual(world.fake.connectionStatus.message, ERROR_TEXT.not_zway);
});

test('no address, or an unusable one: the status says what to do', async (t) => {
  const empty = await createWorld({ config: {} });
  t.after(() => empty.app.stop());
  assert.equal(empty.fake.connectionStatus.connected, false);
  assert.match(empty.fake.connectionStatus.message.fr, /Saisissez l'adresse/);
  const bad = await createWorld({ config: { host: 'ftp://x' } });
  t.after(() => bad.app.stop());
  assert.match(bad.fake.connectionStatus.message.en, /not valid/);
});

test('failed devices are marked unreachable', async (t) => {
  const world = await createWorld();
  t.after(() => world.app.stop());
  const flood = 'ZWayVDev_zway_7-0-113-5-2-A';
  await create(world, [flood, PLUG]);
  const transports = Object.fromEntries(
    world.fake.transports.map((entry) => [entry.device_external_id, entry.transport]),
  );
  assert.equal(transports[idsOf(world, flood).device], 'unreachable');
  assert.equal(transports[idsOf(world, PLUG).device], 'local');
});

test('no phantom press: a rename, isFailed, or a press before the remote was added', async (t) => {
  const world = await createWorld();
  t.after(() => world.app.stop());
  // Pressed while not in Gladys yet, then added: the old press is not replayed.
  world.zway.update(REMOTE, { level: 'off' });
  await world.hub.cycle();
  await create(world, [REMOTE, CENTRAL]);
  await world.hub.cycle();
  world.zway.update(REMOTE, { isFailed: true });
  world.zway.update(CENTRAL, { title: 'Renamed' });
  await world.hub.cycle();
  assert.equal(world.fake.sceneEvents.length, 0);
  world.zway.update(REMOTE, { level: 'on' });
  await world.hub.cycle();
  assert.equal(world.fake.sceneEvents.length, 1);
});

test('electricity probes without a Gladys type are left out', async (t) => {
  const kvah = {
    ...ZWAVE_DEVICES.find((device) => device.id === POWER),
    id: 'ZWayVDev_zway_2-0-50-1',
    probeType: 'meterElectric_kilovolt_ampere_hour',
    metrics: { level: 3, scaleTitle: 'kVAh', title: 'kVAh' },
  };
  const world = await createWorld({ zway: new FakeZway({ devices: [...ZWAVE_DEVICES, kvah] }) });
  t.after(() => world.app.stop());
  assert.equal(discovered(world, kvah.id), undefined);
});

test('a lock published while controllable stays locked once the option is off', async (t) => {
  const world = await createWorld({ config: { ...DEFAULT_TEST_CONFIG, lock_control: true } });
  t.after(() => world.app.stop());
  await create(world, [LOCK]);
  const device = discovered(world, LOCK);
  world.hub.config.lockControl = false; // as an in-flight reading would leave it
  const ack = await world.fake.setValue(device, device.features[0], 0);
  assert.equal(ack.success, false);
  assert.equal(world.zway.commands.length, 0);
});

test('the reading timer is armed even when the first discovery fails', async (t) => {
  const world = await createWorld({ connect: false, timers: true });
  t.after(() => world.app.stop());
  world.gladys.publishDiscoveredDevices = async () => {
    throw new Error('HTTP 500');
  };
  await world.gladys.connect();
  await world.app.ready;
  assert.ok(world.hub.pollTimer, 'the timer runs');
});
