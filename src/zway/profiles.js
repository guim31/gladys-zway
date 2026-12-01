// -----------------------------------------------------------------------------
// What a Z-Way virtual device becomes in Gladys: its features, how a state is
// read from its `metrics` and how a Gladys command becomes a Z-Way command.
//
// One Gladys device per Z-Way virtual device (`ZWayVDev_zway_5-0-37`,
// `DummyDevice_14`...): Z-Way already splits a Z-Wave node into one virtual
// device per function (switch, temperature, battery...), and its id is
// permanent. Device types or sensor probes Gladys has no type for are left out.
//
// The values below come from a real Z-Way 5.0.1 (virtual devices of its
// apps, test/fixtures/zway) and from the Z-Way documentation for the Z-Wave
// probes: `level` is "on"/"off" for binary devices, 0-99 for a dimmer or a
// motor (99 = fully on/open), "open"/"close" for a door lock.
// -----------------------------------------------------------------------------

// Gladys constants (server/utils/constants.js).
export const OPENING = Object.freeze({ OPEN: 0, CLOSED: 1 });
export const COVER = Object.freeze({ STOP: 0, OPEN: 1, CLOSE: -1 });
export const LOCK = Object.freeze({ UNLOCKED: 0, LOCKED: 1 });
export const BUTTON_PUSH_PRESSED = 1;
// BUTTON_STATUS of Gladys (server/utils/constants.js).
const STATUS = Object.freeze({
  CLICK: 1,
  DOUBLE_CLICK: 2,
  HOLD_CLICK: 5,
  ON: 7,
  OFF: 8,
  MOVE_DOWN: 9,
  MOVE_UP: 10,
  STOP: 11,
  TRIPLE: 18,
  QUADRUPLE: 19,
  RELEASE: 20,
  MANY: 21,
});

// The commands a press carries, and the Gladys button status of each:
// - a Z-Wave remote seen through the SwitchControlGenerator app of Z-Way
//   (switchControl): `on`/`off` in `level`, the dimming commands in `change`;
// - a Central Scene remote (sensorDiscrete, probe `control`): the gesture in
//   `state` (press, hold, release), the button in `currentScene`, the number
//   of presses in `cnt`.
export const PRESS_COMMANDS = Object.freeze([
  'on',
  'off',
  'upstart',
  'upstop',
  'downstart',
  'downstop',
  'press',
  'hold',
  'release',
]);

const pressStatus = (command, count) => {
  if (command === 'press') {
    return (
      [STATUS.CLICK, STATUS.DOUBLE_CLICK, STATUS.TRIPLE, STATUS.QUADRUPLE][count - 1] ?? STATUS.MANY
    );
  }
  return {
    on: STATUS.ON,
    off: STATUS.OFF,
    upstart: STATUS.MOVE_UP,
    downstart: STATUS.MOVE_DOWN,
    upstop: STATUS.STOP,
    downstop: STATUS.STOP,
    hold: STATUS.HOLD_CLICK,
    release: STATUS.RELEASE,
  }[command];
};

/**
 * The press a changed remote reports, or null. Z-Way changes `updateTime`
 * only when a metric changes (VirtualDevice.set): a remote that sends the
 * same command twice in a row changes nothing the second time.
 * @param {object} raw the device now
 * @param {object} [before] its metrics at the previous reading
 * @returns {{ command: string, button: number, count: number, status: number }|null}
 */
export function pressOf(raw, before = {}) {
  const metrics = raw?.metrics ?? {};
  let command;
  let button = 0;
  let count = 1;
  const changed = (...keys) => keys.some((key) => metrics[key] !== before[key]);
  if (raw?.deviceType === 'switchControl') {
    // Another metric (isFailed, title...) also moves updateTime: not a press.
    if (metrics.change && changed('change')) {
      command = metrics.change;
    } else if (changed('level')) {
      command = metrics.level;
    }
  } else if (raw?.deviceType === 'sensorDiscrete') {
    if (!changed('state', 'currentScene', 'cnt', 'level')) {
      return null;
    }
    command = metrics.state;
    button = num(Number(metrics.currentScene)) ?? 0;
    count = Math.max(1, num(Number(metrics.cnt)) ?? 1);
  }
  command = String(command ?? '');
  if (!PRESS_COMMANDS.includes(command)) {
    return null;
  }
  return { command, button, count, status: pressStatus(command, count) };
}

