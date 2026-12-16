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

function isolatedDatabaseUrl() {
  const configured = dotenv.parse(fs.readFileSync(path.resolve(process.cwd(), '.env.e2e.local'), 'utf8')).DATABASE_URL;
  const local = dotenv.parse(fs.readFileSync(path.resolve(process.cwd(), '.env.local'), 'utf8')).DATABASE_URL;
  if (!configured) throw new Error('E2E DATABASE_URL is missing');
  const target = new URL(configured);
  if (configured !== local || target.hostname !== 'localhost' || decodeURIComponent(target.pathname.slice(1)) !== expectedWebbE2eDatabaseName()) {
    throw new Error('Refusing to run Paid Exam error E2E against a non-isolated database target');
  }
  return configured;
}

test('Paid attempt resumes after reload, and retry approval clears the previous round', async ({ request, page }) => {
  // This journey crosses checkout, the exam room, student requests and Admin approval on a cold dev server.
  test.setTimeout(90_000);
  const db = new Client({ connectionString: isolatedDatabaseUrl() });
  await db.connect();
  try {
    const target = await db.query('select current_database() as database, inet_server_port() as port');
    expect(target.rows[0]).toEqual({ database: expectedWebbE2eDatabaseName(), port: 5432 });
    await registerFreshStudent(request, baseURL);

    const catalogResponse = await request.get(`${baseURL}/api/webb/catalog`);
    expect(catalogResponse.ok()).toBeTruthy();
    const product = (await catalogResponse.json()).data.find((row: any) => row.readiness?.purchasable);
    expect(product).toBeTruthy();
    const orderResponse = await request.post(`${baseURL}/api/webb/orders`, {
      headers: { origin: baseURL, 'idempotency-key': `paid-error-${Date.now()}` },
      data: { items: [{ offerId: product.offer.id, examSetId: product.examSet.id, quote: product.offer.quote }] },
    });
    expect(orderResponse.status()).toBe(201);
    const order = (await orderResponse.json()).data;
    expect((await request.post(`${baseURL}/api/webb/orders/${order.id}/pay`, {
      headers: { origin: baseURL }, data: { outcome: 'success' },
    })).status()).toBe(200);
    const entitlementsResponse = await request.get(`${baseURL}/api/webb/exam/entitlements`);
    expect(entitlementsResponse.ok()).toBeTruthy();
    const purchase = (await entitlementsResponse.json()).data.find((item: any) => item.examStatus === 'available');
    expect(purchase).toBeTruthy();
    await page.context().addCookies((await request.storageState()).cookies);
    await page.goto(`${baseURL}/webb/student?view=overview`, { waitUntil: 'domcontentloaded' });
    await expect(page.getByText('เริ่มสอบ')).toBeVisible();

    const startResponse = await request.post(`${baseURL}/api/webb/exam/attempts`, {
      headers: { origin: baseURL }, data: { purchaseId: purchase.id },
    });
    expect(startResponse.status()).toBe(201);
    const attempt = (await startResponse.json()).data.attempt;
    await db.query(`
      update webb_attempts
      set "durationSeconds" = 120, "startedAt" = now() - interval '30 seconds',
        "deadlineAt" = now() + interval '90 seconds'
      where id = $1
    `, [attempt.id]);
    const timedAttempt = await request.get(`${baseURL}/api/webb/exam/attempts/${attempt.id}`);
    expect(timedAttempt.ok()).toBeTruthy();
    const deadlineAt = (await timedAttempt.json()).data.attempt.deadlineAt;
    const attemptRow = await db.query('select "status" from "webb_attempts" where "id" = $1', [attempt.id]);
    expect(attemptRow.rowCount).toBe(1);
    expect(attemptRow.rows[0].status).toBe('in_progress');

    await page.context().addCookies((await request.storageState()).cookies);
    await page.goto(`${baseURL}/webb/student?view=overview`, { waitUntil: 'domcontentloaded' });
    await page.getByRole('link', { name: 'ทำข้อสอบต่อ' }).click();
    await page.getByRole('button', { name: 'ทำข้อสอบต่อ', exact: true }).click();
    await page.getByRole('button', { name: 'รับทราบ ทำข้อสอบต่อ' }).click();
    await expect(page).toHaveURL(new RegExp(`attempt=${attempt.id}`));
    const firstChoice = page.getByRole('button', { name: /ข้อ \d+ ตัวเลือก 1$/ }).first();
    await expect(firstChoice).toBeVisible();
    const remainingSeconds = async () => (await page.getByLabel('เวลาที่เหลือ').innerText())
      .trim().split(':').map(Number).reduce((total, part) => total * 60 + part, 0);
    const initialRemaining = await remainingSeconds();
    expect(initialRemaining).toBeGreaterThan(0);
    expect(initialRemaining).toBeLessThanOrEqual(90);
    await page.context().setOffline(true);
    await firstChoice.click();
    await expect(page.getByText('คำตอบอาจยังไม่ได้บันทึก')).toBeVisible();
    const saved = page.waitForResponse((response) => response.url().endsWith(`/attempts/${attempt.id}`) && response.request().method() === 'PATCH');
    await page.context().setOffline(false);
    expect((await saved).status()).toBe(200);
    await page.reload({ waitUntil: 'domcontentloaded' });
    await expect(firstChoice).toHaveAttribute('aria-pressed', 'true');
    const resumed = (await (await request.get(`${baseURL}/api/webb/exam/attempts/${attempt.id}`)).json()).data;
    expect(resumed.attempt.deadlineAt).toBe(deadlineAt);
    expect(Object.keys(resumed.answers)).toHaveLength(1);
    const examUrl = page.url();
    const beforeLeaving = await remainingSeconds();
    const submitRequests: string[] = [];
    page.on('request', (entry) => { if (entry.url().endsWith('/submit')) submitRequests.push(entry.url()); });
    await page.goBack({ waitUntil: 'domcontentloaded' });
    await expect(page).toHaveURL(/\/webb\/rules/);
    await page.goto(examUrl, { waitUntil: 'domcontentloaded' });
    await expect(firstChoice).toHaveAttribute('aria-pressed', 'true');
    expect(await remainingSeconds()).toBeLessThanOrEqual(beforeLeaving);
    expect(submitRequests).toEqual([]);
    const afterSubmitFailure = await db.query('select "status" from "webb_attempts" where "id" = $1', [attempt.id]);
    expect(afterSubmitFailure.rows[0].status).toBe('in_progress');
    expect((await db.query('select count(*)::int as count from "webb_exam_results" where "attemptId" = $1', [attempt.id])).rows[0].count).toBe(0);

    const expiryResponse = await request.post(`${baseURL}/api/webb/exam/attempts/${attempt.id}/submit`, {
      headers: { origin: baseURL }, data: { answers: resumed.answers, finishReason: 'EXIT' },
    });
    expect(expiryResponse.status()).toBe(409);
    expect(await expiryResponse.json()).toMatchObject({ code: 'EXAM_CAN_RESUME' });
    expect((await (await request.get(`${baseURL}/api/webb/exam/attempts/${attempt.id}`)).json()).data.attempt.status).toBe('in_progress');
    const historical = await request.post(`${baseURL}/api/webb/exam/attempts/${attempt.id}/submit`, {
      headers: { origin: baseURL }, data: { answers: resumed.answers },
    });
    expect(historical.status()).toBe(200);
    // Emulate a previously completed EXIT so legacy retry approval remains covered.
    await db.query('update webb_attempts set "completionReason" = $2 where id = $1', [attempt.id, 'EXIT']);
    const expired = await db.query('select "status", "expiredAt", "completionReason" from "webb_attempts" where "id" = $1', [attempt.id]);
    expect(expired.rows[0].status).toBe('submitted');
    expect(expired.rows[0].expiredAt).toBeNull();
    expect(expired.rows[0].completionReason).toBe('EXIT');
    const purchaseAfterExpiry = await db.query('select "examStatus" from "webb_purchases" where "id" = $1', [purchase.id]);
    expect(purchaseAfterExpiry.rows[0].examStatus).toBe('submitted');
    expect((await db.query('select count(*)::int as count from "webb_exam_results" where "attemptId" = $1', [attempt.id])).rows[0].count).toBe(1);

    await page.context().addCookies((await request.storageState()).cookies);
    await page.goto(`${baseURL}/webb/my-purchases`, { waitUntil: 'domcontentloaded' });
    await expect(page.getByRole('heading', { name: 'รายการซื้อและสิทธิ์สอบ' })).toBeVisible();
    await page.locator('summary').filter({ hasText: 'ยื่นคำร้องขอสอบใหม่' }).click();
    await page.getByLabel('เหตุผลที่ขอสอบใหม่').fill('ตรวจสอบการออกจากสอบใน E2E');
    await page.route('**/api/webb/student/requests', async (route) => {
      if (route.request().method() === 'POST') {
        await route.fulfill({ status: 503, contentType: 'application/json', body: JSON.stringify({ ok: false, error: 'test unavailable' }) });
      } else await route.continue();
    });
    await page.getByRole('button', { name: 'ยื่นคำร้องขอสอบใหม่' }).click();
    await expect(page.locator('p[role="alert"]')).toContainText('test unavailable');
    expect((await db.query('select count(*)::int as count from "webb_student_requests" where "purchaseId" = $1 and "attemptId" = $2', [purchase.id, attempt.id])).rows[0].count).toBe(0);
    await page.unroute('**/api/webb/student/requests');
    await page.getByRole('button', { name: 'ยื่นคำร้องขอสอบใหม่' }).click();
    await expect(page.getByText('รอพิจารณา')).toBeVisible();

    const studentRequests = await request.get(`${baseURL}/api/webb/student/requests`);
    expect(studentRequests.status()).toBe(200);
    const requestBody = (await studentRequests.json()).data.find((item: any) => item.purchaseId === purchase.id && item.attemptId === attempt.id);
    expect(requestBody).toMatchObject({ type: 'RETRY', status: 'PENDING', purchaseId: purchase.id, attemptId: attempt.id });
    await page.reload({ waitUntil: 'domcontentloaded' });
    await expect(page.getByText('รอพิจารณา')).toBeVisible();
    const requestHistory = await request.get(`${baseURL}/api/webb/student/requests`);
    expect(requestHistory.status()).toBe(200);
    expect((await requestHistory.json()).data.some((item: any) => item.requestRef === requestBody.requestRef)).toBe(true);
    expect((await db.query('select "status", "purchaseId", "attemptId" from "webb_student_requests" where "requestRef" = $1', [requestBody.requestRef])).rows[0])
      .toMatchObject({ status: 'PENDING', purchaseId: purchase.id, attemptId: attempt.id });

    const otherStudent = await playwrightRequest.newContext();
    try {
      await registerFreshStudent(otherStudent, baseURL);
      const isolatedHistory = await otherStudent.get(`${baseURL}/api/webb/student/requests`);
      expect(isolatedHistory.status()).toBe(200);
      expect((await isolatedHistory.json()).data).toEqual([]);
      const forbiddenPurchaseRequest = await otherStudent.post(`${baseURL}/api/webb/student/requests`, {
        headers: { origin: baseURL, 'idempotency-key': `foreign-retry-${attempt.id}` },
        data: { type: 'RETRY', purchaseId: purchase.id, attemptId: attempt.id, reason: 'พยายามขอสอบแทนเจ้าของข้อมูล' },
      });
      expect(forbiddenPurchaseRequest.status()).toBe(409);
    } finally {
      await otherStudent.dispose();
    }

    const adminContext = await playwrightRequest.newContext({ baseURL });
    try {
      const csrf = await adminContext.get('/api/auth/csrf');
      const { csrfToken } = await csrf.json();
      const adminLogin = await adminContext.post('/api/auth/callback/credentials', {
        form: {
          csrfToken,
          email: process.env.WEBB_E2E_ADMIN_USERNAME || 'webb-closeout-owner@example.invalid',
          password: process.env.WEBB_E2E_ADMIN_PASSWORD || '0joI1L8tlre_z9cP6X7DdFgcZpEzb7O7',
          json: 'true',
        },
      });
      expect([200, 302]).toContain(adminLogin.status());
      await page.context().addCookies((await adminContext.storageState()).cookies);
      const firstPageResponse = page.waitForResponse((response) => response.url().includes('/api/webb/admin/requests?page=1&limit=10') && response.status() === 200);
      await page.goto(`${baseURL}/webb/admin/approvals`, { waitUntil: 'domcontentloaded' });
      const firstPage = await (await firstPageResponse).json();
      expect(firstPage.pagination.total).toBeGreaterThan(0);

      const purchaseBeforeDecision = await db.query('select "attemptsLimit", "attemptsUsed", "examStatus" from "webb_purchases" where "id" = $1', [purchase.id]);
      const requestRow = page.locator('tr').filter({ hasText: requestBody.requestRef });
      await expect(requestRow).toBeVisible();
      const decisionResponse = page.waitForResponse((response) => response.url().includes('/api/webb/admin/requests') && response.request().method() === 'PATCH');
      await requestRow.getByRole('button', { name: 'อนุมัติ' }).click();
      const decision = await (await decisionResponse).json();
      expect(decision).toMatchObject({ ok: true, replayed: false, effectApplied: true, data: { status: 'APPROVED' } });

      const requestAfterDecision = await db.query('select "status", "decidedAt", "purchaseId", "attemptId" from "webb_student_requests" where "requestRef" = $1', [requestBody.requestRef]);
      expect(requestAfterDecision.rows[0]).toMatchObject({ status: 'APPROVED', purchaseId: purchase.id, attemptId: attempt.id });
      expect(requestAfterDecision.rows[0].decidedAt).toBeTruthy();
      const purchaseAfterDecision = await db.query('select "attemptsLimit", "attemptsUsed", "examStatus" from "webb_purchases" where "id" = $1', [purchase.id]);
      expect(purchaseAfterDecision.rows[0]).toMatchObject({
        attemptsLimit: purchaseBeforeDecision.rows[0].attemptsLimit + 1,
        attemptsUsed: purchaseBeforeDecision.rows[0].attemptsUsed,
        examStatus: 'available',
      });
      expect((await db.query('select status, "answersJson", "deadlineAt" from webb_attempts where id = $1', [attempt.id])).rows[0])
        .toMatchObject({ status: 'cancelled', answersJson: {}, deadlineAt: null });
      const previousResult = (await db.query('select id, "isPublished" from webb_exam_results where "attemptId" = $1', [attempt.id])).rows[0];
      expect(previousResult.isPublished).toBe(false);
      expect((await (await request.get(`${baseURL}/api/webb/student/history`)).json()).data).toEqual([]);
      expect((await (await request.get(`${baseURL}/api/webb/student/results`)).json()).data).toEqual([]);
      expect((await request.get(`${baseURL}/api/webb/exam/attempts/${attempt.id}`)).status()).toBe(404);

      const retryStart = await request.post(`${baseURL}/api/webb/exam/attempts`, {
        headers: { origin: baseURL }, data: { purchaseId: purchase.id },
      });
      const retryPayload = await retryStart.json();
      expect(retryStart.status(), JSON.stringify(retryPayload)).toBe(201);
      const retryAttemptId = retryPayload.data.attempt.id;
      expect(retryAttemptId).not.toBe(attempt.id);
      const replayedApproval = await adminContext.patch('/api/webb/admin/requests', {
        headers: { origin: baseURL }, data: { requestRef: requestBody.requestRef, action: 'APPROVE', note: 'ทดสอบส่งคำอนุมัติซ้ำ' },
      });
      expect(await replayedApproval.json()).toMatchObject({ ok: true, replayed: true, effectApplied: false });
      const retriedPurchase = await db.query('select "attemptsLimit", "attemptsUsed", "examStatus" from "webb_purchases" where "id" = $1', [purchase.id]);
      expect(retriedPurchase.rows[0]).toMatchObject({ attemptsLimit: 2, attemptsUsed: 2, examStatus: 'started' });
      const retryRead = await request.get(`${baseURL}/api/webb/exam/attempts/${retryAttemptId}`);
      expect(retryRead.status()).toBe(200);
      expect((await retryRead.json()).data.answers).toEqual({});

      await db.query('update "webb_attempts" set "startedAt" = now() - make_interval(secs => "durationSeconds" + 1), "deadlineAt" = now() - interval \'1 second\' where "id" = $1', [retryAttemptId]);
      const expiredRead = await request.get(`${baseURL}/api/webb/exam/attempts/${retryAttemptId}`);
      expect(expiredRead.status()).toBe(200);
      expect((await expiredRead.json()).data).toMatchObject({ attempt: { status: 'submitted' }, exam: null, answers: {} });
      const retrySubmit = await request.post(`${baseURL}/api/webb/exam/attempts/${retryAttemptId}/submit`, {
        headers: { origin: baseURL }, data: { answers: {} },
      });
      expect(retrySubmit.status()).toBe(200);
      expect((await db.query('select "completionReason" from webb_attempts where id = $1', [retryAttemptId])).rows[0].completionReason).toBe('TIMEOUT');
      const forbiddenTimeoutRetry = await request.post(`${baseURL}/api/webb/student/requests`, {
        headers: { origin: baseURL, 'idempotency-key': `timeout-retry-${retryAttemptId}` },
        data: { type: 'RETRY', purchaseId: purchase.id, attemptId: retryAttemptId, reason: 'ขอสอบอีกหลังหมดเวลา' },
      });
      expect(forbiddenTimeoutRetry.status()).toBe(409);
      const retryResultId = (await retrySubmit.json()).data.id as string;
      await db.query('update "webb_exam_results" set "createdAt" = now() - interval \'1 minute\' where "attemptId" = $1', [attempt.id]);
      await db.query('update "webb_attempts" set "startedAt" = now() - interval \'1 day\' where "id" = $1', [attempt.id]);

      const visibleHistory = await request.get(`${baseURL}/api/webb/student/history`);
      expect(visibleHistory.status()).toBe(200);
      const historyRows = (await visibleHistory.json()).data;
      expect(historyRows).toHaveLength(1);
      expect(historyRows.map((row: any) => row.id)).toEqual([retryAttemptId]);
      expect(historyRows.map((row: any) => row.id)).not.toContain(attempt.id);
      const visibleResults = await request.get(`${baseURL}/api/webb/student/results`);
      expect(visibleResults.status()).toBe(200);
      const resultRows = (await visibleResults.json()).data;
      expect(resultRows.map((row: any) => row.id)).toContain(retryResultId);
      expect(resultRows.map((row: any) => row.id)).not.toContain((await db.query('select "id" from "webb_exam_results" where "attemptId" = $1', [attempt.id])).rows[0].id);
    } finally {
      await adminContext.dispose();
    }
  } finally {
    await db.end();
  }
});
