import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import sharp from 'sharp';
import {
  MAX_IMAGE_BYTES,
  decodeBase64Image,
  deleteStoredImageAssets,
  detectImageMimeFromMagicBytes,
  isBlockedIpAddress,
  processAndStoreImage,
  resolveLocalMediaPath,
  validateSafeExternalImageUrl,
} from './mediaService';

test('detectImageMimeFromMagicBytes accepts real PNG, JPEG, and WebP and rejects SVG/HTML/spoofed files', async () => {
  const pngBuf = await sharp({
    create: { width: 32, height: 32, channels: 4, background: { r: 84, g: 32, b: 184, alpha: 1 } },
  }).png().toBuffer();

  const jpegBuf = await sharp({
    create: { width: 32, height: 32, channels: 3, background: { r: 220, g: 210, b: 245 } },
  }).jpeg().toBuffer();

  const webpBuf = await sharp({
    create: { width: 32, height: 32, channels: 4, background: { r: 84, g: 32, b: 184, alpha: 1 } },
  }).webp().toBuffer();

  assert.equal(detectImageMimeFromMagicBytes(pngBuf), 'image/png');
  assert.equal(detectImageMimeFromMagicBytes(jpegBuf), 'image/jpeg');
  assert.equal(detectImageMimeFromMagicBytes(webpBuf), 'image/webp');

  assert.equal(detectImageMimeFromMagicBytes(Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"></svg>')), null);
  assert.equal(detectImageMimeFromMagicBytes(Buffer.from('<?xml version="1.0"?><svg></svg>')), null);
  assert.equal(detectImageMimeFromMagicBytes(Buffer.from('<!doctype html><html><body>hi</body></html>')), null);
  assert.equal(detectImageMimeFromMagicBytes(Buffer.from('not an image at all')), null);
  assert.equal(detectImageMimeFromMagicBytes(Buffer.from([0x89, 0x50, 0x4e])), null);
});

test('isBlockedIpAddress blocks private, loopback, link-local, metadata, and IPv4-mapped IPv6 addresses', () => {
  const blocked = [
    '127.0.0.1',
    '10.0.0.1',
    '172.16.0.1',
    '172.31.255.254',
    '192.168.1.10',
    '169.254.169.254',
    '100.64.0.1',
    '0.0.0.0',
    '224.0.0.1',
    '::1',
    '::',
    'fe80::1',
    'fc00::1',
    'fd12:3456::1',
    '::ffff:127.0.0.1',
    '::ffff:169.254.169.254',
    'not-an-ip',
  ];
  for (const ip of blocked) {
    assert.equal(isBlockedIpAddress(ip), true, `Expected ${ip} to be blocked`);
  }

  assert.equal(isBlockedIpAddress('8.8.8.8'), false);
  assert.equal(isBlockedIpAddress('1.1.1.1'), false);
  assert.equal(isBlockedIpAddress('2606:4700:4700::1111'), false);
});

test('validateSafeExternalImageUrl rejects non-HTTPS, credentials, custom ports, localhost, and private IPs', async () => {
  const cases = [
    'http://example.com/photo.png',
    'javascript:alert(1)',
    'https://user:pass@example.com/photo.png',
    'https://example.com:8443/photo.png',
    'https://localhost/photo.png',
    'https://service.internal/photo.png',
    'https://127.0.0.1/photo.png',
    'https://169.254.169.254/latest/meta-data/',
    'https://192.168.1.5/photo.png',
  ];
  for (const url of cases) {
    const result = await validateSafeExternalImageUrl(url);
    assert.equal(result.ok, false, `Expected ${url} to be rejected`);
  }
});

test('resolveLocalMediaPath blocks path traversal and invalid filenames', () => {
  const valid = resolveLocalMediaPath('faculty', '12345678-1234-1234-1234-1234567890ab', 'card.webp');
  assert.ok(valid && valid.endsWith('faculty/12345678-1234-1234-1234-1234567890ab/card.webp'));

  assert.equal(resolveLocalMediaPath('../etc', '12345678-1234-1234-1234-1234567890ab', 'card.webp'), null);
  assert.equal(resolveLocalMediaPath('faculty', '../../secret', 'card.webp'), null);
  assert.equal(resolveLocalMediaPath('faculty', '12345678-1234-1234-1234-1234567890ab', 'evil.svg'), null);
  assert.equal(resolveLocalMediaPath('faculty', '12345678-1234-1234-1234-1234567890ab', '../card.webp'), null);
});

test('decodeBase64Image parses valid data URLs and rejects invalid payloads', () => {
  const res = decodeBase64Image('data:image/png;base64,iVBORw0KGgo=');
  assert.equal(res.declaredMime, 'image/png');
  assert.ok(res.buffer.length > 0);
  assert.throws(() => decodeBase64Image('not!valid!base64$$$'));
});

test('processAndStoreImage rejects SVG, spoofed MIME, empty, and oversized buffers', async () => {
  const svg = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="10" height="10"></svg>');
  await assert.rejects(
    () => processAndStoreImage({ buffer: svg, declaredMime: 'image/svg+xml', folder: 'faculty' }),
    /PNG, JPEG, and WebP/i,
  );
  await assert.rejects(
    () => processAndStoreImage({ buffer: svg, declaredMime: 'image/png', folder: 'faculty' }),
    /Invalid image format/i,
  );
  await assert.rejects(
    () => processAndStoreImage({ buffer: Buffer.alloc(0), declaredMime: 'image/png', folder: 'faculty' }),
    /empty/i,
  );
  await assert.rejects(
    () => processAndStoreImage({ buffer: Buffer.alloc(MAX_IMAGE_BYTES + 1), declaredMime: 'image/png', folder: 'faculty' }),
    /5 MB/i,
  );
});

test('processAndStoreImage optimizes PNG and JPEG to WebP variants and deleteStoredImageAssets cleans them up', async () => {
  // Temporarily disable Supabase env in this unit test so it exercises local disk storage cleanly without touching live bucket
  const prevUrl = process.env.SUPABASE_URL;
  const prevKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const prevSecret = process.env.SUPABASE_SECRET_KEY;
  delete process.env.SUPABASE_URL;
  delete process.env.SUPABASE_SERVICE_ROLE_KEY;
  delete process.env.SUPABASE_SECRET_KEY;

  try {
    const pngBuf = await sharp({
      create: { width: 1400, height: 1200, channels: 4, background: { r: 84, g: 32, b: 184, alpha: 1 } },
    }).png().toBuffer();

    const jpegBuf = await sharp({
      create: { width: 1200, height: 1600, channels: 3, background: { r: 120, g: 70, b: 200 } },
    }).jpeg({ quality: 92 }).toBuffer();

    const pngAsset = await processAndStoreImage({ buffer: pngBuf, declaredMime: 'image/png', folder: 'faculty' });
    assert.equal(pngAsset.storageBackend, 'local');
    assert.equal(pngAsset.width, 640);
    assert.equal(pngAsset.height, 640);
    assert.ok(pngAsset.photoBlurUrl.startsWith('data:image/webp;base64,'));
    assert.ok(pngAsset.cardBytes > 0 && pngAsset.thumbBytes > 0 && pngAsset.detailBytes > 0);
    assert.ok(pngAsset.thumbBytes < pngAsset.cardBytes || pngAsset.cardBytes < 50_000);

    const cardPath = resolveLocalMediaPath('faculty', pngAsset.assetId, 'card.webp');
    assert.ok(cardPath && fs.existsSync(cardPath));
    const cardMeta = await sharp(cardPath!).metadata();
    assert.equal(cardMeta.format, 'webp');

    const jpegAsset = await processAndStoreImage({ buffer: jpegBuf, declaredMime: 'image/jpeg', folder: 'results' });
    assert.equal(jpegAsset.storageBackend, 'local');
    const resultCardPath = resolveLocalMediaPath('results', jpegAsset.assetId, 'card.webp');
    assert.ok(resultCardPath && fs.existsSync(resultCardPath));

    await deleteStoredImageAssets([pngAsset.photoUrl, jpegAsset.photoUrl]);
    assert.equal(fs.existsSync(cardPath!), false);
    assert.equal(fs.existsSync(resultCardPath!), false);
  } finally {
    if (prevUrl !== undefined) process.env.SUPABASE_URL = prevUrl;
    if (prevKey !== undefined) process.env.SUPABASE_SERVICE_ROLE_KEY = prevKey;
    if (prevSecret !== undefined) process.env.SUPABASE_SECRET_KEY = prevSecret;
  }
});
