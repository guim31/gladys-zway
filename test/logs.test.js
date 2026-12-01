// -----------------------------------------------------------------------------
// What the integration writes at the default level (info): the lifecycle
// only. A normal reading writes nothing, a failure that repeats is logged
// once, and its end once. Never a password or a session id.
// -----------------------------------------------------------------------------

import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  PASSWORD,
  ZWAY_HOST,
  create,
  createClock,
  createWorld,
  discovered,
} from './helpers/world.js';

/** Capture the lines of the SDK logger at LOG_LEVEL=info. */
function captureLogs(t, level = 'info') {
  const previous = process.env.LOG_LEVEL;
  process.env.LOG_LEVEL = level;
  t.after(() => {
    process.env.LOG_LEVEL = previous;
  });
  const lines = [];
  const record =
    (stream) =>
    (...args) =>
      lines.push({
        stream,
        text: args.map((arg) => (arg instanceof Error ? arg.stack : String(arg))).join(' '),
      });
  t.mock.method(console, 'log', record('out'));
  t.mock.method(console, 'error', record('err'));
  return {
    lines,
    clear: () => lines.splice(0),
    texts: () => lines.map((line) => line.text),
  };
}

async function world(t, options = {}) {
  const clock = createClock();
  const w = await createWorld({ clock, ...options });
  t.after(() => w.app.stop());
  return w;
}

const POWER = 'ZWayVDev_zway_2-0-50-2';
const REMOTE = 'ZWayVDev_zway_Remote_11-0-0-1';
const PLUG = 'ZWayVDev_zway_2-0-37';

test('a normal reading cycle writes nothing at info', async (t) => {
  const logs = captureLogs(t);
  const w = await world(t);
  assert.ok(
    logs.texts().some((text) => text.includes('Connected to Z-Way')),
    'the start is logged',
  );
  await create(w, [POWER, REMOTE]);
  logs.clear();
  for (let i = 0; i < 5; i += 1) {
    w.clock.advance(5_000);
    w.zway.update(POWER, { level: 20 + i });
    w.zway.update(REMOTE, { level: i % 2 ? 'on' : 'off' });
    await w.hub.cycle();
  }
  assert.equal(w.fake.sceneEvents.length, 5);
  assert.deepEqual(logs.texts(), []);
});

test('Z-Way staying down is logged once, and once when it is back', async (t) => {
  const logs = captureLogs(t);
  const w = await world(t);
  logs.clear();
  w.zway.down = true;
  for (let i = 0; i < 6; i += 1) {
    await w.hub.cycle();
  }
  assert.equal(logs.lines.length, 1, logs.texts().join('\n'));
  assert.equal(logs.lines[0].stream, 'err');
  logs.clear();
  w.zway.down = false;
  await w.hub.cycle();
  await w.hub.cycle();
  assert.equal(logs.lines.length, 1, logs.texts().join('\n'));
  assert.match(logs.lines[0].text, /Z-Way answers again/);
});

test('a refused password is logged once; never the password', async (t) => {
  const logs = captureLogs(t);
  const w = await world(t, {
    config: { host: ZWAY_HOST, username: 'admin', password: 'wrong-password', language: 'en' },
  });
  for (let i = 0; i < 5; i += 1) {
    w.clock.advance(61_000);
    await w.hub.cycle();
  }
  const warnings = logs.lines.filter((line) => line.stream === 'err');
  assert.equal(warnings.length, 1, logs.texts().join('\n'));
  assert.ok(!logs.texts().join('\n').includes('wrong-password'), 'never the password');
});

test('a user command is one line at info', async (t) => {
  const logs = captureLogs(t);
  const w = await world(t);
  await create(w, [PLUG]);
  logs.clear();
  const device = discovered(w, PLUG);
  await w.fake.setValue(device, device.features[0], 1);
  assert.equal(logs.lines.length, 1, logs.texts().join('\n'));
  logs.clear();
  await w.fake.sceneAction('activate_scene', { scene: 'Code button' });
  assert.equal(logs.lines.length, 1, logs.texts().join('\n'));
});

test('Gladys refusing the states is logged once', async (t) => {
  const logs = captureLogs(t);
  const w = await world(t);
  await create(w, [POWER]);
  logs.clear();
  w.gladys.publishChangedStates = async () => {
    throw new Error('HTTP 500');
  };
  for (let i = 0; i < 4; i += 1) {
    w.zway.update(POWER, { level: 18 + i });
    await w.hub.cycle();
  }
  assert.equal(logs.lines.length, 1, logs.texts().join('\n'));
  assert.match(logs.lines[0].text, /States refused/);
});

test('LOG_LEVEL=debug: each problem; never the password, the token or a session id', async (t) => {
  const logs = captureLogs(t, 'debug');
  const token = 'c0ffee00-0000-4000-8000-000000000001';
  const w = await world(t);
  w.zway.down = true;
  await w.hub.cycle();
  await w.hub.cycle();
  w.zway.down = false;
  w.zway.expireSessions();
  await w.hub.cycle();
  const withToken = await world(t, { config: { host: ZWAY_HOST, token: `box/${token}` } });
  await withToken.hub.cycle();
  const text = logs.texts().join('\n');
  assert.match(text, /\[DEBUG\].*again/);
  assert.ok(!text.includes(PASSWORD), 'never the password');
  assert.ok(!text.includes(token), 'never the token');
  assert.ok(!/sid-\d/.test(text), 'never a session id');
});
