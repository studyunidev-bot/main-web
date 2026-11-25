import assert from 'node:assert/strict';
import test from 'node:test';
import { buildLiveAdminExamPlan } from '../../src/components/webb/admin/live-exam-plan.ts';
import { getExamQuestionDetails } from '../../src/components/webb/exam-documents.ts';

test('answer editor keeps question five in selected TGAT1 using the current draft count', () => {
  const parts = [{ id: 'p1', code: 'TGAT1', title: 'TGAT1', position: 1 }, { id: 'p2', code: 'TGAT2', title: 'TGAT2', position: 2 }];
  const settings = { p1: { questionCount: 4, questionStart: 1, choiceCount: 4, durationMinutes: 60 }, p2: { questionCount: 80, questionStart: 61, choiceCount: 5, durationMinutes: 60 } };
  const plan = buildLiveAdminExamPlan(parts, settings, 'p1', { questionCount: 60, questionStart: 1, choiceCount: 4, durationMinutes: 60 });
  assert.equal(plan.questionCount, 60);
  assert.deepEqual(plan.sections.map((part) => part.id), ['tgat1']);
  assert.deepEqual(getExamQuestionDetails(plan, 4), { questionNumber: 5, choiceCount: 4 });
});

test('selected TGAT2 uses its own configured starting number once', () => {
  const parts = [{ id: 'p2', code: 'TGAT2', title: 'TGAT2', position: 2 }];
  const settings = { p2: { questionCount: 80, questionStart: 61, choiceCount: 5, durationMinutes: 60 } };
  const plan = buildLiveAdminExamPlan(parts, settings, 'p2', null);
  assert.deepEqual(getExamQuestionDetails(plan, 0), { questionNumber: 61, choiceCount: 5 });
});
