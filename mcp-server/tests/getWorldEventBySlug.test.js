import { test } from 'node:test';
import assert from 'node:assert/strict';
import { handler, name } from '../tools/getWorldEventBySlug.js';

test('returns the world event with its description as an object', async () => {
  let asked;
  const result = await handler({ slug: ' invented ' }, async (path) => {
    asked = path;
    return { title: 'Invented', description: '{"version":1,"blocks":[]}' };
  });
  assert.equal(name, 'getWorldEventBySlug');
  assert.equal(asked, '/world-events/invented');
  assert.deepEqual(JSON.parse(result.content[0].text).description, { version: 1, blocks: [] });
});

test('a 404 is "not found" and a blank slug asks nothing', async () => {
  const missing = await handler({ slug: 'none' }, async () => { throw Object.assign(new Error('x'), { status: 404 }); });
  assert.equal(missing.isError, true);
  assert.match(missing.content[0].text, /not found/);
  const blank = await handler({ slug: ' ' }, async () => assert.fail('no request'));
  assert.equal(blank.isError, true);
});
