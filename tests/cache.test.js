import test from 'node:test';
import assert from 'node:assert/strict';
import { cache } from '../dist/index.js';

test('cache memoizes with ttl', async () => {
  let calls = 0;
  const fn = async (value) => {
    calls += 1;
    return value + calls;
  };

  const cached = cache(fn, 50);
  const a = await cached(1);
  const b = await cached(1);

  assert.equal(a, b);
  assert.equal(calls, 1);
});
