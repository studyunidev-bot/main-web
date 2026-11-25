import assert from 'node:assert/strict';
import test from 'node:test';
import { createStudentHistoryHandler } from '../../src/server/webb/student-history-api.ts';

test('history shows latest submitted attempt for each current purchase only', async () => {
  const row = (id, purchaseId, status, revoked, owner = 'student') => ({
    id, purchaseId, attemptRef: id, status: 'submitted', startedAt: '2026-01-01T00:00:00Z',
    submittedAt: '2026-01-01T00:01:00Z', updatedAt: '2026-01-01T00:01:00Z',
    purchase: { studentId: owner, subjectTitle: 'Full TGAT', setName: 'A', order: { status }, revocation: revoked ? {} : null },
    result: { id: `result-${id}`, totalScore: 1, maxScore: 10, createdAt: '2026-01-01T00:01:00Z', isPublished: true },
  });
  const rows = [row('new', 'p1', 'PAID', false), row('old', 'p1', 'PAID', false), row('other-current', 'p2', 'PAID', false), row('cancelled', 'p3', 'CANCELLED', false), row('revoked', 'p4', 'PAID', true), row('other-student', 'p5', 'PAID', false, 'other')];
  const handler = createStudentHistoryHandler({
    getIdentity: async () => ({ student: { id: 'student' } }),
    prisma: { webbAttempt: { findMany: async ({ where }) => rows.filter((entry) =>
      entry.status === where.status && entry.purchase.studentId === where.purchase.studentId &&
      (!where.purchase.order || entry.purchase.order.status === where.purchase.order.status) &&
      (!where.purchase.revocation || entry.purchase.revocation === null)) } },
  });
  const response = await handler(new Request('http://localhost/api/webb/student/history'));
  assert.equal(response.status, 200);
  const { data } = await response.json();
  assert.deepEqual(data.map((entry) => [entry.id, entry.result.id]), [['new', 'result-new'], ['other-current', 'result-other-current']]);
});
