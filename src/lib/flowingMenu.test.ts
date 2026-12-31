import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildMarqueeRepeatItems,
  findClosestEdge,
  getMarqueeDurationSeconds,
} from './flowingMenu';

test('findClosestEdge returns top when pointer enters near upper edge', () => {
  assert.equal(findClosestEdge(100, 4, 200, 64), 'top');
  assert.equal(findClosestEdge(0, 10, 200, 64), 'top');
});

test('findClosestEdge returns bottom when pointer enters near lower edge', () => {
  assert.equal(findClosestEdge(100, 60, 200, 64), 'bottom');
  assert.equal(findClosestEdge(180, 48, 200, 64), 'bottom');
});

test('findClosestEdge returns bottom on exact midpoint tie or degenerate size', () => {
  assert.equal(findClosestEdge(100, 32, 200, 64), 'bottom');
  assert.equal(findClosestEdge(10, 10, 0, 0), 'bottom');
});

test('buildMarqueeRepeatItems uses custom marqueeText and clamps count', () => {
  assert.deepEqual(buildMarqueeRepeatItems('Courses', 'IIT-JEE & NEET', 3), [
    'IIT-JEE & NEET',
    'IIT-JEE & NEET',
    'IIT-JEE & NEET',
  ]);
  assert.equal(buildMarqueeRepeatItems('Fees', undefined, 1).length, 2);
  assert.equal(buildMarqueeRepeatItems('Fees', undefined, 25).length, 12);
  assert.deepEqual(buildMarqueeRepeatItems('   ', '   '), []);
});

test('getMarqueeDurationSeconds scales smoothly for longer labels', () => {
  const shortDur = getMarqueeDurationSeconds('Fees', 14);
  const longDur = getMarqueeDurationSeconds('Student Records & Fee Desk', 14);
  assert.ok(longDur > shortDur);
  assert.ok(shortDur >= 6);
});
