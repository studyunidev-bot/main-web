import { expectedWebbE2eDatabaseName } from "./support/database-target";
import { test, expect, request as playwrightRequest } from '@playwright/test';
import * as dotenv from 'dotenv';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { Client } from 'pg';
import { registerFreshStudent } from './support/register-fresh-student';

dotenv.config({ path: path.resolve(process.cwd(), '.env.e2e.local') });
dotenv.config({ path: path.resolve(process.cwd(), '.env.local') });
const baseURL = process.env.WEBB_E2E_BASE_URL || 'http://localhost:3003';

test('a historical exit permits a retry, explicit submission blocks it, and revoke preserves the paid order', async ({ request }) => {
  const configured = dotenv.parse(fs.readFileSync(path.resolve(process.cwd(), '.env.e2e.local'), 'utf8')).DATABASE_URL;
  const local = dotenv.parse(fs.readFileSync(path.resolve(process.cwd(), '.env.local'), 'utf8')).DATABASE_URL;
  if (!configured || configured !== local || new URL(configured).hostname !== 'localhost' ||
    decodeURIComponent(new URL(configured).pathname.slice(1)) !== expectedWebbE2eDatabaseName()) {
    throw new Error('Refusing to run exam completion E2E against a non-isolated database');
  }
  const db = new Client({ connectionString: configured });
  await db.connect();
  try {
    await registerFreshStudent(request, baseURL);
    const catalog = await (await request.get(`${baseURL}/api/webb/catalog`)).json();
    const product = catalog.data.find((row: any) => row.readiness?.purchasable);
    expect(product).toBeTruthy();
    const orderResponse = await request.post(`${baseURL}/api/webb/orders`, {
      headers: { origin: baseURL, 'idempotency-key': `completion-${Date.now()}` },
      data: { items: [{ offerId: product.offer.id, examSetId: product.examSet.id, quote: product.offer.quote }] },
    });
    expect(orderResponse.status()).toBe(201);
    const order = (await orderResponse.json()).data;
    expect((await request.post(`${baseURL}/api/webb/orders/${order.id}/pay`, {
      headers: { origin: baseURL }, data: { outcome: 'success' },
    })).status()).toBe(200);
    const entitlements = await (await request.get(`${baseURL}/api/webb/exam/entitlements`)).json();
    const purchase = entitlements.data.find((row: any) => row.orderId === order.id);
    expect(purchase).toBeTruthy();
    const firstStart = await request.post(`${baseURL}/api/webb/exam/attempts`, {
      headers: { origin: baseURL }, data: { purchaseId: purchase.id },
    });
    const firstStartBody = await firstStart.json();
    expect(firstStart.status(), JSON.stringify(firstStartBody)).toBe(201);
    const firstAttempt = firstStartBody.data.attempt;
    expect((await request.post(`${baseURL}/api/webb/exam/attempts/${firstAttempt.id}/heartbeat`, { headers: { origin: baseURL } })).status()).toBe(200);
    const save = await request.patch(`${baseURL}/api/webb/exam/attempts/${firstAttempt.id}`, {
      headers: { origin: baseURL }, data: { expectedUpdatedAt: firstAttempt.updatedAt, answers: {} },
    });
    expect(save.status()).toBe(200);
    const exitResponse = await request.post(`${baseURL}/api/webb/exam/attempts/${firstAttempt.id}/submit`, {
      headers: { origin: baseURL }, data: { answers: {} },
    });
    expect(exitResponse.status()).toBe(200);
    await db.query('update webb_attempts set "completionReason" = $2 where id = $1', [firstAttempt.id, 'EXIT']);
    expect((await db.query('select "completionReason" from webb_attempts where id = $1', [firstAttempt.id])).rows[0].completionReason).toBe('EXIT');
    const retryResponse = await request.post(`${baseURL}/api/webb/student/requests`, {
      headers: { origin: baseURL, 'idempotency-key': `retry-${firstAttempt.id}` },
      data: { type: 'RETRY', purchaseId: purchase.id, attemptId: firstAttempt.id, reason: 'ออกจากหน้าสอบก่อนกดส่ง' },
    });
    expect(retryResponse.status()).toBe(201);
    const requestRef = (await retryResponse.json()).data.requestRef;

    const admin = await playwrightRequest.newContext({ baseURL });
    try {
      const csrfToken = (await (await admin.get('/api/auth/csrf')).json()).csrfToken;
      const login = await admin.post('/api/auth/callback/credentials', { form: {
        csrfToken, email: process.env.WEBB_E2E_ADMIN_USERNAME || 'webb-closeout-owner@example.invalid',
        password: process.env.WEBB_E2E_ADMIN_PASSWORD || '0joI1L8tlre_z9cP6X7DdFgcZpEzb7O7', json: 'true',
      } });
      expect([200, 302]).toContain(login.status());
      const approval = await admin.patch('/api/webb/admin/requests', {
        headers: { origin: baseURL }, data: { requestRef, action: 'APPROVE', note: 'ตรวจสอบรอบที่ออกจากสอบแล้ว' },
      });
      expect(approval.status()).toBe(200);

      const secondStart = await request.post(`${baseURL}/api/webb/exam/attempts`, {
        headers: { origin: baseURL }, data: { purchaseId: purchase.id },
      });
      expect(secondStart.status()).toBe(201);
      const secondAttempt = (await secondStart.json()).data.attempt;
      const submit = await request.post(`${baseURL}/api/webb/exam/attempts/${secondAttempt.id}/submit`, {
        headers: { origin: baseURL }, data: { answers: {} },
      });
      expect(submit.status()).toBe(200);
      expect((await db.query('select "completionReason" from webb_attempts where id = $1', [secondAttempt.id])).rows[0].completionReason).toBe('SUBMIT');
      const forbiddenRetry = await request.post(`${baseURL}/api/webb/student/requests`, {
        headers: { origin: baseURL, 'idempotency-key': `retry-${secondAttempt.id}` },
        data: { type: 'RETRY', purchaseId: purchase.id, attemptId: secondAttempt.id, reason: 'ต้องการสอบอีกครั้ง' },
      });
      expect(forbiddenRetry.status()).toBe(409);
      const revoke = await admin.post('/api/webb/admin/entitlements/revoke', {
        headers: { origin: baseURL }, data: { purchaseId: purchase.id, note: 'ถอนสิทธิ์เพื่อให้ซื้อใหม่หลังส่งข้อสอบ' },
      });
      expect(revoke.status()).toBe(200);
      expect((await db.query('select status from webb_orders where id = $1', [order.id])).rows[0].status).toBe('PAID');
      expect((await db.query('select count(*)::int as total from webb_purchase_revocations where "purchaseId" = $1', [purchase.id])).rows[0].total).toBe(1);
      const newOrder = await request.post(`${baseURL}/api/webb/orders`, {
        headers: { origin: baseURL, 'idempotency-key': `repurchase-${Date.now()}` },
        data: { items: [{ offerId: product.offer.id, examSetId: product.examSet.id, quote: product.offer.quote }] },
      });
      expect(newOrder.status()).toBe(201);
    } finally {
      await admin.dispose();
    }
  } finally {
    await db.end();
  }
});

