import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeAdmissionsAnalytics,
  formatFileSize,
  isEnquiryDone,
  parseSafeVideoEmbed,
  sanitizeSuccessStoryForPublic,
} from './advancedUtils';
import type { SuccessStory } from './advancedTypes';

test('parseSafeVideoEmbed allows YouTube, YouTube Live, Shorts, protocol-less, and Vimeo URLs and blocks unsafe hosts', () => {
  const yt = parseSafeVideoEmbed('https://www.youtube.com/watch?v=dQw4w9WgXcQ');
  assert.ok(yt);
  assert.equal(yt.provider, 'youtube');
  assert.equal(yt.embedUrl, 'https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ?rel=0&modestbranding=1');
  assert.equal(yt.thumbnailUrl, 'https://img.youtube.com/vi/dQw4w9WgXcQ/hqdefault.jpg');

  const short = parseSafeVideoEmbed('youtu.be/dQw4w9WgXcQ');
  assert.equal(short?.videoId, 'dQw4w9WgXcQ');

  const live = parseSafeVideoEmbed('https://www.youtube.com/live/dQw4w9WgXcQ?si=abc');
  assert.equal(live?.videoId, 'dQw4w9WgXcQ');
  assert.equal(live?.embedUrl, 'https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ?rel=0&modestbranding=1');

  const vimeo = parseSafeVideoEmbed('https://vimeo.com/123456789');
  assert.equal(vimeo?.provider, 'vimeo');
  assert.equal(vimeo?.embedUrl, 'https://player.vimeo.com/video/123456789?dnt=1');

  assert.equal(parseSafeVideoEmbed('javascript:alert(1)'), null);
  assert.equal(parseSafeVideoEmbed('<iframe src="https://evil.example"></iframe>'), null);
  assert.equal(parseSafeVideoEmbed('https://evil.example/watch?v=dQw4w9WgXcQ'), null);
});

test('sanitizeSuccessStoryForPublic enforces verification workflow and granular consent', () => {
  const base: SuccessStory = {
    id: 'st-1',
    studentName: 'Test Student',
    examType: 'JEE',
    academicYear: 2026,
    rankText: 'AIR 100',
    percentile: '99.5',
    instituteSelection: 'IIT',
    achievementTitle: 'Selected',
    description: 'Consistent hard work.',
    imageUrl: 'https://example.com/p.webp',
    videoUrl: 'https://youtu.be/dQw4w9WgXcQ',
    verificationStatus: 'draft',
    verificationEvidence: 'Internal scorecard ref',
    consentName: true,
    consentPhoto: false,
    consentRank: false,
    consentVideo: false,
    isFeatured: true,
    isArchived: false,
    published: true,
    displayOrder: 0,
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
  };

  // Draft must never appear publicly
  assert.equal(sanitizeSuccessStoryForPublic(base), null);

  // Published without name consent must never appear publicly
  assert.equal(sanitizeSuccessStoryForPublic({ ...base, verificationStatus: 'published', consentName: false }), null);

  // Published with only name consent strips photo, rank, percentile, video, and internal evidence
  const pub = sanitizeSuccessStoryForPublic({ ...base, verificationStatus: 'published' });
  assert.ok(pub);
  assert.equal(pub.imageUrl, null);
  assert.equal(pub.rankText, '');
  assert.equal(pub.percentile, '');
  assert.equal(pub.videoUrl, null);
  assert.equal(pub.verificationEvidence, '');
});

test('computeAdmissionsAnalytics computes pending vs done metrics, excludes test/archived records, and handles zero division', () => {
  const now = new Date('2026-05-15T12:00:00.000Z');
  const enquiries = [
    { id: '1', program: 'JEE', status: 'closed', enquirySource: 'website', createdAt: '2026-05-10T10:00:00.000Z' },
    { id: '2', program: 'NEET', status: 'contacted', enquirySource: 'website', createdAt: '2026-05-12T10:00:00.000Z' },
    { id: '3', program: 'JEE', status: 'new', enquirySource: 'website', createdAt: '2026-05-14T10:00:00.000Z' },
    { id: '4', program: 'NEET', status: 'closed', enquirySource: 'walk-in', createdAt: '2026-05-14T10:00:00.000Z' },
    { id: '5', program: 'JEE', status: 'admitted', isTestOrArchived: true, createdAt: '2026-05-14T10:00:00.000Z' },
  ];

  const report = computeAdmissionsAnalytics(enquiries, { preset: 'month' }, now);
  assert.equal(report.totalEnquiries, 4);
  assert.equal(report.excludedCount, 1);
  assert.equal(report.jeeEnquiries, 2);
  assert.equal(report.neetEnquiries, 2);
  assert.equal(report.doneEnquiries, 2);
  assert.equal(report.pendingEnquiries, 2);
  assert.equal(report.conversionRate, 50);

  assert.equal(isEnquiryDone('closed'), true);
  assert.equal(isEnquiryDone('new'), false);

  const empty = computeAdmissionsAnalytics([], { preset: 'today' }, now);
  assert.equal(empty.conversionRate, 0);
  assert.equal(empty.pendingEnquiries, 0);
  assert.equal(empty.doneEnquiries, 0);
  assert.equal(formatFileSize(1536), '1.5 KB');
});
