import test from 'node:test';
import assert from 'node:assert/strict';
import { generateSlug } from '../dist/index.js';

test('generateSlug normalizes', () => {
  assert.equal(generateSlug('Hello World!'), 'hello-world');
});
