import test from 'node:test';
import assert from 'node:assert/strict';
import { assessPartAnswers, partReadinessReason } from '../../src/components/webb/admin/exam-part-draft-readiness.mjs';

test('reports missing answers as compact ranges, including empty rows', () => {
  const valid = {value:'1', score:1};
  const empty = {value:'', score:1};
  assert.equal(assessPartAnswers({questionCount:60, questionStart:1, answers:[...Array(4).fill(valid), ...Array(56).fill(empty)]}), 'ยังขาดเฉลย 56 ข้อ (ข้อ 5–60)');
  assert.equal(assessPartAnswers({questionCount:5, questionStart:20, answers:[valid, empty, valid, empty]}), 'ยังขาดเฉลย 3 ข้อ (ข้อ 21, 23–24)');
  assert.equal(assessPartAnswers({questionCount:2, questionStart:1, answers:[valid, valid]}), null);
});

test('shows readiness for the selected part and retains the whole-set pending state', () => {
  const issues = [
    { partId: 'tgat1', message: 'TGAT1: ยังขาดเฉลย 1 ข้อ' },
    { partId: 'tgat2', message: 'TGAT2: ยังขาดเฉลย 78 ข้อ' },
  ];
  assert.equal(partReadinessReason(issues, 'tgat1'), 'TGAT1: ยังขาดเฉลย 1 ข้อ');
  assert.equal(partReadinessReason(issues, 'tgat2'), 'TGAT2: ยังขาดเฉลย 78 ข้อ');
  assert.equal(partReadinessReason(issues, 'tgat3'), 'เฉลยพาร์ทนี้ครบแล้ว');
  assert.equal(partReadinessReason([], 'tgat1'), '');
});