const num = (value) => (typeof value === 'number' && Number.isFinite(value) ? value : null);
const binary = (metrics) => (metrics.level === 'on' ? 1 : metrics.level === 'off' ? 0 : null);
const round = (value, digits = 2) => {
  const factor = 10 ** digits;
  return Math.round(value * factor) / factor;
};
/** A Z-Way level 0-99 as a Gladys percentage (99 is "fully on"). */
export const toPercent = (level) => {
  const value = num(level);
  if (value === null) {
    return null;
  }
  return value >= 99 ? 100 : Math.max(0, Math.round(value));
};
/** A Gladys percentage as a Z-Way level 0-99. */
export const toLevel = (percent) => Math.max(0, Math.min(99, Math.round(Number(percent))));

const onOff = (value) => ({ command: Number(value) ? 'on' : 'off' });

// --- Binary sensors, by probe ------------------------------------------------------

const SENSOR_BINARY = [
  {
    match: /door|window/,
    name: 'opening',
    category: 'opening-sensor',
    // Gladys: 0 = open, 1 = closed. Z-Way: "on" = open.
    value: (metrics) => {
      const level = binary(metrics);
      return level === null ? null : level ? OPENING.OPEN : OPENING.CLOSED;
    },
  },
  { match: /motion|burglar/, name: 'motion', category: 'motion-sensor' },
  { match: /flood|water/, name: 'leak', category: 'leak-sensor' },
  { match: /smoke/, name: 'smoke', category: 'smoke-sensor' },
  { match: /(^|_)co$|alarm_co\b/, name: 'co', category: 'co-sensor' },
  { match: /tamper/, name: 'tamper', category: 'tamper' },
];

function sensorBinaryFeature(probe) {
  const spec = SENSOR_BINARY.find((entry) => entry.match.test(probe));
  return {
    key: 'state',
    name: spec?.name ?? 'input',
    category: spec?.category ?? 'input',
    type: 'binary',
    min: 0,
    max: 1,
    value: spec?.value ?? binary,
  };
}

// --- Multilevel sensors, by probe and scale ---------------------------------------------

const scaleOf = (metrics) => String(metrics.scaleTitle ?? '').trim();

