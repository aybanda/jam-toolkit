import test from 'node:test';
import assert from 'node:assert/strict';
import { parseChallenge } from '../dist/index.js';

test('parseChallenge extracts title and sections', () => {
  const md = `# Title\n\nDescription text\n\n## Rules\n- Be nice\n`;
  const parsed = parseChallenge(md);
  assert.equal(parsed.title, 'Title');
  assert.ok(parsed.description.includes('Description'));
  assert.equal(parsed.sections[0].heading, 'Rules');
});
