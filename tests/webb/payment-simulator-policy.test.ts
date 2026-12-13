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

test('store-wide Demo is the default in Local and Production and can be turned off', () => {
  const production = { NODE_ENV: 'production', DATABASE_URL: 'postgresql://localhost/studyunith' };
  assert.equal(paymentPolicy.isWebbPublicPaymentDemoEnabled(e2eEnvironment), true);
  assert.equal(paymentPolicy.isWebbPublicPaymentDemoEnabled(production), true);
  assert.equal(paymentPolicy.isWebbPublicPaymentDemoEnabled({ ...production, WEBB_PUBLIC_PAYMENT_DEMO_ENABLED: 'false', WEBB_PUBLIC_DEMO_EXAM_SET_ID: 'set-a' }), false);
  const configured = { ...production, WEBB_PUBLIC_PAYMENT_DEMO_ENABLED: 'true' };
  assert.equal(paymentPolicy.isWebbPublicPaymentDemoEnabled(configured), true);
  assert.equal(isWebbPaymentSimulatorEnabled(configured, 'student'), false);
  assert.equal(paymentPolicy.isWebbSimulatedOrder({ paymentMethod: paymentPolicy.WEBB_DEMO_PAYMENT_METHOD }), true);
  assert.equal(paymentPolicy.isWebbSimulatedOrder({ paymentMethod: 'PromptPay QR' }), false);
});
