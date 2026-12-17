import test from 'node:test';
import assert from 'node:assert/strict';
import { selectSolutionsForNewVersion } from '@/server/webb/solution-carry-forward';
import { hashWebbSolutionContent } from '@/server/webb/solutions-contract';
import { resolveNewerSolutionDisplayDetails } from '@/server/webb/solution-display-details';

test('carry forward only intact released solutions for parts in the new version', () => {
 const content = { name: 'Lesson', kind: 'Video', videoUrl: 'https://example.com/video.mp4' };
 const solution = { status: 'RELEASED', partId: 'part-x', content, contentHash: hashWebbSolutionContent(content), manifestHash: 'old' };
 assert.deepEqual(selectSolutionsForNewVersion([solution], 'old', ['part-x']), [solution]);
 assert.deepEqual(selectSolutionsForNewVersion([{ ...solution, status: 'DRAFT' }], 'old', ['part-x']), []);
 assert.deepEqual(selectSolutionsForNewVersion([solution], 'old', ['part-y']), []);
 assert.throws(() => selectSolutionsForNewVersion([{ ...solution, contentHash: 'wrong' }], 'old', ['part-x']));
 assert.throws(() => selectSolutionsForNewVersion([solution], 'different', ['part-x']));
});

test('a submitted older exam can display edits to the same published video without changing its media', () => {
 const version = { examSetId: 'set-a', revision: 2 };
 const source = { name: 'Lesson', kind: 'Video', videoUrl: 'https://example.com/video.mp4', summary: 'Old summary', tutor: 'Old tutor', pdfSha256: 'a'.repeat(64) };
 const original = { scopeKey: 'solution:one', partId: 'part-x', content: source, contentHash: hashWebbSolutionContent(source) };
 const edited = { ...source, tutor: 'New tutor', summary: '', tutorBio: 'First line\nSecond line', lineUrl: 'https://line.me/example', pdfSha256: 'b'.repeat(64) };
 const updatedAt = new Date('2026-12-17T09:30:00Z');
 const current = {
   ...original,
   content: edited,
   contentHash: hashWebbSolutionContent(edited),
   status: 'RELEASED',
   manifestHash: 'current',
   updatedAt,
   examVersion: { ...version, revision: 3, manifestHash: 'current', status: 'PUBLISHED', publishedAt: updatedAt },
 };
 assert.deepEqual(resolveNewerSolutionDisplayDetails(original, version, current), {
   details: { tutor: 'New tutor', summary: '', tutorBio: 'First line\nSecond line', lineUrl: 'https://line.me/example' },
   detailsUpdatedAt: updatedAt.toISOString(),
 });

 const differentVideo = { ...edited, videoUrl: 'https://example.com/different.mp4' };
 for (const invalid of [
   { ...current, content: differentVideo, contentHash: hashWebbSolutionContent(differentVideo) },
   { ...current, status: 'RETIRED' },
   { ...current, status: 'DRAFT' },
   { ...current, partId: 'part-y' },
   { ...current, scopeKey: 'solution:two' },
   { ...current, manifestHash: 'different' },
   { ...current, contentHash: 'invalid' },
   { ...current, examVersion: { ...current.examVersion, examSetId: 'set-b' } },
   { ...current, examVersion: { ...current.examVersion, status: 'DRAFT', publishedAt: null } },
 ]) {
   assert.equal(resolveNewerSolutionDisplayDetails(original, version, invalid), undefined);
 }
 assert.equal(resolveNewerSolutionDisplayDetails(original, { ...version, revision: 3 }, current), undefined);

 const videoSha = 'c'.repeat(64);
 const legacyUpload = { name: 'Recorded lesson', kind: 'Video', videoSha256: videoSha, videoObjectId: videoSha, videoMimeType: 'video/mp4' };
 const updatedUpload = { ...legacyUpload, videoName: 'lesson.mp4', tutor: 'Tutor' };
 assert.deepEqual(
   resolveNewerSolutionDisplayDetails(
     { ...original, content: legacyUpload, contentHash: hashWebbSolutionContent(legacyUpload) },
     version,
     { ...current, content: updatedUpload, contentHash: hashWebbSolutionContent(updatedUpload) },
   )?.details,
   { tutor: 'Tutor' },
 );
});
