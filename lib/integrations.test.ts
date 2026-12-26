import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import {
  decodeAndValidatePdfBase64,
  fetchGoogleReviews,
  getGoogleReviewsConfig,
  isPdfMagicBytes,
  resetGoogleReviewsCacheForTest,
  resolveLocalProspectusPath,
} from './integrations';

test('PDF validation accepts real %PDF- bytes and rejects spoofed or empty payloads', () => {
  const validPdf = Buffer.from('%PDF-1.7\n1 0 obj\n<<>>\nendobj\n%%EOF', 'ascii');
  assert.equal(isPdfMagicBytes(validPdf), true);
  const decoded = decodeAndValidatePdfBase64(`data:application/pdf;base64,${validPdf.toString('base64')}`);
  assert.equal(decoded.sizeBytes, validPdf.length);

  assert.throws(() => decodeAndValidatePdfBase64('data:text/html;base64,PGh0bWw+PC9odG1sPg=='));
  assert.throws(() => decodeAndValidatePdfBase64(`data:application/pdf;base64,${Buffer.from('NOTPDF').toString('base64')}`));
});

test('resolveLocalProspectusPath accepts standard UUIDs and rejects path traversal', () => {
  const uuid = crypto.randomUUID();
  const safe = resolveLocalProspectusPath(uuid);
  assert.ok(safe && safe.endsWith(`${uuid}.pdf`));
  assert.equal(resolveLocalProspectusPath('../etc/passwd'), null);
  assert.equal(resolveLocalProspectusPath('abc'), null);
  assert.equal(resolveLocalProspectusPath('foo/bar'), null);
});

test('getGoogleReviewsConfig reads GOOGLE_PLACES_API_KEY, GOOGLE_MAPS_API_KEY, or VITE_GOOGLE_MAPS_API_KEY', () => {
  const prevPlaces = process.env.GOOGLE_PLACES_API_KEY;
  const prevMaps = process.env.GOOGLE_MAPS_API_KEY;
  const prevVite = process.env.VITE_GOOGLE_MAPS_API_KEY;
  delete process.env.GOOGLE_PLACES_API_KEY;
  delete process.env.GOOGLE_MAPS_API_KEY;
  delete process.env.VITE_GOOGLE_MAPS_API_KEY;

  try {
    const emptyCfg = getGoogleReviewsConfig();
    assert.equal(emptyCfg.configured, false);
    assert.ok(emptyCfg.missingVars.includes('VITE_GOOGLE_MAPS_API_KEY'));

    process.env.VITE_GOOGLE_MAPS_API_KEY = 'test-vite-maps-key';
    const viteCfg = getGoogleReviewsConfig();
    assert.equal(viteCfg.configured, true);
    assert.equal(viteCfg.apiKey, 'test-vite-maps-key');

    process.env.GOOGLE_PLACES_API_KEY = 'test-places-key';
    const placesCfg = getGoogleReviewsConfig();
    assert.equal(placesCfg.apiKey, 'test-places-key');
  } finally {
    if (prevPlaces !== undefined) process.env.GOOGLE_PLACES_API_KEY = prevPlaces;
    else delete process.env.GOOGLE_PLACES_API_KEY;
    if (prevMaps !== undefined) process.env.GOOGLE_MAPS_API_KEY = prevMaps;
    else delete process.env.GOOGLE_MAPS_API_KEY;
    if (prevVite !== undefined) process.env.VITE_GOOGLE_MAPS_API_KEY = prevVite;
    else delete process.env.VITE_GOOGLE_MAPS_API_KEY;
  }
});

test('fetchGoogleReviews returns honest unconfigured state without fabricating reviews', async () => {
  resetGoogleReviewsCacheForTest();
  const prevPlaces = process.env.GOOGLE_PLACES_API_KEY;
  const prevMaps = process.env.GOOGLE_MAPS_API_KEY;
  const prevVite = process.env.VITE_GOOGLE_MAPS_API_KEY;
  const prevPlace = process.env.GOOGLE_PLACE_ID;
  delete process.env.GOOGLE_PLACES_API_KEY;
  delete process.env.GOOGLE_MAPS_API_KEY;
  delete process.env.VITE_GOOGLE_MAPS_API_KEY;
  delete process.env.GOOGLE_PLACE_ID;

  try {
    const res = await fetchGoogleReviews({});
    assert.equal(res.configured, false);
    assert.equal(res.status, 'unconfigured');
    assert.deepEqual(res.reviews, []);
    assert.equal(res.rating, null);
    assert.ok(res.reviewsUrl.startsWith('https://'));
  } finally {
    if (prevPlaces !== undefined) process.env.GOOGLE_PLACES_API_KEY = prevPlaces;
    if (prevMaps !== undefined) process.env.GOOGLE_MAPS_API_KEY = prevMaps;
    if (prevVite !== undefined) process.env.VITE_GOOGLE_MAPS_API_KEY = prevVite;
    if (prevPlace !== undefined) process.env.GOOGLE_PLACE_ID = prevPlace;
  }
});
