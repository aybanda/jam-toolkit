import test from 'node:test';
import assert from 'node:assert/strict';
import { rateLimit } from '../dist/index.js';

test('rateLimit enforces spacing', async () => {
  const calls = [];
  const fn = async () => calls.push(Date.now());
  const limited = rateLimit(fn, 5); // 200ms

  await Promise.all([limited(), limited(), limited()]);

  assert.ok(calls.length === 3);
  assert.ok(calls[1] - calls[0] >= 150);
});
