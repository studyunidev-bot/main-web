import test from 'node:test';
import assert from 'node:assert/strict';
import { isWebbPaymentSimulatorEnabled } from '../../src/server/webb/payment-simulator-policy.ts';
import * as paymentPolicy from '../../src/server/webb/payment-simulator-policy.ts';

const e2eEnvironment = {
  NODE_ENV: 'development',
  WEBB_PAYMENT_SIMULATOR_ENABLED: 'true',
  WEBB_PAYMENT_SIMULATOR_STUDENT_IDS: '*',
  DATABASE_URL: 'postgresql://user:pass@localhost:5432/studyunith_webb_closeout_20261104',
};

test('enables simulator only for an allowlisted Student on local E2E database', () => {
  assert.equal(isWebbPaymentSimulatorEnabled(e2eEnvironment, 'student-1'), true);
});

test('blocks simulator in production without UAT opt-in', () => {
  assert.equal(isWebbPaymentSimulatorEnabled({ ...e2eEnvironment, NODE_ENV: 'production' }, 'student-1'), false);
});

test('permits production-mode UAT only for a local test database and allowed student', () => {
  const uat = { ...e2eEnvironment, NODE_ENV: 'production', WEBB_UAT_MODE: 'true' };
  assert.equal(isWebbPaymentSimulatorEnabled(uat, 'student-1'), true);
  assert.equal(isWebbPaymentSimulatorEnabled({ ...uat, DATABASE_URL: 'postgresql://user:pass@localhost:5432/studyunith' }, 'student-1'), false);
  assert.equal(isWebbPaymentSimulatorEnabled({ ...uat, DATABASE_URL: 'postgresql://user:pass@remote:5432/studyunith_test' }, 'student-1'), false);
  assert.equal(isWebbPaymentSimulatorEnabled({ ...uat, WEBB_PAYMENT_SIMULATOR_STUDENT_IDS: 'student-2' }, 'student-1'), false);
});

test('blocks simulator for remote databases and non-test database names', () => {
  assert.equal(isWebbPaymentSimulatorEnabled({ ...e2eEnvironment, DATABASE_URL: 'postgresql://user:pass@staging.example:5432/studyunith_e2e' }, 'student-1'), false);
  assert.equal(isWebbPaymentSimulatorEnabled({ ...e2eEnvironment, DATABASE_URL: 'postgresql://user:pass@localhost:5432/studyunith' }, 'student-1'), false);
});

test('requires explicit simulator opt-in and a matching Student allowlist', () => {
  assert.equal(isWebbPaymentSimulatorEnabled({ ...e2eEnvironment, WEBB_PAYMENT_SIMULATOR_ENABLED: 'false' }, 'student-1'), false);
  assert.equal(isWebbPaymentSimulatorEnabled({ ...e2eEnvironment, WEBB_PAYMENT_SIMULATOR_STUDENT_IDS: 'student-2' }, 'student-1'), false);
  assert.equal(isWebbPaymentSimulatorEnabled({ ...e2eEnvironment, WEBB_PAYMENT_SIMULATOR_STUDENT_IDS: '' }, 'student-1'), false);
});

test('simulator uses the order creation time and expires exactly at the deadline', () => {
  const created = new Date('2026-11-19T04:00:00Z');
  const deadline = new Date('2026-11-19T05:00:00Z');
  assert.deepEqual(paymentPolicy.webbPaymentDeadline(created), deadline);
  assert.equal(paymentPolicy.webbPaymentOutcome(created, new Date(+deadline - 1), 'success'), 'success');
  assert.equal(paymentPolicy.webbPaymentOutcome(created, deadline, 'success'), 'timeout');
});

test('public Demo requires an explicit single-set scope and only accepts orders created as Demo', () => {
  const production = { NODE_ENV: 'production', DATABASE_URL: 'postgresql://localhost/studyunith' };
  assert.equal(paymentPolicy.readWebbPublicDemoExamSetId(production), null);
  const configured = { ...production, WEBB_PUBLIC_DEMO_EXAM_SET_ID: ' set-a ' };
  const scope = paymentPolicy.readWebbPublicDemoExamSetId(configured);
  assert.equal(scope, 'set-a');
  assert.equal(isWebbPaymentSimulatorEnabled(configured, 'student'), false);

  const order = { paymentMethod: paymentPolicy.WEBB_DEMO_PAYMENT_METHOD, items: [{ examSetId: 'set-a' }], bundle: null };
  assert.equal(paymentPolicy.isWebbPublicDemoOrder(order, scope), true);
  assert.equal(paymentPolicy.isWebbPublicDemoOrder(order, null), false);
  assert.equal(paymentPolicy.isWebbPublicDemoOrder({ ...order, items: [{ examSetId: 'set-b' }] }, scope), false);
  assert.equal(paymentPolicy.isWebbPublicDemoOrder({ ...order, paymentMethod: 'PromptPay QR' }, scope), false);
  assert.equal(paymentPolicy.isWebbPublicDemoOrder({ ...order, items: [...order.items, ...order.items] }, scope), false);
  assert.equal(paymentPolicy.isWebbPublicDemoOrder({ ...order, bundle: {} }, scope), false);
});
