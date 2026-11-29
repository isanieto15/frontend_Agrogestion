import assert from 'node:assert/strict';
import test from 'node:test';
import { PRODUCTION_API_URL, resolveApiUrl } from './apiUrl.js';

test('configured API URL takes precedence in production builds', () => {
  assert.equal(
    resolveApiUrl('http://localhost:3000', true),
    'http://localhost:3000',
  );
});

test('configured API URL is trimmed before use', () => {
  assert.equal(resolveApiUrl('  http://localhost:3000  ', false), 'http://localhost:3000');
});

test('local development defaults to localhost when no API URL is configured', () => {
  assert.equal(resolveApiUrl(undefined, false), 'http://localhost:3000');
});

test('production keeps its configured fallback when no API URL is set', () => {
  assert.equal(resolveApiUrl(undefined, true), PRODUCTION_API_URL);
});
