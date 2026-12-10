import { expectedWebbE2eDatabaseName } from "./support/database-target";
import { test, expect } from '@playwright/test';
import * as dotenv from 'dotenv';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { Client } from 'pg';
import { registerFreshStudent } from './support/register-fresh-student';

dotenv.config({ path: path.resolve(process.cwd(), '.env.e2e.local') });
dotenv.config({ path: path.resolve(process.cwd(), '.env.local') });

const baseURL = process.env.WEBB_E2E_BASE_URL || 'http://localhost:3003';
const expectedDatabase = expectedWebbE2eDatabaseName();

function isolatedDatabaseUrl() {
  const e2eUrl = dotenv.parse(fs.readFileSync(path.resolve(process.cwd(), '.env.e2e.local'), 'utf8')).DATABASE_URL;
  const localUrl = dotenv.parse(fs.readFileSync(path.resolve(process.cwd(), '.env.local'), 'utf8')).DATABASE_URL;
  if (!e2eUrl || e2eUrl !== localUrl) throw new Error('Refusing results E2E: E2E and local DATABASE_URL differ');
  const target = new URL(e2eUrl);
  if (!['localhost', '127.0.0.1', '::1'].includes(target.hostname) || decodeURIComponent(target.pathname.slice(1)) !== expectedDatabase) {
    throw new Error('Refusing results E2E against a non-isolated database target');
  }
  return e2eUrl;
}

