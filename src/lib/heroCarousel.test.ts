import test from 'node:test';
import assert from 'node:assert/strict';
import {
  HERO_SLIDE_INTERVAL_MS,
  clampHeroIndex,
  getNextHeroIndex,
  getPrevHeroIndex,
} from './heroCarousel';

test('hero carousel auto-scroll interval is 5 seconds (5000ms)', () => {
  assert.equal(HERO_SLIDE_INTERVAL_MS, 5000);
});

test('getNextHeroIndex advances from JEE (0) to NEET (1) and loops back to JEE (0)', () => {
  assert.equal(getNextHeroIndex(0, 2), 1);
  assert.equal(getNextHeroIndex(1, 2), 0);
  assert.equal(getNextHeroIndex(0, 1), 0);
});

test('getPrevHeroIndex wraps cleanly from first poster to last poster', () => {
  assert.equal(getPrevHeroIndex(0, 2), 1);
  assert.equal(getPrevHeroIndex(1, 2), 0);
  assert.equal(getPrevHeroIndex(0, 0), 0);
});

test('clampHeroIndex handles negative and out-of-range indices safely', () => {
  assert.equal(clampHeroIndex(-1, 2), 1);
  assert.equal(clampHeroIndex(3, 2), 1);
  assert.equal(clampHeroIndex(5, 0), 0);
});
