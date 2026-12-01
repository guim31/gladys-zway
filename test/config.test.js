import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_CONFIG, normalizeConfig, parseHostUrl } from '../src/config.js';
import { bearerOf } from '../src/zway/client.js';

test('the address: a bare host gets port 8083, a URL keeps its own', () => {
  assert.equal(parseHostUrl('192.0.2.20'), 'http://192.0.2.20:8083');
  assert.equal(parseHostUrl(' razberry.local '), 'http://razberry.local:8083');
  assert.equal(parseHostUrl('192.0.2.20:8084'), 'http://192.0.2.20:8084');
  assert.equal(
    parseHostUrl('http://192.0.2.20:8083/smarthome/#/dashboard'),
    'http://192.0.2.20:8083',
  );
  assert.equal(parseHostUrl('https://zway.example.org'), 'https://zway.example.org');
  for (const bad of ['', '   ', 'ftp://x', 'http://admin:pw@192.0.2.20', null, 42]) {
    assert.equal(parseHostUrl(bad), null, String(bad));
  }
});

test('normalization: defaults, intervals, lock control', () => {
  const config = normalizeConfig({});
  assert.equal(config.url, null);
  assert.equal(config.username, DEFAULT_CONFIG.username);
  assert.equal(config.pollIntervalMs, 5000);
  assert.equal(config.lockControl, false);
  assert.equal(config.language, 'fr');
  assert.equal(normalizeConfig({ poll_interval: 30 }).pollIntervalMs, 30000);
  assert.equal(normalizeConfig({ poll_interval: '7' }).pollIntervalMs, 5000);
  assert.equal(normalizeConfig({ lock_control: true }).lockControl, true);
  assert.equal(normalizeConfig({ token: '  abc ' }).token, 'abc');
});

test('a token is sent with its prefix, or a placeholder one', () => {
  assert.equal(bearerOf('abc'), 'gladys/abc');
  assert.equal(bearerOf('box/abc'), 'box/abc');
});