test('Cancelling a paid order hides its submitted result from the Student and preserves the Admin record', async ({ request, playwright, page }) => {
  const origin = new URL(baseURL).origin;
  expect(new URL(origin).hostname).toMatch(/^(localhost|127\.0\.0\.1)$/);
  const headers = { origin };
  const db = new Client({ connectionString: isolatedDatabaseUrl() });
  await db.connect();
  const admin = await playwright.request.newContext({ baseURL });
  let email: string | undefined;
  let orderId: string | undefined;
  let orderRef: string | undefined;
  try {
    ({ email } = await registerFreshStudent(request, origin));
    const catalog = await request.get('/api/webb/catalog');
    expect(catalog.ok()).toBeTruthy();
    const offer = (await catalog.json()).data.find((item: any) => item.readiness?.purchasable && item.examVersion?.id && item.product.code === 'tgat-a-package');
    expect(offer).toBeTruthy();
    const created = await request.post('/api/webb/orders', {
      headers: { ...headers, 'idempotency-key': `cancel-result-${email}` },
      data: { items: [{ offerId: offer.offer.id, examSetId: offer.examSet.id, quote: offer.offer.quote }] },
    });
    expect(created.status(), await created.text()).toBe(201);
    const { data: order } = await created.json();
    ({ id: orderId, orderRef } = order);
    const paid = await request.post(`/api/webb/orders/${orderId}/pay`, { headers, data: { outcome: 'success' } });
    expect(paid.ok(), await paid.text()).toBeTruthy();
    const purchase = (await paid.json()).purchases[0];
    const started = await request.post('/api/webb/exam/attempts', { headers, data: { purchaseId: purchase.id } });
    expect(started.status(), await started.text()).toBe(201);
    const { data: runtime } = await started.json();
    const firstQuestion = runtime.exam.questions[0];
    const firstChoice = firstQuestion.content.choices[0].id;
    const submitted = await request.post(`/api/webb/exam/attempts/${runtime.attempt.id}/submit`, {
      headers, data: { answers: { [firstQuestion.id]: firstQuestion.content.responseType === 'multiple' ? [firstChoice] : firstChoice } },
    });
    expect(submitted.ok(), await submitted.text()).toBeTruthy();
    const { data: result } = await submitted.json();
    const resultPath = `/api/webb/student/results?result=${encodeURIComponent(result.id)}`;
    const before = await request.get(resultPath);
    expect(before.ok()).toBeTruthy();
    expect((await before.json()).data).toMatchObject([{ id: result.id }]);
    const readStoredResult = async () => (await db.query(`select r."isPublished", r."totalScore", r."partsJson", a."answersJson", a.status
      from webb_exam_results r join webb_attempts a on a.id = r."attemptId" where r.id = $1`, [result.id])).rows;
    const stored = await readStoredResult();
    expect(stored).toMatchObject([{ isPublished: true, status: 'submitted' }]);

    const { csrfToken } = await (await admin.get('/api/auth/csrf')).json();
    await admin.post('/api/auth/callback/credentials', { form: {
      csrfToken, email: process.env.WEBB_E2E_ADMIN_USERNAME || process.env.WEBB_E2E_ADMIN_EMAIL || '',
      password: process.env.WEBB_E2E_ADMIN_PASSWORD || '', callbackUrl: origin, json: 'true',
    } });
    const beforeCancellation = (await (await admin.get('/api/webb/admin/finance')).json()).data;
    const cancelled = await admin.patch('/api/webb/admin/orders', { headers, data: { orderId, status: 'ยกเลิก' } });
    expect(cancelled.ok(), await cancelled.text()).toBeTruthy();
    expect((await cancelled.json()).data.status).toBe('ยกเลิก');
    const afterCancellation = (await (await admin.get('/api/webb/admin/finance')).json()).data;
    expect(afterCancellation.lifecycle.cancelledAfterPayment.count).toBe(beforeCancellation.lifecycle.cancelledAfterPayment.count + 1);
    expect(afterCancellation.lifecycle.cancelledAfterPayment.amount).toBeCloseTo(beforeCancellation.lifecycle.cancelledAfterPayment.amount + order.chargedAmount);
    expect(afterCancellation.states.PAID.chargedAmount).toBeCloseTo(beforeCancellation.states.PAID.chargedAmount - order.chargedAmount);

    for (const path of ['/api/webb/exam/entitlements', '/api/webb/student/history', '/api/webb/student/results', resultPath]) {
      const after = await request.get(path);
      expect(after.status(), path).toBe(200);
      expect((await after.json()).data, path).toHaveLength(0);
    }
    await page.context().addCookies((await request.storageState()).cookies);
    await page.goto('/webb/student?view=exam');
    await expect(page.getByText(/ยังไม่มีชุดข้อสอบที่สมัคร เมื่อเลือกซื้อแล้ว/)).toBeVisible();
    await page.goto('/webb/student?view=overview');
    await expect(page.locator('.wb-history-card')).toContainText('ยังไม่มีประวัติการสอบที่เสร็จสมบูรณ์');
    await page.goto('/webb/student?view=results');
    await expect(page.getByRole('heading', { name: 'ยังไม่มีผลสอบ' })).toBeVisible();
    await page.goto(`/webb/student?view=detail&result=${encodeURIComponent(result.id)}`);
    await expect(page.getByRole('heading', { name: 'ยังไม่มีผลสอบ' })).toBeVisible();
    await page.goto(`/webb/results/${encodeURIComponent(result.parts[0].partId)}?result=${encodeURIComponent(result.id)}`);
    await expect(page.getByText('ยังไม่มีผลสอบที่เผยแพร่สำหรับพาร์ทนี้', { exact: true })).toBeVisible();
    const adminResults = await admin.get(`/api/webb/admin/results?q=${encodeURIComponent(result.id)}`);
    expect(adminResults.ok(), await adminResults.text()).toBeTruthy();
    expect(await adminResults.json()).toMatchObject({ data: [], report: { count: 0 } });
    const history = await admin.get(`/api/webb/admin/results?scope=history&q=${encodeURIComponent(result.id)}`);
    expect(history.ok(), await history.text()).toBeTruthy();
    expect((await history.json()).data).toMatchObject([{ id: result.id, historyReason: 'CANCELLED', rankPosition: null }]);
    const ranking = await admin.get(`/api/webb/admin/results/ranking?examVersionId=${purchase.examVersionId}`);
    expect(ranking.ok(), await ranking.text()).toBeTruthy();
    expect((await ranking.json()).data).not.toEqual(expect.arrayContaining([expect.objectContaining({ resultId: result.id })]));
    await page.context().addCookies((await admin.storageState()).cookies);
    await page.goto('/webb/admin/results');
    await page.getByRole('textbox', { name: 'ค้นหาผู้เข้าสอบหรือรหัสผลสอบ' }).fill(result.id);
    await expect(page.getByText('ไม่พบผู้เข้าสอบตามตัวกรอง')).toBeVisible();
    await page.getByRole('combobox', { name: 'ขอบเขตผลสอบ' }).click();
    await page.getByRole('option', { name: 'ประวัติผลสอบ' }).click();
    const historicalRow = page.getByRole('row').filter({ hasText: result.id });
    await expect(historicalRow).toContainText('บิลถูกยกเลิก');
    await historicalRow.getByRole('button', { name: /ดูรายงาน/ }).click();
    await expect(page.getByRole('dialog')).toBeVisible();
    expect(await readStoredResult()).toEqual(stored);
  } finally {
    try {
      await db.query('begin');
      if (orderId) {
        const purchaseIds = 'select id from webb_purchases where "orderId" = $1';
        await db.query(`delete from webb_exam_results where "purchaseId" in (${purchaseIds})`, [orderId]);
        await db.query(`delete from webb_attempts where "purchaseId" in (${purchaseIds})`, [orderId]);
        await db.query(`delete from webb_purchase_revocations where "purchaseId" in (${purchaseIds})`, [orderId]);
        await db.query('delete from webb_purchases where "orderId" = $1', [orderId]);
        await db.query('delete from webb_order_items where "orderId" = $1', [orderId]);
        await db.query('delete from webb_orders where id = $1', [orderId]);
        await db.query('delete from webb_audit_logs where target = $1', [orderRef]);
      }
      if (email) {
        await db.query('delete from webb_student_accounts where "studentId" in (select id from webb_student_profiles where email = $1)', [email]);
        await db.query('delete from webb_student_profiles where email = $1', [email]);
      }
      await db.query('commit');
    } catch (error) {
      await db.query('rollback');
      throw error;
    } finally {
      await admin.dispose();
      await db.end();
    }
  }
});

