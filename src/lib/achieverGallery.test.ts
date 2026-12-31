import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildAchieverGalleryDescription,
  buildAchieverGalleryTitle,
  getGalleryThemeTextColor,
  isFallbackGalleryImage,
  makeAchieverInitials,
  mapAchieversToGalleryItems,
} from './achieverGallery';
import type { PublicResult } from './types';

function makeResult(overrides: Partial<PublicResult> = {}): PublicResult {
  return {
    id: 'res-1',
    studentDisplayName: 'Zoya Siddiqui',
    program: 'NEET',
    examYear: 2026,
    achievement: 'Consistent NCERT mastery across 45 full-syllabus mocks.',
    rankOrScore: '685 / 720',
    percentile: '99.68 %ile',
    streamNote: 'NEET Intensive Dropper',
    course: 'NEET Dropper Batch',
    academicSession: '2025–2026',
    achievementTitle: 'Physics jump of +145 marks',
    achievementBadge: 'NEET Topper',
    successStory: '',
    preparationJourney: '',
    photoUrl: 'https://cdn.example.com/card.webp',
    photoDetailUrl: 'https://cdn.example.com/detail.webp',
    photoThumbUrl: 'https://cdn.example.com/thumb.webp',
    photoBlurUrl: null,
    displayOrder: 1,
    isArchived: false,
    permissionConfirmed: true,
    isPublished: true,
    isSample: false,
    ...overrides,
  };
}

test('makeAchieverInitials derives clean two-letter initials', () => {
  assert.equal(makeAchieverInitials('Zoya Siddiqui'), 'ZS');
  assert.equal(makeAchieverInitials('Anees'), 'A');
  assert.equal(makeAchieverInitials('   '), 'SI');
});

test('buildAchieverGalleryTitle and buildAchieverGalleryDescription format metadata crisply', () => {
  const sample = makeResult();
  assert.equal(buildAchieverGalleryTitle(sample), 'Zoya Siddiqui · 685 / 720');
  const desc = buildAchieverGalleryDescription(sample);
  assert.match(desc, /NEET 2026/);
  assert.match(desc, /99\.68 %ile/);
  assert.match(desc, /NEET Dropper Batch/);
  assert.match(desc, /Physics jump of \+145 marks/);
});

test('mapAchieversToGalleryItems filters unpublished/sample items, sorts, and falls back when photo missing', () => {
  const mapped = mapAchieversToGalleryItems([
    makeResult({
      id: 'res-draft',
      studentDisplayName: 'Hidden Student',
      isPublished: false,
      permissionConfirmed: false,
    }),
    makeResult({
      id: 'res-sample',
      studentDisplayName: 'Sample Student',
      isSample: true,
    }),
    makeResult({
      id: 'res-nophoto',
      studentDisplayName: 'Ayaan Khan',
      program: 'JEE',
      examYear: 2026,
      displayOrder: 2,
      rankOrScore: '99.4 %ile',
      photoUrl: null,
      photoDetailUrl: null,
      photoThumbUrl: null,
    }),
    makeResult({
      id: 'res-photo',
      studentDisplayName: 'Zoya Siddiqui',
      examYear: 2026,
      displayOrder: 1,
      permissionConfirmed: false,
    }),
  ]);

  assert.equal(mapped.length, 2);
  assert.equal(mapped[0].id, 'res-photo');
  assert.equal(mapped[0].image, 'https://cdn.example.com/detail.webp');
  assert.equal(isFallbackGalleryImage(mapped[0].image), false);

  assert.equal(mapped[1].id, 'res-nophoto');
  assert.equal(mapped[1].image, 'fallback:res-nophoto');
  assert.equal(isFallbackGalleryImage(mapped[1].image), true);
  assert.equal(mapped[1].initials, 'AK');
});

test('getGalleryThemeTextColor returns high-contrast SAHAR ink for light and dark modes', () => {
  assert.equal(getGalleryThemeTextColor(false), '#1F1A17');
  assert.equal(getGalleryThemeTextColor(true), '#FCF5F9');
});
