import test from 'node:test';
import assert from 'node:assert/strict';
import { selectSaveBindings } from '@/server/webb/exam-set-binding-parts';

test('saving an existing published set leaves legacy unbound offers untouched', () => {
  const rows = [{ examVersionId: 'published', versionBindingStatus: 'KNOWN' }, { examVersionId: null, versionBindingStatus: 'LEGACY_UNKNOWN' }];
  assert.deepEqual(selectSaveBindings(rows), [rows[0]]);
});

test('first save retains unbound offers when no version is bound', () => {
  const rows = [{ examVersionId: null, versionBindingStatus: 'LEGACY_UNKNOWN' }];
  assert.deepEqual(selectSaveBindings(rows), rows);
});

test('save scope includes the active version and the edited part, not unrelated drafts', async () => {
  const { selectSavePartScope } = await import('@/server/webb/exam-set-binding-parts');
  const parts = [{ id: 'a', code: 'A' }, { id: 'b', code: 'B' }, { id: 'c', code: 'C' }];
  assert.deepEqual(selectSavePartScope(parts, ['a'], 'a').map(p => p.id), ['a']);
  assert.deepEqual(selectSavePartScope(parts, ['a'], 'c').map(p => p.id), ['a', 'c']);
  assert.deepEqual(selectSavePartScope(parts, [], 'b').map(p => p.id), ['b']);
  assert.throws(() => selectSavePartScope(parts, ['missing'], 'a'));
});
