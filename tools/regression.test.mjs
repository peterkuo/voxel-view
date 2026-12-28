import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
const { LEVELS } = createRequire(import.meta.url)('../levels.js');
const source = readFileSync(new URL('../app.js', import.meta.url), 'utf8');
const merge = runInNewContext('(' + source.match(/function mergeProgress[\s\S]*?\n *\}/)[0] + ')', { LEVELS });

test('two open tabs can complete different levels in either order', () => {
  const ids = LEVELS.slice(0, 2).map(l => l.id);
  for (const [a,b] of [ids, [...ids].reverse()]) {
    let state = merge(null, {}, a);
    state = merge(state, { lastLevel: 2 });
    state = merge(state, {}, b);
    state = merge(state, { sound: false }, a);
    assert.deepEqual([...state.solvedLevels], ids);
    assert.equal(state.lastLevel, 2);
    assert.equal(state.sound, false);
  }
});

test('preferences cannot revive cleared progress', () => {
  assert.deepEqual([...merge(null, { sound: false }).solvedLevels], []);
});
