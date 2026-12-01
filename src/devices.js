// -----------------------------------------------------------------------------
// The devices published to Gladys: one per Z-Way virtual device, its features
// from src/zway/profiles.js.
//
// External ids: `gladys.externalIds('zway', <Z-Way device id>)`. Z-Way builds
// the id of a Z-Wave function from the node, the instance and the command
// class (`ZWayVDev_zway_5-0-37`), and the id of an app device from the app
// instance (`DummyDevice_14`): both are permanent. Feature keys come from the
// profiles (`state`, `level`, `position`...).
// -----------------------------------------------------------------------------

import { NAMES } from './texts.js';

export const DEVICE_TYPE = 'zway';
export const ID_PARAM = 'ZWAY_ID';
export const ROOM_PARAM = 'ZWAY_ROOM';
const MAX_NAME = 100;

export const deviceIds = (gladys, id) => gladys.externalIds(DEVICE_TYPE, id);

const names = (language) => NAMES[language] ?? NAMES.en;

/** The name Z-Way gives the device, or its id. */
export function zwayName(raw) {
  const title = typeof raw?.metrics?.title === 'string' ? raw.metrics.title.trim() : '';
  return (title || String(raw.id)).slice(0, MAX_NAME);
}

/**
 * The discovery payload of one Z-Way device.
 * @param {object} gladys SDK client
 * @param {object} raw a device of `GET /devices`
 * @param {object} profile profileOf() result
 * @param {object} options
 * @param {string} options.language feature names language
 * @param {string} [options.room] name of the Z-Way room, shown as a hint
 */
export function buildDevice(gladys, raw, profile, { language, room }) {
  const ids = deviceIds(gladys, raw.id);
  return {
    name: zwayName(raw),
    external_id: ids.device,
    model:
      [raw.manufacturer, raw.product]
        .filter((part) => typeof part === 'string' && part)
        .join(' ')
        .slice(0, MAX_NAME) || raw.deviceType,
    // Gladys does not poll: the integration reads Z-Way on its own timer.
    should_poll: false,
    params: [
      { name: ID_PARAM, value: String(raw.id) },
      ...(room ? [{ name: ROOM_PARAM, value: room }] : []),
    ],
    features: profile.features.map((spec) => ({
      name: names(language)[spec.name] ?? spec.name,
      external_id: ids.feature(spec.key),
      category: spec.category,
      type: spec.type,
      ...(spec.unit ? { unit: spec.unit } : {}),
      read_only: !spec.write,
      has_feedback: Boolean(spec.write) && Boolean(spec.value),
      keep_history: true,
      min: spec.min,
      max: spec.max,
    })),
  };
}
