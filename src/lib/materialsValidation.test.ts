import test from 'node:test';
import assert from 'node:assert/strict';
import {
  studyMaterialCreateSchema,
  validateGoogleDriveUrl,
} from './materialsValidation';
import { isKnownRoute } from './routes';

const BATCH_UUID = '11111111-1111-4111-8111-111111111111';
const SUBJECT_UUID = '22222222-2222-4222-8222-222222222222';

test('validateGoogleDriveUrl accepts legitimate Drive and Docs share URLs', () => {
  const fileRes = validateGoogleDriveUrl(
    'https://drive.google.com/file/d/1AbCdeFgHiJkLmNoPqRsTuVwXyZ123456/view?usp=sharing',
  );
  assert.equal(fileRes.valid, true);
  assert.equal(fileRes.resourceKind, 'Google Drive File');

  const folderRes = validateGoogleDriveUrl(
    'https://drive.google.com/drive/folders/1AbCdeFgHiJkLmNoPqRsTuVwXyZ123456?usp=drive_link',
  );
  assert.equal(folderRes.valid, true);
  assert.equal(folderRes.resourceKind, 'Google Drive Folder');

  const openRes = validateGoogleDriveUrl(
    'https://drive.google.com/open?id=1AbCdeFgHiJkLmNoPqRsTuVwXyZ123456',
  );
  assert.equal(openRes.valid, true);

  const docsRes = validateGoogleDriveUrl(
    'https://docs.google.com/presentation/d/1AbCdeFgHiJkLmNoPqRsTuVwXyZ123456/edit',
  );
  assert.equal(docsRes.valid, true);
  assert.equal(docsRes.resourceKind, 'Google Slides');
});

test('validateGoogleDriveUrl rejects insecure, non-Drive, and malformed URLs', () => {
  assert.equal(validateGoogleDriveUrl('http://drive.google.com/file/d/1234567890123/view').valid, false);
  assert.equal(validateGoogleDriveUrl('https://evil.example.com/file/d/1234567890123').valid, false);
  assert.equal(validateGoogleDriveUrl('javascript:alert(1)').valid, false);
  assert.equal(validateGoogleDriveUrl('https://drive.google.com/file/d/short/view').valid, false);
  assert.equal(validateGoogleDriveUrl('https://user:pass@drive.google.com/file/d/1AbCdeFgHiJkLmNoPqRsTuVwXyZ/view').valid, false);
});

test('studyMaterialCreateSchema validates payload and rejects non-Drive URL', () => {
  const valid = studyMaterialCreateSchema.safeParse({
    title: 'Electrostatics Formula & PYQ Sheet',
    description: 'Chapter 1 revision notes for Batch A',
    driveUrl: 'https://drive.google.com/file/d/1AbCdeFgHiJkLmNoPqRsTuVwXyZ123456/view?usp=sharing',
    materialType: 'pdf_notes',
    batchId: BATCH_UUID,
    subjectId: SUBJECT_UUID,
    isPublished: true,
  });
  assert.equal(valid.success, true);

  const invalid = studyMaterialCreateSchema.safeParse({
    title: 'Bad Link',
    driveUrl: 'https://dropbox.com/s/abc/notes.pdf',
    materialType: 'pdf_notes',
    batchId: BATCH_UUID,
    subjectId: SUBJECT_UUID,
  });
  assert.equal(invalid.success, false);
});

test('Phase 5 materials portal routes are registered', () => {
  assert.equal(isKnownRoute('/faculty/materials'), true);
  assert.equal(isKnownRoute('/student/materials'), true);
});