test('Admin reports follow payment outcomes, refund authorization and retry decisions', async ({ request, playwright, page }) => {
  const origin = new URL(baseURL).origin;
  const headers = { origin };
  const db = new Client({ connectionString: isolatedDatabaseUrl() });
  const admin = await playwright.request.newContext({ baseURL });
  let studentId: string | undefined;
  let bundleOfferId: string | undefined;
  await db.connect();
  try {
    const { email } = await registerFreshStudent(request, origin);
    studentId = (await db.query("SELECT id FROM webb_student_profiles WHERE email = $1", [email])).rows[0].id;
    const { csrfToken } = await (await admin.get('/api/auth/csrf')).json();
    await admin.post('/api/auth/callback/credentials', { form: {
      csrfToken, email: process.env.WEBB_E2E_ADMIN_USERNAME || process.env.WEBB_E2E_ADMIN_EMAIL || '',
      password: process.env.WEBB_E2E_ADMIN_PASSWORD || '', json: 'true',
    } });
    expect((await admin.get('/api/webb/admin/session')).status()).toBe(200);
    for (const route of ['dashboard', 'finance', 'results?scope=history']) {
      expect((await request.get(`/api/webb/admin/${route}`)).status()).toBe(401);
    }
    const { data: offers } = await (await request.get('/api/webb/catalog')).json();
    const product = offers.find((item: any) => item.readiness?.purchasable && item.product.code === 'tgat-a-package');
    expect(product).toBeTruthy();
    const read = async (route: string) => {
      const response = await admin.get(route);
      expect(response.ok(), await response.text()).toBeTruthy();
      return response.json();
    };
    const dashboard = async () => (await read('/api/webb/admin/dashboard')).data;
    const finance = async () => (await read('/api/webb/admin/finance')).data;
    const resultRows = async (id: string, scope = 'current') =>
      (await read(`/api/webb/admin/results?scope=${scope}&q=${encodeURIComponent(id)}`)).data;
    const createOrder = async () => {
      const response = await request.post('/api/webb/orders', {
        headers: { ...headers, 'idempotency-key': crypto.randomUUID() },
        data: { items: [{ offerId: product.offer.id, examSetId: product.examSet.id, quote: product.offer.quote }] },
      });
      expect(response.status(), await response.text()).toBe(201);
      return (await response.json()).data;
    };
    const pay = async (id: string, outcome: string) => {
      const response = await request.post(`/api/webb/orders/${id}/pay`, { headers, data: { outcome } });
      expect(response.ok(), await response.text()).toBeTruthy();
      return response.json();
    };
    const before = await finance();
    for (const [outcome, status] of [['failed', 'FAILED'], ['timeout', 'EXPIRED'], ['cancelled', 'CANCELLED']]) {
      const order = await createOrder();
      expect((await pay(order.id, outcome)).data.status).toBe(status);
      expect((await pay(order.id, outcome)).replayed).toBe(true);
      const report = await finance();
      expect(report.states[status].count).toBe((before.states[status]?.count ?? 0) + 1);
      expect(report.states.PAID?.chargedAmount ?? 0).toBe(before.states.PAID?.chargedAmount ?? 0);
    }
    expect((await finance()).lifecycle.cancelledWithoutPaymentRecord.count).toBe(before.lifecycle.cancelledWithoutPaymentRecord.count + 1);
    const order = await createOrder();
    expect((await finance()).states.PENDING.count).toBe((before.states.PENDING?.count ?? 0) + 1);
    const { purchases: [purchase] } = await pay(order.id, 'success');
    const paid = await finance();
    expect(paid.lifecycle.simulatedPaid).toEqual({
      count: before.lifecycle.simulatedPaid.count + 1, amount: before.lifecycle.simulatedPaid.amount + order.chargedAmount,
    });
    expect(paid.states.PAID.chargedAmount).toBeCloseTo((before.states.PAID?.chargedAmount ?? 0) + order.chargedAmount);

    const createRequest = async (type: string, attemptId?: string) => {
      const response = await request.post('/api/webb/student/requests', {
        headers: { ...headers, 'idempotency-key': crypto.randomUUID() },
        data: { type, purchaseId: purchase.id, attemptId, reason: 'ทดสอบสถานะคำร้องในรายงาน' },
      });
      expect(response.status(), await response.text()).toBe(201);
      return (await response.json()).data;
    };
    const { requestRef: refundRef } = await createRequest('REFUND');
    const approvedRefund = await admin.patch('/api/webb/admin/refunds', {
      headers, data: { requestRef: refundRef, note: 'ทดสอบยอดที่รอคืนเงิน' },
    });
    expect(approvedRefund.status(), await approvedRefund.text()).toBe(200);
    const authorized = await finance();
    expect(authorized.lifecycle.refundPendingSettlement).toEqual({
      count: before.lifecycle.refundPendingSettlement.count + 1,
      amount: before.lifecycle.refundPendingSettlement.amount + order.chargedAmount,
    });
    expect(authorized.states.PAID.chargedAmount).toBe(paid.states.PAID.chargedAmount);
    expect(authorized.lifecycle.refunded).toEqual(before.lifecycle.refunded);

    const start = async () => {
      const response = await request.post('/api/webb/exam/attempts', { headers, data: { purchaseId: purchase.id } });
      expect(response.status(), await response.text()).toBe(201);
      return (await response.json()).data.attempt;
    };
    const submit = async (attemptId: string, finishReason: 'EXIT' | 'SUBMIT') => {
      const response = await request.post(`/api/webb/exam/attempts/${attemptId}/submit`, {
        headers, data: { answers: {} },
      });
      expect(response.ok(), await response.text()).toBeTruthy();
      if (finishReason === 'EXIT') await db.query('update webb_attempts set "completionReason" = $2 where id = $1', [attemptId, 'EXIT']);
      return (await response.json()).data;
    };
    const first = await start();
    const firstResult = await submit(first.id, 'EXIT');
    const pendingBefore = (await dashboard()).pendingTickets;
    for (const action of ['REJECT', 'APPROVE']) {
      const { requestRef } = await createRequest('RETRY', first.id);
      expect((await dashboard()).pendingTickets).toBe(pendingBefore + 1);
      if (action === 'REJECT') {
        await page.context().addCookies((await admin.storageState()).cookies);
        await page.goto('/webb/admin/dashboard');
        const card = page.getByRole('link').filter({ hasText: 'คำร้องขอสอบใหม่' }).locator('b');
        await expect(card).toHaveText(String(pendingBefore + 1));
      }
      const decision = await admin.patch('/api/webb/admin/requests', {
        headers, data: { requestRef, action, note: 'ทดสอบคำร้องในรายงาน' },
      });
      expect(decision.status(), await decision.text()).toBe(200);
      expect((await dashboard()).pendingTickets).toBe(pendingBefore);
      if (action === 'REJECT') {
        await page.reload();
        await expect(page.getByRole('link').filter({ hasText: 'คำร้องขอสอบใหม่' }).locator('b')).toHaveText(String(pendingBefore));
      }
      if (action === 'REJECT') expect(await resultRows(firstResult.id)).toMatchObject([{ id: firstResult.id }]);
      else expect(await resultRows(firstResult.id)).toHaveLength(0);
      expect((await finance()).states.PAID.chargedAmount).toBe(paid.states.PAID.chargedAmount);
    }
    const second = await start();
    expect(await resultRows(firstResult.id)).toHaveLength(0);
    const secondResult = await submit(second.id, 'SUBMIT');
    expect(await resultRows(firstResult.id)).toHaveLength(0);
    expect(await resultRows(firstResult.id, 'history')).toMatchObject([{ id: firstResult.id, historyReason: 'INELIGIBLE' }]);
    const [current] = await resultRows(secondResult.id);
    expect(current).toMatchObject({ id: secondResult.id });
    const day = new Date(Date.parse(current.submittedAt) + 7 * 60 * 60 * 1000).toISOString().slice(0, 10);
    expect(await read(`/api/webb/admin/results?q=${secondResult.id}&from=${day}&to=${day}`))
      .toMatchObject({ report: { count: 1, submittedCount: 1 } });
    const revoke = await admin.post('/api/webb/admin/entitlements/revoke', {
      headers, data: { purchaseId: purchase.id, note: 'ทดสอบถอนสิทธิ์และประวัติผลสอบ' },
    });
    expect(revoke.status(), await revoke.text()).toBe(200);
    expect(await resultRows(secondResult.id)).toHaveLength(0);
    expect(await resultRows(secondResult.id, 'history')).toMatchObject([{ id: secondResult.id, historyReason: 'REVOKED', rankPosition: null }]);
    expect((await finance()).states.PAID.chargedAmount).toBe(paid.states.PAID.chargedAmount);
    const learnerResult = await request.get(`/api/webb/student/results?result=${secondResult.id}`);
    expect((await learnerResult.json()).data).toHaveLength(0);
    const refundStatus = await admin.patch('/api/webb/admin/orders', {
      headers, data: { orderId: order.id, status: 'คืนเงินแล้ว' },
    });
    expect(refundStatus.status(), await refundStatus.text()).toBe(200);
    const refunded = await finance();
    expect(refunded.states.PAID?.chargedAmount ?? 0).toBeCloseTo(before.states.PAID?.chargedAmount ?? 0);
    expect(refunded.lifecycle.refunded.count).toBe(before.lifecycle.refunded.count + 1);
    expect(refunded.lifecycle.refundPendingSettlement).toEqual(before.lifecycle.refundPendingSettlement);
    expect(await resultRows(secondResult.id, 'history')).toMatchObject([{ id: secondResult.id, historyReason: 'REFUNDED' }]);

    const memberB = offers.find((item: any) => item.readiness?.purchasable && item.product.code === 'tgat-full-b');
    expect(memberB).toBeTruthy();
    bundleOfferId = crypto.randomUUID();
    await db.query(`INSERT INTO webb_offers
      (id, "productId", code, name, price, "payPrice", "currencyCode", "taxTreatment", status, "requiredParts", "updatedAt")
      VALUES ($1, $2, $1, 'E2E reporting bundle', 600, 500, 'THB', 'INCLUDED', 'ACTIVE', '["TGAT1"]', now())`,
    [bundleOfferId, product.product.id]);
    await db.query(`INSERT INTO webb_offer_sets
      ("offerId", "examSetId", "examVersionId", "versionBindingStatus", position)
      VALUES ($1, $2, $3, 'KNOWN', 0), ($1, $4, $5, 'KNOWN', 1)`,
    [bundleOfferId, product.examSet.id, product.examVersion.id, memberB.examSet.id, memberB.examVersion.id]);
    const beforeBundle = (await dashboard()).report.current.metrics;
    const checkout = await request.post('/api/webb/student/bundles/checkout', {
      headers: { ...headers, 'idempotency-key': crypto.randomUUID() }, data: { offerId: bundleOfferId },
    });
    expect(checkout.status(), await checkout.text()).toBe(201);
    const bundleOrder = (await checkout.json()).data;
    expect((await pay(bundleOrder.id, 'success')).purchases).toHaveLength(2);
    const afterBundle = (await dashboard()).report.current.metrics;
    expect(afterBundle).toMatchObject({
      gmv: beforeBundle.gmv + 500, units: beforeBundle.units + 1,
      orders: beforeBundle.orders + 1, sku: beforeBundle.sku + 1,
    });
    expect((await finance()).states.PAID.chargedAmount).toBe(afterBundle.gmv);
  } finally {
    try {
      if (studentId) {
        await db.query('BEGIN');
        const orderRefs = 'SELECT "orderRef" FROM webb_orders WHERE "studentId" = $1';
        const requestRefs = 'SELECT "requestRef" FROM webb_student_requests WHERE "studentId" = $1';
        const purchases = 'SELECT id FROM webb_purchases WHERE "studentId" = $1';
        const attemptRefs = 'SELECT a."attemptRef" FROM webb_attempts a JOIN webb_purchases p ON p.id = a."purchaseId" WHERE p."studentId" = $1';
        await db.query(`DELETE FROM webb_audit_logs WHERE actor = $1 OR target IN (${orderRefs})
          OR target IN (${requestRefs}) OR target IN (${attemptRefs}) OR target IN (${purchases})`, [studentId]);
        await db.query('DELETE FROM webb_refund_decisions WHERE "orderId" IN (SELECT id FROM webb_orders WHERE "studentId" = $1)', [studentId]);
        await db.query('DELETE FROM webb_student_request_events WHERE "requestId" IN (SELECT id FROM webb_student_requests WHERE "studentId" = $1)', [studentId]);
        await db.query('DELETE FROM webb_student_requests WHERE "studentId" = $1', [studentId]);
        for (const table of ['webb_exam_results', 'webb_attempts', 'webb_purchase_revocations']) {
          await db.query(`DELETE FROM ${table} WHERE "purchaseId" IN (${purchases})`, [studentId]);
        }
        await db.query('DELETE FROM webb_purchases WHERE "studentId" = $1', [studentId]);
        await db.query('DELETE FROM webb_order_items WHERE "orderId" IN (SELECT id FROM webb_orders WHERE "studentId" = $1)', [studentId]);
        await db.query('DELETE FROM webb_order_bundles WHERE "orderId" IN (SELECT id FROM webb_orders WHERE "studentId" = $1)', [studentId]);
        await db.query('DELETE FROM webb_orders WHERE "studentId" = $1', [studentId]);
        if (bundleOfferId) {
          await db.query('DELETE FROM webb_offer_sets WHERE "offerId" = $1', [bundleOfferId]);
          await db.query('DELETE FROM webb_offers WHERE id = $1', [bundleOfferId]);
        }
        await db.query('DELETE FROM webb_student_accounts WHERE "studentId" = $1', [studentId]);
        await db.query('DELETE FROM webb_student_profiles WHERE id = $1', [studentId]);
        await db.query('COMMIT');
      }
    } catch (error) {
      await db.query('ROLLBACK');
      throw error;
    } finally {
      await admin.dispose();
      await db.end();
    }
  }
});

