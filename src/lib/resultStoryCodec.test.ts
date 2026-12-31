import test from 'node:test';
import assert from 'node:assert/strict';
import {
  decodeAchievementStoryMeta,
  encodeAchievementWithStoryMeta,
  mergeResultStoryMeta,
} from './resultStoryCodec';

test('encodeAchievementWithStoryMeta returns plain text when extended story metadata is empty', () => {
  assert.equal(encodeAchievementWithStoryMeta('  Qualified JEE Main  ', {}), 'Qualified JEE Main');
  assert.equal(
    encodeAchievementWithStoryMeta('State Topper', { successStory: '   ', course: '' }),
    'State Topper',
  );
});

test('encodeAchievementWithStoryMeta + decodeAchievementStoryMeta round-trips rich story fields cleanly', () => {
  const encoded = encodeAchievementWithStoryMeta('Cleared JEE with consistent test discipline.', {
    course: 'Two-Year JEE Classroom',
    academicSession: '2024–2026',
    achievementTitle: 'From 72%ile in mock 1 to 99.4%ile final score',
    achievementBadge: 'JEE 2026 Star',
    successStory:
      'Daily doubt sessions at SAHAR and strict weekly error logs helped me convert weak mechanics chapters into scoring topics.',
    preparationJourney: 'Completed NCERT + module sheets twice before January attempt.',
  });

  const decoded = decodeAchievementStoryMeta(encoded);
  assert.equal(decoded.plainAchievement, 'Cleared JEE with consistent test discipline.');
  assert.equal(decoded.meta.course, 'Two-Year JEE Classroom');
  assert.equal(decoded.meta.academicSession, '2024–2026');
  assert.equal(
    decoded.meta.achievementTitle,
    'From 72%ile in mock 1 to 99.4%ile final score',
  );
  assert.equal(decoded.meta.achievementBadge, 'JEE 2026 Star');
  assert.match(decoded.meta.successStory || '', /Daily doubt sessions at SAHAR/);
  assert.match(decoded.meta.preparationJourney || '', /Completed NCERT/);
});

test('handles empty plain achievement, embedded --> sequences, and re-encoding idempotently', () => {
  const first = encodeAchievementWithStoryMeta('', {
    successStory: 'Step 1 --> Step 2 breakthrough in Organic Chemistry.',
  });
  const second = encodeAchievementWithStoryMeta(first, {
    successStory: 'Updated story',
    course: 'NEET Dropper',
  });
  const decoded = decodeAchievementStoryMeta(second);
  assert.equal(decoded.plainAchievement, '');
  assert.equal(decoded.meta.successStory, 'Updated story');
  assert.equal(decoded.meta.course, 'NEET Dropper');

  const safeComment = decodeAchievementStoryMeta(first);
  assert.equal(safeComment.meta.successStory, 'Step 1 --> Step 2 breakthrough in Organic Chemistry.');
});

test('decodeAchievementStoryMeta tolerates legacy plain text and malformed metadata blocks', () => {
  assert.deepEqual(decodeAchievementStoryMeta('Plain achievement summary'), {
    plainAchievement: 'Plain achievement summary',
    meta: {},
  });
  assert.deepEqual(decodeAchievementStoryMeta('Summary <!--SAHAR_STORY_META:{not-json}-->'), {
    plainAchievement: 'Summary',
    meta: {},
  });
});

test('mergeResultStoryMeta preserves untouched fields and clears explicitly emptied fields', () => {
  const merged = mergeResultStoryMeta(
    {
      course: 'NEET Classroom',
      achievementBadge: 'Top 1%',
      successStory: 'Original story',
    },
    {
      successStory: 'Revised detailed story',
      achievementBadge: '',
      preparationJourney: 'Focused daily revision',
    },
  );
  assert.deepEqual(merged, {
    course: 'NEET Classroom',
    successStory: 'Revised detailed story',
    preparationJourney: 'Focused daily revision',
  });
});
