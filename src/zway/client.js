// -----------------------------------------------------------------------------
// Client of the ZAutomation API of Z-Way (`/ZAutomation/api/v1`), checked
// against a real Z-Way 5.0.1 server (official amd64 package):
//   - `POST /login` `{ login, password }` answers the profile with its `sid`,
//     sent back in the `ZWAYSession` header; a wrong password is a 401. A
//     session lasts a week after the login: a 401 later means log in again.
//   - A token of the Z-Way interface (Settings → Users → Tokens) goes in
//     `Authorization: Bearer <prefix>/<sid>`: Z-Way keeps the part after the
//     slash (AuthController.getSessionId) and makes the token permanent.
//   - `GET /devices?since=<updateTime>` answers `{ structureChanged,
//     updateTime, devices }`: only the devices changed since then, or all of
//     them when one was added or removed (`structureChanged: true`).
//   - `GET /devices/<id>/command/<cmd>?level=…` answers 200 whatever the
//     command (an unknown one included), 404 for an unknown device.
// -----------------------------------------------------------------------------

import { createLogger } from '@gladysassistant/integration-sdk';
import { httpRequest } from './http.js';

const logger = createLogger({ name: 'zway-client' });

export const API_PATH = '/ZAutomation/api/v1';

export const ERROR_KINDS = Object.freeze({
  UNREACHABLE: 'unreachable', // no answer, connection refused, timeout
  NOT_ZWAY: 'not_zway', // something answers, but not the ZAutomation API
  AUTH: 'auth', // user, password or token refused
  FORBIDDEN: 'forbidden', // the user may not do this (403)
  NOT_FOUND: 'not_found', // the device is no longer in Z-Way (404)
  API: 'api', // any other error of the API
});

export class ZwayError extends Error {
  constructor(kind, message, { status } = {}) {
    super(message);
    this.name = 'ZwayError';
    this.kind = kind;
    this.status = status;
  }
}

// A refused password is not tried again at every reading.
const AUTH_RETRY_MS = 60_000;

/** The Bearer value of a token typed with or without its prefix. */
export function bearerOf(token) {
  return token.includes('/') ? token : `gladys/${token}`;
}

export class ZwayClient {
  /**
   * @param {object} options
   * @param {string} options.url base URL of Z-Way (`http(s)://host:port`)
   * @param {string} [options.username]
   * @param {string} [options.password]
   * @param {string} [options.token] used instead of the user and password
   * @param {Function} [options.request] HTTP seam (src/zway/http.js)
   * @param {() => number} [options.now]
   */
  constructor({ url, username, password, token, request = httpRequest, now }) {
    this.url = url;
    this.username = username;
    this.password = password;
    this.token = token || '';
    this.request = request;
    this.now = now ?? (() => Date.now());
    this.sessionId = null;
    this.loggingIn = null;
    this.authFailure = null;
  }

  // --- Transport ---------------------------------------------------------------

  /** One request; resolves with `{ status, body }` (body parsed), throws a ZwayError. */
  async send(method, path, { json, headers } = {}) {
    let response;
    try {
      response = await this.request(`${this.url}${API_PATH}${path}`, { method, headers, json });
    } catch (err) {
      throw new ZwayError(ERROR_KINDS.UNREACHABLE, `${method} ${path}: ${err.message}`);
    }
    let body = null;
    try {
      body = JSON.parse(response.body);
    } catch {
      // Not JSON: decided below, from the status.
    }
    const isZway = body && typeof body === 'object' && 'code' in body && 'data' in body;
    return { status: response.status, body: isZway ? body : null };
  }

  failure(method, path, { status, body }) {
    const where = `${method} ${path}: HTTP ${status}`;
    if (!body) {
      return new ZwayError(ERROR_KINDS.NOT_ZWAY, `${where}, not a ZAutomation answer`, { status });
    }
    const detail = typeof body.error === 'string' && body.error ? ` ${body.error}` : '';
    const kind =
      { 401: ERROR_KINDS.AUTH, 403: ERROR_KINDS.FORBIDDEN, 404: ERROR_KINDS.NOT_FOUND }[status] ??
      ERROR_KINDS.API;
    return new ZwayError(kind, `${where}${detail}`, { status });
  }

  /** An authenticated GET; resolves with `data`. Logs in again once on a 401. */
  async get(path) {
    for (let attempt = 0; ; attempt += 1) {
      const headers = await this.authHeaders();
      const answer = await this.send('GET', path, { headers });
      if (answer.status === 200 && answer.body) {
        return answer.body.data;
      }
      if (answer.status === 401 && answer.body && !this.token && attempt === 0) {
        // The session expired (a week after the login): one new login.
        this.sessionId = null;
        continue;
      }
      throw this.failure('GET', path, answer);
    }
  }

  // --- Session -----------------------------------------------------------------

  async authHeaders() {
    if (this.token) {
      return { authorization: `Bearer ${bearerOf(this.token)}` };
    }
    return { zwaysession: await this.login() };
  }

  async login() {
    if (this.sessionId) {
      return this.sessionId;
    }
    if (this.authFailure && this.now() - this.authFailure.at < AUTH_RETRY_MS) {
      throw this.authFailure.error;
    }
    this.loggingIn ??= (async () => {
      try {
        const answer = await this.send('POST', '/login', {
          json: { login: this.username, password: this.password },
        });
        if (answer.status === 401 && answer.body) {
          const error = new ZwayError(ERROR_KINDS.AUTH, 'Login refused: wrong user or password', {
            status: 401,
          });
          this.authFailure = { at: this.now(), error };
          throw error;
        }
        if (answer.status !== 200 || !answer.body) {
          throw this.failure('POST', '/login', answer);
        }
        const sid = answer.body.data?.sid;
        if (typeof sid !== 'string' || !sid) {
          throw new ZwayError(ERROR_KINDS.NOT_ZWAY, 'Login: no session id');
        }
        this.sessionId = sid;
        this.authFailure = null;
        logger.debug('Logged in to Z-Way');
        return sid;
      } finally {
        this.loggingIn = null;
      }
    })();
    return this.loggingIn;
  }

  // --- API -----------------------------------------------------------------------

  /**
   * The devices (all, or changed since `since`).
   * @param {number} [since] `updateTime` of the previous answer
   * @returns {Promise<{ devices: object[], updateTime: number|null, structureChanged: boolean }>}
   */
  async listDevices(since) {
    const data = await this.get(since ? `/devices?since=${encodeURIComponent(since)}` : '/devices');
    if (!data || !Array.isArray(data.devices)) {
      throw new ZwayError(ERROR_KINDS.NOT_ZWAY, 'GET /devices: no device list');
    }
    return {
      devices: data.devices,
      updateTime: Number.isFinite(data.updateTime) ? data.updateTime : null,
      structureChanged: data.structureChanged === true,
    };
  }

  /** The rooms of Z-Way: `[{ id, title }]`. */
  async listLocations() {
    const data = await this.get('/locations');
    return Array.isArray(data) ? data : [];
  }

  /**
   * Send a command to a device.
   * @param {string} id Z-Way device id
   * @param {string} command `on`, `off`, `exact`, `up`, `open`...
   * @param {Record<string, string|number>} [params] query parameters (`level`, `red`...)
   */
  async command(id, command, params = {}) {
    const query = new URLSearchParams(
      Object.entries(params).map(([key, value]) => [key, String(value)]),
    ).toString();
    await this.get(
      `/devices/${encodeURIComponent(id)}/command/${encodeURIComponent(command)}${query ? `?${query}` : ''}`,
    );
  }
}
