// -----------------------------------------------------------------------------
// The dashboard widget: counts over the devices added to Gladys, scene
// buttons, within the budget of the core (8 components, 2 texts).
// -----------------------------------------------------------------------------

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { validateWidgetContent } from '@gladysassistant/integration-sdk';
import { createAll, createWorld } from './helpers/world.js';

const get = async (world, settings = {}) => {
  const ack = await world.fake.widgetGet('zway_status', { settings });
  assert.equal(ack.success, true, ack.error);
  validateWidgetContent(ack.data.content);
  return ack.data.content.components;
};

test('counts: devices, failed, low batteries, open doors', async (t) => {
  const world = await createWorld();
  t.after(() => world.app.stop());
  await createAll(world);
  const [status] = await get(world);
  const values = Object.fromEntries(status.items.map((item) => [item.label.en, item.value]));
  assert.deepEqual(values, {
    'Devices in Gladys': world.fake.discoveredDevices.length,
    'Failed devices': 1,
    'Low batteries': 1,
    'Open doors and windows': 1,
  });
});

test('scene buttons: four at most, numbered keys, confirmation; counts can be hidden', async (t) => {
  const world = await createWorld();
  t.after(() => world.app.stop());
  const components = await get(world, {
    scenes: 'Code button, Night; code button, A, B, C',
    show_counts: false,
  });
  assert.equal(components.length, 4);
  assert.deepEqual(
    components.map((c) => [c.label, c.action.key, c.action.confirm]),
    [
      ['Code button', 'scene_1', true],
      ['Night', 'scene_2', true],
      ['A', 'scene_3', true],
      ['B', 'scene_4', true],
    ],
  );
  const ok = await world.fake.widgetAction('zway_status', 'scene_1', { scene: 'Code button' });
  assert.equal(ok.success, true);
  assert.equal(ok.data.message.fr, 'Scène Z-Way « Code button » activée.');
  const missing = await world.fake.widgetAction('zway_status', 'scene_2', { scene: 'Night' });
  assert.equal(missing.success, false);
  assert.ok(missing.error.fr);
});

test('not configured: a single text', async (t) => {
  const world = await createWorld({ config: {} });
  t.after(() => world.app.stop());
  const components = await get(world, { scenes: 'Night' });
  assert.equal(components.length, 1);
  assert.equal(components[0].type, 'text');
});
