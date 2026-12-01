// -----------------------------------------------------------------------------
// An in-memory Z-Way server behind the `request` seam of the client, faithful
// to what a real Z-Way 5.0.1 answered (test/fixtures/zway): the login and its
// `sid`, the 401 of a missing or expired session, the Bearer token
// (`<prefix>/<sid>`), `?since=` with `structureChanged`, the commands (200
// whatever the command, 404 for an unknown device).
// -----------------------------------------------------------------------------

import { readFileSync } from 'node:fs';

const fixture = (name) =>
  JSON.parse(readFileSync(new URL(`../fixtures/zway/${name}`, import.meta.url), 'utf8'));

export const ZWAVE_DEVICES = fixture('devices-zwave.json').data.devices;
export const VIRTUAL_DEVICES = fixture('devices-virtual.json').data.devices;
export const LOCATIONS = fixture('locations.json').data;

const json = (status, data, error = null) => ({
  status,
  body: JSON.stringify({ data, code: status, message: `${status}`, error }),
});

export class FakeZway {
  constructor({
    devices = [...ZWAVE_DEVICES, ...VIRTUAL_DEVICES],
    login = 'admin',
    password = 'secret',
    token = 'c0ffee00-0000-4000-8000-000000000001',
  } = {}) {
    this.devices = new Map(devices.map((device) => [device.id, structuredClone(device)]));
    this.login = login;
    this.password = password;
    this.sessions = new Set([token]);
    this.time = Math.max(...devices.map((device) => device.updateTime ?? 0)) + 1;
    this.structureAt = 0; // time of the last added or removed device
    this.down = false;
    this.notZway = false;
    this.commands = [];
    this.requests = [];
    this.logins = 0;
  }

  /** One second later on the Z-Way clock (its updateTime is in seconds). */
  tick() {
    this.time += 1;
    return this.time;
  }

  device(id) {
    return this.devices.get(id);
  }

  /**
   * Change the metrics of a device, as a Z-Wave report would. Like Z-Way
   * (VirtualDevice.set), `updateTime` moves only when a metric changes.
   */
  update(id, metrics) {
    const device = this.devices.get(id);
    const changed = Object.entries(metrics).some(
      ([key, value]) => JSON.stringify(device.metrics[key]) !== JSON.stringify(value),
    );
    Object.assign(device.metrics, metrics);
    if (changed) {
      device.updateTime = this.tick();
    }
  }

  add(device) {
    this.devices.set(device.id, { ...structuredClone(device), updateTime: this.tick() });
    this.structureAt = this.time;
  }

  remove(id) {
    this.devices.delete(id);
    this.structureAt = this.tick();
  }

  expireSessions() {
    for (const sid of [...this.sessions]) {
      if (sid.startsWith('sid-')) {
        this.sessions.delete(sid);
      }
    }
  }

  sessionOf(headers = {}) {
    const auth = headers.authorization ?? headers.Authorization;
    if (auth?.startsWith('Bearer ')) {
      return auth.slice('Bearer '.length).split('/')[1];
    }
    return headers.zwaysession ?? headers.ZWAYSession;
  }

  /** The `request` seam (src/zway/http.js). */
  request = async (url, { method = 'GET', headers = {}, json: body } = {}) => {
    this.requests.push({ method, url });
    if (this.down) {
      const error = new Error('connect ECONNREFUSED');
      error.code = 'ECONNREFUSED';
      throw error;
    }
    if (this.notZway) {
      return { status: 200, body: '<html>router</html>' };
    }
    const target = new URL(url);
    const path = target.pathname.replace(/^\/ZAutomation\/api\/v1/, '');
    if (method === 'POST' && path === '/login') {
      this.logins += 1;
      if (body?.login !== this.login || body?.password !== this.password) {
        return json(401, null);
      }
      const sid = `sid-${this.logins}`;
      this.sessions.add(sid);
      return json(200, { id: 1, login: this.login, sid });
    }
    if (!this.sessions.has(this.sessionOf(headers))) {
      return json(401, null, 'Not logged in');
    }
    if (path === '/devices') {
      const since = Number(target.searchParams.get('since') ?? 0);
      const structureChanged = since > 0 && this.structureAt >= since;
      const all = [...this.devices.values()];
      return json(200, {
        structureChanged,
        updateTime: this.time,
        devices: structuredClone(
          since && !structureChanged ? all.filter((d) => d.updateTime >= since) : all,
        ),
      });
    }
    if (path === '/locations') {
      return json(200, structuredClone(LOCATIONS));
    }
    const command = path.match(/^\/devices\/([^/]+)\/command\/([^/]+)$/);
    if (command) {
      const id = decodeURIComponent(command[1]);
      const device = this.devices.get(id);
      if (!device) {
        return json(404, null, `Device ${id} doesn't exist`);
      }
      const name = decodeURIComponent(command[2]);
      const params = Object.fromEntries(target.searchParams);
      this.commands.push({ id, command: name, params });
      const before = JSON.stringify(device.metrics);
      this.apply(device, name, params);
      if (JSON.stringify(device.metrics) !== before) {
        device.updateTime = this.tick();
      }
      return json(200, null);
    }
    return json(404, null, 'Not found');
  };

  apply(device, command, params) {
    const metrics = device.metrics;
    if (command === 'on' || command === 'off') {
      metrics.level =
        device.deviceType === 'switchMultilevel' ? (command === 'on' ? 99 : 0) : command;
    } else if (command === 'exact') {
      if (params.red !== undefined) {
        metrics.color = { r: Number(params.red), g: Number(params.green), b: Number(params.blue) };
      } else {
        metrics.level = Number(params.level);
      }
    } else if (command === 'open' || command === 'close') {
      metrics.level = command;
    } else if (command === 'up') {
      metrics.level = 99;
    } else if (command === 'down') {
      metrics.level = 0;
    }
  }
}

/** A network of Z-Way servers by base URL; any other address is refused. */
export function createNetwork(servers) {
  return {
    request: async (url, options) => {
      const origin = new URL(url).origin;
      const server = servers[origin];
      if (!server) {
        const error = new Error(`connect ECONNREFUSED ${origin}`);
        error.code = 'ECONNREFUSED';
        throw error;
      }
      return server.request(url, options);
    },
  };
}