function sensorMultilevelFeature(probe, metrics) {
  const scale = scaleOf(metrics);
  const decimal = (metricsIn) => {
    const value = num(metricsIn.level);
    return value === null ? null : round(value);
  };
  const base = { key: 'level', type: 'decimal', value: decimal };
  if (probe === 'temperature') {
    const fahrenheit = /F/i.test(scale);
    return {
      ...base,
      name: 'temperature',
      category: 'temperature-sensor',
      unit: fahrenheit ? 'fahrenheit' : 'celsius',
      min: fahrenheit ? -60 : -50,
      max: fahrenheit ? 300 : 150,
    };
  }
  if (probe === 'humidity') {
    return {
      ...base,
      name: 'humidity',
      category: 'humidity-sensor',
      unit: 'percent',
      min: 0,
      max: 100,
    };
  }
  if (probe === 'luminosity' || probe === 'light') {
    // Some sensors report a percentage, which Gladys has no unit for here.
    return scale === '%'
      ? { ...base, name: 'luminosity', category: 'light-sensor', min: 0, max: 100 }
      : {
          ...base,
          name: 'luminosity',
          category: 'light-sensor',
          unit: 'lux',
          min: 0,
          max: 100000,
        };
  }
  if (probe === 'ultraviolet') {
    return {
      ...base,
      name: 'uv',
      category: 'uv-sensor',
      type: 'integer',
      unit: 'uv-index',
      min: 0,
      max: 20,
      value: (m) => (num(m.level) === null ? null : Math.round(m.level)),
    };
  }
  if (/co2|carbon_dioxide/.test(probe)) {
    return {
      ...base,
      name: 'co2',
      category: 'co2-sensor',
      type: 'integer',
      unit: 'ppm',
      min: 0,
      max: 10000,
      value: (m) => (num(m.level) === null ? null : Math.round(m.level)),
    };
  }
  if (/barometer|pressure/.test(probe)) {
    const unit = { kPa: 'kPa', hPa: 'hPa', mbar: 'milli-bar', Pa: 'pascal' }[scale];
    return unit
      ? {
          ...base,
          name: 'pressure',
          category: 'pressure-sensor',
          unit,
          min: 0,
          max: unit === 'pascal' ? 200000 : unit === 'kPa' ? 200 : 2000,
        }
      : null;
  }
  // Electricity: the probe (meterElectric_watt...) or, for the generic
  // "energy" probe of the virtual devices, the scale.
  const electric = (() => {
    if (/(^|_)watt$|^power$/.test(probe)) return 'W';
    if (/(^|_)kilowatt_hour$/.test(probe)) return 'kWh';
    if (/(^|_)voltage$/.test(probe)) return 'V';
    if (/(^|_)ampere$|^current$/.test(probe)) return 'A';
    // Kilovolt-ampere (hours), power factor...: no Gladys type here.
    if (/^meterelectric_/.test(probe)) return null;
    if (probe === 'energy') return scale;
    return null;
  })();
  const ELECTRIC = {
    W: { name: 'power', type: 'power', unit: 'watt', max: 100000 },
    kWh: { name: 'energy', type: 'energy', unit: 'kilowatt-hour', max: 10000000 },
    V: { name: 'voltage', type: 'voltage', unit: 'volt', max: 1000 },
    A: { name: 'current', type: 'current', unit: 'ampere', max: 1000 },
  };
  const spec = ELECTRIC[electric];
  return spec ? { ...base, ...spec, category: 'energy-sensor', min: 0 } : null;
}

// --- Device types ------------------------------------------------------------------------

const isMotor = (raw) => raw.probeType === 'motor' || raw.metrics?.icon === 'blinds';

/**
 * The profile of a Z-Way device, or null when Gladys has no use for it.
 * @param {object} raw a device of `GET /devices`
 * @param {object} [options]
 * @param {boolean} [options.lockControl] door locks can be opened from Gladys
 * @returns {{ kind: string, features: object[] }|null}
 */
