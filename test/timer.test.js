// -----------------------------------------------------------------------------
// The reading timer of the container. Gladys never polls a device published
// with should_poll: false (and Gladys 5.2 never polls the devices created
// without should_poll, GladysAssistant/Gladys#3198): Z-Way must be read by
// the hub's own timer, with no onPoll at all.
// -----------------------------------------------------------------------------

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ZWAY_HOST, create, createClock, createWorld, discovered, idsOf } from './helpers/world.js';

/** Let the timer callback and the fake network settle. */
const settle = async () => {
  for (let i = 0; i < 30; i += 1) {
    await new Promise((resolve) => setImmediate(resolve));
  }
};

const POWER = 'ZWayVDev_zway_2-0-50-2';
const PLUG = 'ZWayVDev_zway_2-0-37';
const config = { host: ZWAY_HOST, username: 'admin', password: 'secret', poll_interval: '10' };
const devicesReads = (w) => w.zway.requests.filter((r) => r.url.includes('/devices?since=')).length;

test('the internal timer reads Z-Way without any onPoll from Gladys', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const clock = createClock();
  const w = await createWorld({ clock, config, timers: true });
  t.after(() => w.app.stop());
  const polled = t.mock.method(w.hub, 'pollDevice');
  await create(w, [POWER]);
  assert.equal(discovered(w, POWER).should_poll, false, 'Gladys is not asked to poll');
  const before = devicesReads(w);
  const power = idsOf(w, POWER).feature('level');
  for (const value of [10, 20, 30]) {
    w.zway.update(POWER, { level: value });
    clock.advance(10_000);
    t.mock.timers.tick(10_000);
    await settle();
    assert.equal(w.fake.lastState(power), value);
  }
  assert.equal(devicesReads(w) - before, 3, 'one reading per interval');
  assert.equal(polled.mock.callCount(), 0, 'no onPoll involved');
});

test('a command is read back soon, before the next interval', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const clock = createClock();
  const w = await createWorld({ clock, config, timers: true, timings: { afterCommandMs: 1_500 } });
  t.after(() => w.app.stop());
  await create(w, [PLUG]);
  const device = discovered(w, PLUG);
  await w.fake.setValue(device, device.features[0], 0);
  t.mock.timers.tick(1_500);
  await settle();
  assert.equal(w.fake.lastState(device.features[0].external_id), 0);
});

test('onPoll reads now, unless a reading is recent', async (t) => {
  const clock = createClock();
  const w = await createWorld({ clock, config });
  t.after(() => w.app.stop());
  await create(w, [PLUG]);
  const device = discovered(w, PLUG);
  const count = () => w.zway.requests.length;
  const before = count();
  await w.fake.poll(device);
  assert.equal(count(), before, 'just read');
  clock.advance(6_000);
  await w.fake.poll(device);
  assert.equal(count(), before + 1);
});

test('the timer stops with the integration', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const w = await createWorld({ config, timers: true });
  await w.app.stop();
  const before = w.zway.requests.length;
  t.mock.timers.tick(10 * 60_000);
  await settle();
  assert.equal(w.zway.requests.length, before);
});