test('stale heartbeat stays resumable until the deadline and then times out once', async ({ request }) => {
  test.skip(!process.env.WEBB_EXAM_SWEEP_TOKEN, 'sweep token is not configured');
  const configured = dotenv.parse(fs.readFileSync(path.resolve(process.cwd(), '.env.e2e.local'), 'utf8')).DATABASE_URL;
  const local = dotenv.parse(fs.readFileSync(path.resolve(process.cwd(), '.env.local'), 'utf8')).DATABASE_URL;
  if (!configured || configured !== local || new URL(configured).hostname !== 'localhost' ||
    decodeURIComponent(new URL(configured).pathname.slice(1)) !== expectedWebbE2eDatabaseName()) {
    throw new Error('Refusing to run sweep E2E against a non-isolated database');
  }
  const db = new Client({ connectionString: configured });
  await db.connect();
  try {
    await registerFreshStudent(request, baseURL);
    const catalog = await (await request.get(`${baseURL}/api/webb/catalog`)).json();
    const product = catalog.data.find((row: any) => row.readiness?.purchasable);
    expect(product).toBeTruthy();
    const orderResponse = await request.post(`${baseURL}/api/webb/orders`, {
      headers: { origin: baseURL, 'idempotency-key': `disconnect-${Date.now()}` },
      data: { items: [{ offerId: product.offer.id, examSetId: product.examSet.id, quote: product.offer.quote }] },
    });
    expect(orderResponse.status()).toBe(201);
    const order = (await orderResponse.json()).data;
    expect((await request.post(`${baseURL}/api/webb/orders/${order.id}/pay`, {
      headers: { origin: baseURL }, data: { outcome: 'success' },
    })).status()).toBe(200);
    const entitlements = await (await request.get(`${baseURL}/api/webb/exam/entitlements`)).json();
    const purchase = entitlements.data.find((row: any) => row.orderId === order.id);
    const start = await request.post(`${baseURL}/api/webb/exam/attempts`, {
      headers: { origin: baseURL }, data: { purchaseId: purchase.id },
    });
    expect(start.status()).toBe(201);
    const attempt = (await start.json()).data.attempt;
    await db.query('update webb_attempts set "lastSeenAt" = now() - interval \'3 minutes\' where id = $1', [attempt.id]);
    expect((await request.post(`${baseURL}/api/webb/internal/exam-sweep`)).status()).toBe(401);
    const sweep = await request.post(`${baseURL}/api/webb/internal/exam-sweep`, {
      headers: { authorization: `Bearer ${process.env.WEBB_EXAM_SWEEP_TOKEN}` },
    });
    expect(sweep.status(), await sweep.text()).toBe(200);
    expect((await db.query('select status,"completionReason" from webb_attempts where id = $1', [attempt.id])).rows[0])
      .toMatchObject({ status: 'in_progress', completionReason: null });
    const resumed = await request.get(`${baseURL}/api/webb/exam/attempts/${purchase.id}`);
    expect(resumed.status()).toBe(200);
    expect((await resumed.json()).data.attempt).toMatchObject({ id: attempt.id, deadlineAt: attempt.deadlineAt });
    await db.query('update webb_attempts set "startedAt" = now() - make_interval(secs => "durationSeconds" + 1), "deadlineAt" = now() - interval \'1 second\' where id = $1', [attempt.id]);
    const timeoutSweep = await request.post(`${baseURL}/api/webb/internal/exam-sweep`, {
      headers: { authorization: `Bearer ${process.env.WEBB_EXAM_SWEEP_TOKEN}` },
    });
    expect(timeoutSweep.status(), await timeoutSweep.text()).toBe(200);
    expect((await db.query('select status,"completionReason" from webb_attempts where id = $1', [attempt.id])).rows[0])
      .toMatchObject({ status: 'submitted', completionReason: 'TIMEOUT' });
    expect((await db.query('select count(*)::int total from webb_exam_results where "attemptId" = $1', [attempt.id])).rows[0].total).toBe(1);
    const replay = await request.post(`${baseURL}/api/webb/internal/exam-sweep`, {
      headers: { authorization: `Bearer ${process.env.WEBB_EXAM_SWEEP_TOKEN}` },
    });
    expect(replay.status()).toBe(200);
    expect((await db.query('select count(*)::int total from webb_exam_results where "attemptId" = $1', [attempt.id])).rows[0].total).toBe(1);
    const retry = await request.post(`${baseURL}/api/webb/student/requests`, {
      headers: { origin: baseURL, 'idempotency-key': `retry-${attempt.id}` },
      data: { type: 'RETRY', purchaseId: purchase.id, attemptId: attempt.id, reason: 'ขาดการติดต่อระหว่างสอบ' },
    });
    expect(retry.status()).toBe(409);
  } finally {
    await db.end();
  }
});