test('Published result visibility follows Admin state and survives Student reload', async ({ request, playwright, page }) => {
  const db = new Client({ connectionString: isolatedDatabaseUrl() });
  await db.connect();
  let adminContext: Awaited<ReturnType<typeof playwright.request.newContext>> | undefined;
  let previousPublication: Array<{ id: string; isPublished: boolean }> = [];
  try {
    const target = await db.query('select current_database() as database, inet_server_port() as port');
    expect(target.rows[0]).toEqual({ database: expectedDatabase, port: 5432 });
    await registerFreshStudent(request, baseURL);

    const catalog = await request.get(`${baseURL}/api/webb/catalog`);
    expect(catalog.status()).toBe(200);
    const offer = (await catalog.json()).data.find((item: any) => item.readiness?.purchasable && item.examVersion?.id &&
      ['tgat-a-package', 'tgat-full-b'].includes(item.product.code));
    expect(offer, 'Expected a purchasable multipart TGAT offer').toBeTruthy();
    const versionId = offer.examVersion.id;

    const orderResponse = await request.post(`${baseURL}/api/webb/orders`, {
      headers: { origin: baseURL, 'idempotency-key': `results-visibility-${Date.now()}` },
      data: { items: [{ offerId: offer.offer.id, examSetId: offer.examSet.id, quote: offer.offer.quote }] },
    });
    expect(orderResponse.status()).toBe(201);
    const order = (await orderResponse.json()).data;
    expect((await request.post(`${baseURL}/api/webb/orders/${order.id}/pay`, {
      headers: { origin: baseURL }, data: { outcome: 'success' },
    })).status()).toBe(200);

    const entitlementRows = (await (await request.get(`${baseURL}/api/webb/exam/entitlements`)).json()).data;
    const purchase = entitlementRows.find((item: any) => item.examVersionId === versionId && item.examStatus === 'available');
    expect(purchase).toBeTruthy();
    await page.context().addCookies((await request.storageState()).cookies);
    await page.goto(`${baseURL}/webb/rules?type=purchased&purchaseId=${encodeURIComponent(purchase.id)}`);
    const rulesExamType = page.locator('.wb-rules-facts article').filter({ hasText: 'ประเภทข้อสอบ' }).locator('b');
    await expect(rulesExamType).toHaveText(/^ปรนัย 4-5 ตัวเลือก(?: \/ |$)/);
    const examTypeLabel = await rulesExamType.innerText();
    const started = await request.post(`${baseURL}/api/webb/exam/attempts`, {
      headers: { origin: baseURL }, data: { purchaseId: purchase.id },
    });
    expect(started.status()).toBe(201);
    const runtime = (await started.json()).data;
    const question = runtime.exam.questions[0];
    expect(question).toBeTruthy();
    const answer = question.content?.schemaVersion === 1 ? question.content.choices[0].id : '1';
    const submitted = await request.post(`${baseURL}/api/webb/exam/attempts/${runtime.attempt.id}/submit`, {
      headers: { origin: baseURL }, data: { answers: { [question.id]: answer } },
    });
    expect(submitted.status()).toBe(200);
    const resultId = (await submitted.json()).data.id as string;
    expect((await db.query('select "isPublished" from "webb_exam_results" where "id" = $1', [resultId])).rows[0].isPublished).toBe(true);
    previousPublication = (await db.query<{ id: string; isPublished: boolean }>(
      'select id, "isPublished" from webb_exam_results where "examVersionId" = $1 and "manifestHash" = $2',
      [versionId, offer.examVersion.manifestHash],
    )).rows;

    adminContext = await playwright.request.newContext({ baseURL });
    const csrf = await adminContext.get('/api/auth/csrf');
    const { csrfToken } = await csrf.json();
    const login = await adminContext.post('/api/auth/callback/credentials', {
      form: { csrfToken, email: process.env.WEBB_E2E_ADMIN_USERNAME || process.env.WEBB_E2E_ADMIN_EMAIL || 'webb-closeout-owner@example.invalid', password: process.env.WEBB_E2E_ADMIN_PASSWORD || 'WebbCloseout2026!', callbackUrl: baseURL, json: 'true' },
    });
    expect([200, 302]).toContain(login.status());

    const hide = await adminContext.patch('/api/webb/admin/results', {
      headers: { origin: baseURL }, data: { examVersionId: versionId, isPublished: false },
    });
    expect(hide.status()).toBe(200);
    expect((await hide.json()).data.updated).toBeGreaterThan(0);
    expect((await db.query('select "isPublished" from "webb_exam_results" where "id" = $1', [resultId])).rows[0].isPublished).toBe(false);
    const hiddenRead = await request.get(`${baseURL}/api/webb/student/results?result=${encodeURIComponent(resultId)}`);
    expect(hiddenRead.status()).toBe(200);
    expect((await hiddenRead.json()).data).toEqual([]);

    const publish = await adminContext.patch('/api/webb/admin/results', {
      headers: { origin: baseURL }, data: { examVersionId: versionId, isPublished: true },
    });
    expect(publish.status()).toBe(200);
    expect((await publish.json()).data.updated).toBeGreaterThan(0);
    expect((await db.query('select "isPublished" from "webb_exam_results" where "id" = $1', [resultId])).rows[0].isPublished).toBe(true);
    const visibleRead = await request.get(`${baseURL}/api/webb/student/results?result=${encodeURIComponent(resultId)}`);
    expect(visibleRead.status()).toBe(200);
    expect((await visibleRead.json()).data.map((item: any) => item.id)).toEqual([resultId]);

    await page.context().addCookies((await request.storageState()).cookies);
    const [resultResponse] = await Promise.all([
      page.waitForResponse((response) => response.url().includes('/api/webb/student/results') && response.status() === 200),
      page.goto(`${baseURL}/webb/results?result=${encodeURIComponent(resultId)}`, { waitUntil: 'domcontentloaded' }),
    ]);
    expect((await resultResponse.json()).data.map((item: any) => item.id)).toContain(resultId);
    const [reloadedResponse] = await Promise.all([
      page.waitForResponse((response) => response.url().includes('/api/webb/student/results') && response.status() === 200),
      page.reload({ waitUntil: 'domcontentloaded' }),
    ]);
    const reloadedResults = (await reloadedResponse.json()).data;
    expect(reloadedResults.map((item: any) => item.id)).toContain(resultId);
    await page.getByRole('button', { name: 'ดูคะแนนสอบ' }).click();
    const overviewExamType = page.locator('.wb-detail-view > .wb-detail-exam-head article').filter({ hasText: 'ประเภทข้อสอบ' });
    await expect(overviewExamType.locator('b')).toHaveText(examTypeLabel);
    const reportExamType = page.locator('.wb-report-overview-sheet .wb-detail-exam-head article').filter({ hasText: 'ประเภทข้อสอบ' });
    await expect(reportExamType.locator('b')).toHaveText(examTypeLabel);
    const resultPart = reloadedResults[0].parts[0];
    expect(resultPart).toBeTruthy();
    const detailResponse = page.waitForResponse((response) => response.url().includes(`/api/webb/student/results?result=${encodeURIComponent(resultId)}`) && response.status() === 200);
    await page.goto(`${baseURL}/webb/results/${encodeURIComponent(resultPart.partId)}?result=${encodeURIComponent(resultId)}`, { waitUntil: 'domcontentloaded' });
    expect((await detailResponse).status()).toBe(200);
    await expect(page.getByRole('heading', { name: resultPart.title })).toBeVisible();
    await expect(page.locator('.webb-detail-score-number')).toContainText(String(resultPart.score));
    await expect(page.getByText('RESULT ANALYSIS · DEMO')).toHaveCount(0);
    await page.reload({ waitUntil: 'domcontentloaded' });
    await expect(page.getByRole('heading', { name: resultPart.title })).toBeVisible();
  } finally {
    try {
      if (previousPublication.length) await db.query(`
        update webb_exam_results r set "isPublished" = original."isPublished"
        from jsonb_to_recordset($1::jsonb) as original(id text, "isPublished" boolean)
        where r.id = original.id and r."isPublished" is distinct from original."isPublished"
      `, [JSON.stringify(previousPublication)]);
    } finally {
      await adminContext?.dispose();
      await db.end();
    }
  }
});

