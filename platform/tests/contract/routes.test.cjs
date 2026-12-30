const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '../..');
const screens = require('../../apps/web/src/config/screens.json');

test('All blueprint routes have distinct Next.js pages and Figma frames', () => {
  const source = fs.readFileSync(path.join(root, 'docs/lending/03.md'), 'utf8');
  const rows = [...source.matchAll(/^\| (S\d+) (\/\S+) /gm)];
  assert.equal(rows.length, 22);
  assert.equal(Object.keys(screens).length, rows.length);
  const frames = new Set();
  for (const [, id, route] of rows) {
    assert.equal(screens[id].route, route);
    const frame = new URL(screens[id].figma).searchParams.get('node-id');
    assert.ok(frame);
    frames.add(frame);
    const file = path.join(root, 'apps/web/src/app', route.replace(':id', '[id]'), 'page.tsx');
    assert.ok(fs.readFileSync(file, 'utf8').includes('id="' + id + '"'), id);
  }
  assert.equal(frames.size, 22);
});
