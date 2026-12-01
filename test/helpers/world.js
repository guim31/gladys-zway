// -----------------------------------------------------------------------------
// A complete test world: the SDK's fake Gladys, a fake Z-Way on a fake network
// and a manual clock, with the integration wired on top through
// registerHandlers. No timer runs unless `timers: true` (with node:test mock
// timers): the tests read Z-Way with `world.hub.cycle()`.
// -----------------------------------------------------------------------------

import { createFakeGladys } from '@gladysassistant/integration-sdk/testing';
import { registerHandlers } from '../../src/app.js';
import { deviceIds } from '../../src/devices.js';
import { FakeZway, createNetwork } from './fakeZway.js';

// The integration logs its lifecycle; keep the test output readable.
process.env.LOG_LEVEL ??= 'silent';

export const ZWAY_HOST = '192.0.2.20';
export const ZWAY_URL = `http://${ZWAY_HOST}:8083`;
export const PASSWORD = 'secret';

export const DEFAULT_TEST_CONFIG = {
  host: ZWAY_HOST,
  username: 'admin',
  password: PASSWORD,
  language: 'en',
};

/** A manual clock for the hub. */
export function createClock(start = Date.UTC(2026, 11, 1, 10, 0, 0)) {
  const clock = {
    time: start,
    now: () => clock.time,
    advance(ms) {
      clock.time += ms;
    },
  };
  return clock;
}

export async function createWorld({
  clock = createClock(),
  zway,
  config = DEFAULT_TEST_CONFIG,
  devices = [],
  connect = true,
  timings = {},
  timers = false,
} = {}) {
  const fakeZway = zway ?? new FakeZway();
  const network = createNetwork({ [ZWAY_URL]: fakeZway });
  const gladys = createFakeGladys({ config, devices });
  const app = registerHandlers(gladys, {
    request: network.request,
    timers,
    timings,
    now: clock.now,
  });
  if (connect) {
    await gladys.connect();
    await app.ready;
  }
  return { gladys, fake: gladys.fake, network, zway: fakeZway, app, hub: app.hub, clock };
}

/** External ids of a Z-Way device. */
export const idsOf = (world, id) => deviceIds(world.gladys, id);

/** The discovered device of a Z-Way id. */
export const discovered = (world, id) =>
  world.fake.discoveredDevices.find((device) => device.external_id === idsOf(world, id).device);

/** Add discovered devices in Gladys, as the user would (all by default). */
export async function createAll(world, filter = () => true) {
  for (const device of world.fake.discoveredDevices.filter(filter)) {
    await world.fake.deviceCreated(device);
  }
}

/** Add the devices of these Z-Way ids. */
export async function create(world, ids) {
  const wanted = new Set(ids.map((id) => idsOf(world, id).device));
  await createAll(world, (device) => wanted.has(device.external_id));
}

export { FakeZway };
export { ZWAVE_DEVICES } from './fakeZway.js';
