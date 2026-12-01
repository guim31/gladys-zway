// -----------------------------------------------------------------------------
// Integration configuration: defaults (they mirror the `default` values of the
// manifest `config_schema`, see test/manifest.test.js) and normalization, so
// the rest of the code never deals with strings, blanks or `undefined`.
// -----------------------------------------------------------------------------

export const LANGUAGES = ['en', 'fr', 'de', 'es'];

// Reading intervals offered in the configuration, in seconds. A reading asks
// Z-Way for the devices changed since the previous one (`?since=`): a few
// hundred bytes when nothing moved.
export const POLL_INTERVALS = ['2', '5', '10', '30', '60'];

// The web server of Z-Way listens on this port by default.
export const DEFAULT_PORT = 8083;

export const DEFAULT_CONFIG = {
  host: '',
  username: 'admin',
  password: '',
  token: '',
  poll_interval: '5',
  lock_control: false,
  language: 'fr',
};

/**
 * Parse the address typed by the user into a base URL: a bare host or IP
 * (`192.0.2.10`, `razberry.local`, `192.0.2.10:8083`), or the URL copied from
 * the browser (`http://192.0.2.10:8083/smarthome/#/dashboard`). HTTP and port
 * 8083 by default, the path dropped.
 * @param {unknown} raw
 * @returns {string|null} `http(s)://host:port`, null when unusable
 */
export function parseHostUrl(raw) {
  if (typeof raw !== 'string') {
    return null;
  }
  const text = raw.trim();
  if (!text) {
    return null;
  }
  const hasScheme = /^[a-z][a-z0-9+.-]*:\/\//i.test(text);
  let url;
  try {
    url = new URL(hasScheme ? text : `http://${text}`);
  } catch {
    return null;
  }
  if (!['http:', 'https:'].includes(url.protocol) || !url.hostname) {
    return null;
  }
  // Credentials in the address would end up in the logs.
  if (url.username || url.password) {
    return null;
  }
  // A bare host gets the Z-Way port; a typed URL keeps its own (80/443 included).
  if (!hasScheme && !url.port) {
    url.port = String(DEFAULT_PORT);
  }
  return url.origin;
}

/**
 * @param {Record<string, unknown>} raw the configuration returned by the SDK
 */
export function normalizeConfig(raw = {}) {
  const source = raw && typeof raw === 'object' ? raw : {};
  const text = (key) => (typeof source[key] === 'string' ? source[key].trim() : '');
  const typedHost = text('host');
  const interval =
    source.poll_interval === undefined || source.poll_interval === null
      ? ''
      : String(source.poll_interval);
  const lock = source.lock_control;

  return {
    url: parseHostUrl(typedHost),
    hostTyped: typedHost !== '',
    username: text('username') || DEFAULT_CONFIG.username,
    // Kept as typed: spaces may be part of a password.
    password: typeof source.password === 'string' ? source.password : '',
    token: text('token'),
    pollIntervalMs:
      Number(POLL_INTERVALS.includes(interval) ? interval : DEFAULT_CONFIG.poll_interval) * 1000,
    lockControl: lock === true || lock === 'true',
    language: LANGUAGES.includes(source.language) ? source.language : DEFAULT_CONFIG.language,
  };
}
