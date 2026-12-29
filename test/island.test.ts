import assert from 'node:assert/strict';
import { test } from 'node:test';
import { updateIsland, type CursorPosition, type IslandState } from '../source/island.ts';

const area = { left: 800, right: 1120, bottom: 48, screenTop: 0 };
const topMiddle = { x: 960, y: 0 };
const overIsland = { x: 960, y: 30 };
const elsewhere = { x: 960, y: 500 };
const lowered: IslandState = { raised: false, changingSince: null };
const raised: IslandState = { raised: true, changingSince: null };

function follow(state: IslandState, steps: [number, CursorPosition][]): boolean {
  return steps.reduce((current, [now, cursor]) => updateIsland(current, cursor, area, now), state).raised;
}

test('resting at the top middle raises the island', () => {
  assert.equal(follow(lowered, [[0, topMiddle], [100, topMiddle]]), false);
  assert.equal(follow(lowered, [[0, topMiddle], [100, topMiddle], [200, topMiddle]]), true);
});

test('only passing the top edge does not raise it', () => {
  assert.equal(follow(lowered, [[0, topMiddle], [100, elsewhere], [200, topMiddle], [300, topMiddle]]), false);
});

test('the top edge beside the island and the area below the edge do not raise it', () => {
  for (const cursor of [{ x: 799, y: 0 }, { x: 1121, y: 0 }, overIsland]) {
    assert.equal(follow(lowered, [[0, cursor], [1000, cursor]]), false);
  }
});

test('it stays raised while the cursor is on it', () => {
  assert.equal(follow(raised, [[0, overIsland], [5000, overIsland], [9000, topMiddle]]), true);
});

test('it is lowered a moment after the cursor leaves', () => {
  assert.equal(follow(raised, [[0, elsewhere], [300, elsewhere]]), true);
  assert.equal(follow(raised, [[0, elsewhere], [300, elsewhere], [400, elsewhere]]), false);
});

test('coming back in time keeps it raised', () => {
  assert.equal(follow(raised, [[0, elsewhere], [300, overIsland], [500, elsewhere], [700, elsewhere]]), true);
});

test('a screen placed above or below the main one is respected', () => {
  const lowerScreen = { left: 800, right: 1120, bottom: 1128, screenTop: 1080 };
  const waiting = updateIsland(lowered, { x: 960, y: 1080 }, lowerScreen, 0);
  assert.equal(updateIsland(waiting, { x: 960, y: 1080 }, lowerScreen, 200).raised, true);
  const above = updateIsland(lowered, { x: 960, y: 1000 }, lowerScreen, 0);
  assert.equal(updateIsland(above, { x: 960, y: 1000 }, lowerScreen, 200).raised, false);
});
