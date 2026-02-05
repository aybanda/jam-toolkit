import test from 'node:test';
import assert from 'node:assert/strict';
import { retry } from '../dist/index.js';

test('retry resolves after failures', async () => {
  let calls = 0;
  const result = await retry(async () => {
    calls += 1;
    if (calls < 3) throw new Error('fail');
    return 'ok';
  }, { maxAttempts: 3, backoff: 'fixed', baseDelayMs: 1 });

  assert.equal(result, 'ok');
  assert.equal(calls, 3);
});