test('Student ranking response protects privacy, enforces cohort suppression, and reloads from API', async ({ request, page }) => {
  const db = new Client({ connectionString: isolatedDatabaseUrl() });
  await db.connect();
  try {
    const target = await db.query('select current_database() as database, inet_server_port() as port');
    expect(target.rows[0]).toEqual({ database: expectedDatabase, port: 5432 });
    await registerFreshStudent(request, baseURL);
    const catalog = await request.get(`${baseURL}/api/webb/catalog`);
    const offer = (await catalog.json()).data.find((item: any) => item.readiness?.purchasable && item.examVersion?.id);
    expect(offer).toBeTruthy();
    const orderResponse = await request.post(`${baseURL}/api/webb/orders`, {
      headers: { origin: baseURL, 'idempotency-key': `ranking-privacy-${Date.now()}` },
      data: { items: [{ offerId: offer.offer.id, examSetId: offer.examSet.id, quote: offer.offer.quote }] },
    });
    expect(orderResponse.status()).toBe(201);
    const order = (await orderResponse.json()).data;
    expect((await request.post(`${baseURL}/api/webb/orders/${order.id}/pay`, {
      headers: { origin: baseURL }, data: { outcome: 'success' },
    })).status()).toBe(200);
    const purchase = (await (await request.get(`${baseURL}/api/webb/exam/entitlements`)).json()).data
      .find((item: any) => item.examVersionId === offer.examVersion.id && item.examStatus === 'available');
    expect(purchase).toBeTruthy();
    const started = await request.post(`${baseURL}/api/webb/exam/attempts`, {
      headers: { origin: baseURL }, data: { purchaseId: purchase.id },
    });
    expect(started.status()).toBe(201);
    const runtime = (await started.json()).data;
    const question = runtime.exam.questions[0];
    const answer = question.content?.schemaVersion === 1 ? question.content.choices[0].id : '1';
    const submitted = await request.post(`${baseURL}/api/webb/exam/attempts/${runtime.attempt.id}/submit`, {
      headers: { origin: baseURL }, data: { answers: { [question.id]: answer } },
    });
    expect(submitted.status()).toBe(200);

    const rankingUrl = `${baseURL}/api/webb/student/ranking?examVersionId=${encodeURIComponent(offer.examVersion.id)}`;
    const firstResponse = await request.get(rankingUrl);
    expect(firstResponse.status()).toBe(200);
    const first = (await firstResponse.json()).data;
    expect(Object.keys(first).sort()).toEqual(['rankPosition', 'rankTotal', 'suppressed']);
    expect(JSON.stringify(first)).not.toMatch(/studentId|displayName|firstName|lastName|email|username/i);
    if (first.suppressed) {
      expect(first.rankPosition).toBeNull();
      expect(first.rankTotal).toBeNull();
    } else {
      expect(first.rankPosition).toEqual(expect.any(Number));
      expect(first.rankTotal).toBeGreaterThanOrEqual(10);
    }

    await page.context().addCookies((await request.storageState()).cookies);
    const rankingResponse = page.waitForResponse((response) => response.url().includes('/api/webb/student/ranking') && response.status() === 200);
    await page.goto(`${baseURL}/webb/ranking`, { waitUntil: 'domcontentloaded' });
    const pageRanking = (await (await rankingResponse).json()).data;
    expect(pageRanking).toEqual(first);
    const reloadRankingResponse = page.waitForResponse((response) => response.url().includes('/api/webb/student/ranking') && response.status() === 200);
    await page.reload({ waitUntil: 'domcontentloaded' });
    expect((await (await reloadRankingResponse).json()).data).toEqual(first);
  } finally {
    await db.end();
  }
});
