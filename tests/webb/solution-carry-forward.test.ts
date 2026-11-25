import test from 'node:test';
import assert from 'node:assert/strict';
import { selectSolutionsForNewVersion } from '@/server/webb/solution-carry-forward';
import { hashWebbSolutionContent } from '@/server/webb/solutions-contract';

test('carry forward only intact released solutions for parts in the new version', () => {
 const content = { name: 'Lesson', kind: 'Video', videoUrl: 'https://example.com/video.mp4' };
 const solution = { status: 'RELEASED', partId: 'part-x', content, contentHash: hashWebbSolutionContent(content), manifestHash: 'old' };
 assert.deepEqual(selectSolutionsForNewVersion([solution], 'old', ['part-x']), [solution]);
 assert.deepEqual(selectSolutionsForNewVersion([{ ...solution, status: 'DRAFT' }], 'old', ['part-x']), []);
 assert.deepEqual(selectSolutionsForNewVersion([solution], 'old', ['part-y']), []);
 assert.throws(() => selectSolutionsForNewVersion([{ ...solution, contentHash: 'wrong' }], 'old', ['part-x']));
 assert.throws(() => selectSolutionsForNewVersion([solution], 'different', ['part-x']));
});