export function profileOf(raw, { lockControl = false } = {}) {
  const metrics = raw?.metrics ?? {};
  const probe = String(raw?.probeType ?? '').toLowerCase();
  switch (raw?.deviceType) {
    case 'switchBinary': {
      const siren = probe === 'siren';
      return {
        kind: siren ? 'siren' : 'switch',
        features: [
          {
            key: 'state',
            name: siren ? 'siren' : 'switch',
            category: siren ? 'siren' : 'switch',
            type: 'binary',
            min: 0,
            max: 1,
            value: binary,
            write: onOff,
          },
        ],
      };
    }
    case 'switchMultilevel':
      if (isMotor(raw)) {
        return {
          kind: 'shutter',
          features: [
            {
              key: 'position',
              name: 'position',
              category: 'shutter',
              type: 'position',
              unit: 'percent',
              min: 0,
              max: 100,
              value: (m) => toPercent(m.level),
              write: (value) => ({ command: 'exact', params: { level: toLevel(value) } }),
            },
            {
              key: 'state',
              name: 'shutter',
              category: 'shutter',
              type: 'state',
              min: -1,
              max: 1,
              // Z-Way has no "moving" state: Gladys gets no feedback.
              value: null,
              write: (value) => ({
                command:
                  Number(value) === COVER.OPEN
                    ? 'up'
                    : Number(value) === COVER.CLOSE
                      ? 'down'
                      : 'stop',
              }),
            },
          ],
        };
      }
      return {
        kind: 'dimmer',
        features: [
          {
            key: 'power',
            name: 'light',
            category: 'light',
            type: 'binary',
            min: 0,
            max: 1,
            value: (m) => (num(m.level) === null ? null : m.level > 0 ? 1 : 0),
            write: onOff,
          },
          {
            key: 'brightness',
            name: 'brightness',
            category: 'light',
            type: 'brightness',
            min: 0,
            max: 100,
            value: (m) => toPercent(m.level),
            write: (value) => ({ command: 'exact', params: { level: toLevel(value) } }),
          },
        ],
      };
    case 'switchRGBW':
      return {
        kind: 'color',
        features: [
          {
            key: 'power',
            name: 'light',
            category: 'light',
            type: 'binary',
            min: 0,
            max: 1,
            value: binary,
            write: onOff,
          },
          {
            key: 'color',
            name: 'color',
            category: 'light',
            type: 'color',
            min: 0,
            max: 16777215,
            value: (m) => {
              const { r, g, b } = m.color ?? {};
              if ([r, g, b].some((part) => num(part) === null)) {
                return null;
              }
              return (r << 16) + (g << 8) + b;
            },
            write: (value) => {
              const color = Math.max(0, Math.min(16777215, Math.round(Number(value))));
              return {
                command: 'exact',
                params: { red: (color >> 16) & 255, green: (color >> 8) & 255, blue: color & 255 },
              };
            },
          },
        ],
      };
    case 'sensorBinary':
      return { kind: 'sensor', features: [sensorBinaryFeature(probe)] };
    case 'sensorMultilevel': {
      const feature = sensorMultilevelFeature(probe, metrics);
      return feature ? { kind: 'sensor', features: [feature] } : null;
    }
    case 'thermostat': {
      const fahrenheit = /F/i.test(scaleOf(metrics));
      const min = num(metrics.min) ?? (fahrenheit ? 41 : 5);
      const max = num(metrics.max) ?? (fahrenheit ? 104 : 40);
      return {
        kind: 'thermostat',
        features: [
          {
            key: 'setpoint',
            name: 'setpoint',
            category: 'thermostat',
            type: 'target-temperature',
            unit: fahrenheit ? 'fahrenheit' : 'celsius',
            min: Math.min(min, max),
            max: Math.max(min, max),
            value: (m) => (num(m.level) === null ? null : round(m.level, 1)),
            write: (value) => ({ command: 'exact', params: { level: round(Number(value), 1) } }),
          },
        ],
      };
    }
    case 'doorlock':
      return {
        kind: 'lock',
        features: [
          {
            key: 'state',
            name: 'lock',
            category: 'lock',
            type: 'binary',
            min: 0,
            max: 1,
            value: (m) =>
              m.level === 'close' ? LOCK.LOCKED : m.level === 'open' ? LOCK.UNLOCKED : null,
            // Read-only unless the user allowed it: an unlocked door is a
            // security matter (voice assistants, scenes gone wrong).
            write: lockControl
              ? (value) => ({ command: Number(value) === LOCK.LOCKED ? 'close' : 'open' })
              : null,
          },
        ],
      };
    case 'battery':
      // The "Battery Polling" app publishes a summary device without a level.
      if (String(raw.id ?? '').startsWith('BatteryPolling_')) {
        return null;
      }
      return {
        kind: 'battery',
        features: [
          {
            key: 'level',
            name: 'battery',
            category: 'battery',
            type: 'integer',
            unit: 'percent',
            min: 0,
            max: 100,
            value: (m) =>
              num(m.level) === null ? null : Math.max(0, Math.min(100, Math.round(m.level))),
          },
        ],
      };
    case 'toggleButton':
      return {
        kind: 'scene',
        features: [
          {
            key: 'push',
            name: 'scene',
            category: 'button',
            type: 'push',
            min: 0,
            max: 1,
            value: null,
            write: () => ({ command: 'on' }),
          },
        ],
      };
    case 'sensorDiscrete':
    case 'switchControl':
      // A sensorDiscrete is a remote only for the Central Scene ("control") probe.
      if (raw.deviceType === 'sensorDiscrete' && probe !== 'control') {
        return null;
      }
      return {
        kind: 'remote',
        features: [
          {
            key: 'button',
            name: 'button',
            category: 'button',
            type: 'click',
            min: 0,
            max: 24,
            value: null,
          },
        ],
        press: true,
      };
    default:
      return null;
  }
}
