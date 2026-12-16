import { test, expect, request as playwrightRequest } from '@playwright/test';
import * as dotenv from 'dotenv';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { Client } from 'pg';
import { registerFreshStudent } from './support/register-fresh-student';

dotenv.config({ path: path.resolve(process.cwd(), '.env.e2e.local') });
dotenv.config({ path: path.resolve(process.cwd(), '.env.local') });

const baseURL = process.env.WEBB_E2E_BASE_URL || 'http://localhost:3003';
const expectedDatabase = process.env.WEBB_E2E_DATABASE_NAME || 'studyunith_webb_closeout_20261104';

function isolatedDatabaseUrl() {
  const e2eUrl = process.env.WEBB_E2E_PAYMENT_DATABASE_URL || dotenv.parse(fs.readFileSync(path.resolve(process.cwd(), '.env.e2e.local'), 'utf8')).DATABASE_URL;
  const localUrl = dotenv.parse(fs.readFileSync(path.resolve(process.cwd(), '.env.local'), 'utf8')).DATABASE_URL;
  if (!e2eUrl || e2eUrl !== localUrl) throw new Error('Refusing payment E2E: test database must match .env.local');
  const target = new URL(e2eUrl);
  if (!/(^|[_-])(e2e|test|closeout)([_-]|$)/i.test(expectedDatabase) ||
    !['localhost', '127.0.0.1', '::1'].includes(target.hostname) || decodeURIComponent(target.pathname.slice(1)) !== expectedDatabase) {
    throw new Error('Refusing payment E2E against a non-isolated database target');
  }
  return e2eUrl;
}

async function openDatabase() {
  const db = new Client({ connectionString: isolatedDatabaseUrl() });
  await db.connect();
  const target = await db.query('select current_database() as database, inet_server_port() as port');
  expect(target.rows[0]).toEqual({ database: expectedDatabase, port: 5432 });
  return db;
}

async function createPendingOrder(request: import('@playwright/test').APIRequestContext, baseURL: string, key: string) {
  const catalogResponse = await request.get(`${baseURL}/api/webb/catalog`);
  expect(catalogResponse.status()).toBe(200);
  const product = (await catalogResponse.json()).data.find((item: any) => item.readiness?.purchasable);
  expect(product).toBeTruthy();
  const response = await request.post(`${baseURL}/api/webb/orders`, {
    headers: { origin: baseURL, 'idempotency-key': key },
    data: { items: [{ offerId: product.offer.id, examSetId: product.examSet.id, quote: product.offer.quote }] },
  });
  expect(response.status(), await response.text()).toBe(201);
  return { product, order: (await response.json()).data };
}

test('Payment Simulator success/failure/cancel/timeout persist and callback replay is idempotent', async ({ request }) => {
  const db = await openDatabase();
  try {
    await registerFreshStudent(request, baseURL);
    for (const outcome of [
      { input: 'failed', status: 'FAILED', entitlements: 0 },
      { input: 'cancelled', status: 'CANCELLED', entitlements: 0 },
      { input: 'timeout', status: 'EXPIRED', entitlements: 0 },
      { input: 'success', status: 'PAID', entitlements: 1 },
    ] as const) {
      const { order } = await createPendingOrder(request, baseURL, `payment-${outcome.input}-${Date.now()}-${Math.random()}`);
      const pay = (value: string) => request.post(`${baseURL}/api/webb/orders/${order.id}/pay`, {
        headers: { origin: baseURL }, data: { outcome: value },
      });
      const settled = await pay(outcome.input);
      expect(settled.status(), await settled.text()).toBe(200);
      expect((await settled.json()).data.status).toBe(outcome.status);
      const replay = await pay(outcome.input);
      expect(replay.status()).toBe(200);
      expect((await replay.json()).replayed).toBe(true);
      const persisted = await db.query('select "status", (select count(*)::int from "webb_purchases" where "orderId" = o."id") as purchases from "webb_orders" o where "id" = $1', [order.id]);
      expect(persisted.rows[0]).toEqual({ status: outcome.status, purchases: outcome.entitlements });
      if (outcome.input === 'success') {
        const cancelPaid = await pay('cancelled');
        expect(cancelPaid.status()).toBe(409);
        expect((await db.query('select "status" from "webb_orders" where "id" = $1', [order.id])).rows[0].status).toBe('PAID');
        const audit = await db.query('select count(*)::int as count from "webb_audit_logs" where "target" = $1 and "action" like \'Payment simulator outcome:%\'', [order.orderRef]);
        expect(audit.rows[0].count).toBe(1);
      }
    }
  } finally { await db.end(); }
});

test('a new WebB checkout supports full refund authorization before the exam starts', async ({ request }) => {
  const db = await openDatabase();
  const admin = await playwrightRequest.newContext({ baseURL });
  try {
    const headers = { origin: new URL(baseURL).origin };
    await registerFreshStudent(request, baseURL);
    const { order } = await createPendingOrder(request, baseURL, `refund-${crypto.randomUUID()}`);
    const paid = await request.post(`${baseURL}/api/webb/orders/${order.id}/pay`, {
      headers, data: { outcome: 'success' },
    });
    expect(paid.status()).toBe(200);
    const entitlements = await request.get(`${baseURL}/api/webb/exam/entitlements`);
    expect(entitlements.status()).toBe(200);
    const purchase = (await entitlements.json()).data.find((row: { orderId: string }) => row.orderId === order.id);
    expect(purchase).toMatchObject({ examStatus: 'available' });

    const requestResponse = await request.post(`${baseURL}/api/webb/student/requests`, {
      headers: { ...headers, 'idempotency-key': crypto.randomUUID() },
      data: { type: 'REFUND', purchaseId: purchase.id, reason: 'ขอคืนเงินเต็มจำนวนก่อนเริ่มสอบ' },
    });
    expect(requestResponse.status()).toBe(201);
    const refund = (await requestResponse.json()).data;
    const decisionPath = `${baseURL}/api/webb/admin/refunds`;
    const decision = { headers, data: { requestRef: refund.requestRef, note: 'ตรวจสอบคำสั่งซื้อและสิทธิ์สอบแล้ว' } };
    expect((await request.patch(decisionPath, decision)).status()).toBe(401);

    const csrf = await admin.get('/api/auth/csrf');
    expect(csrf.status()).toBe(200);
    await admin.post('/api/auth/callback/credentials', { form: {
      csrfToken: (await csrf.json()).csrfToken,
      email: process.env.WEBB_E2E_ADMIN_USERNAME || process.env.WEBB_E2E_ADMIN_EMAIL || '',
      password: process.env.WEBB_E2E_ADMIN_PASSWORD || '',
      callbackUrl: `${baseURL}/webb/admin`, json: 'true',
    } });
    expect((await admin.get('/api/webb/admin/session')).status()).toBe(200);
    const approval = await admin.patch(decisionPath, decision);
    expect(approval.status(), await approval.text()).toBe(200);
    const approved = await approval.json();
    expect(approved).toMatchObject({
      replayed: false, settlementConfirmed: false, entitlementChanged: false,
      data: { orderId: order.id, currencyCode: 'THB', status: 'AUTHORIZED_PENDING_SETTLEMENT' },
    });
    expect(Number(approved.data.amount)).toBe(order.chargedAmount);
    const replay = await admin.patch(decisionPath, decision);
    expect(replay.status()).toBe(200);
    expect(await replay.json()).toMatchObject({ replayed: true, data: { id: approved.data.id } });

    const persisted = await db.query(`
      SELECT o.status AS "orderStatus", o."currencyCode", r.status AS "requestStatus",
             d.status AS "decisionStatus", d.amount::float AS amount,
             (SELECT count(*)::int FROM webb_purchase_revocations WHERE "purchaseId" = $3) AS revocations,
             (SELECT count(*)::int FROM webb_student_request_events WHERE "requestId" = r.id AND "toStatus" = 'APPROVED') AS approvals
      FROM webb_orders o JOIN webb_refund_decisions d ON d."orderId" = o.id
      JOIN webb_student_requests r ON r.id = d."requestId"
      WHERE o.id = $1 AND r.id = $2
    `, [order.id, refund.id, purchase.id]);
    expect(persisted.rows).toEqual([{
      orderStatus: 'PAID', currencyCode: 'THB', requestStatus: 'APPROVED',
      decisionStatus: 'AUTHORIZED_PENDING_SETTLEMENT', amount: order.chargedAmount, revocations: 0, approvals: 1,
    }]);
  } finally {
    await admin.dispose();
    await db.end();
  }
});

test('failed payment retry creates a new Order from Checkout and duplicate purchase is rejected', async ({ request, page }) => {
  const db = await openDatabase();
  try {
    await registerFreshStudent(request, baseURL);
    const { product, order } = await createPendingOrder(request, baseURL, `retry-before-${Date.now()}`);
    const fail = await request.post(`${baseURL}/api/webb/orders/${order.id}/pay`, { headers: { origin: baseURL }, data: { outcome: 'failed' } });
    expect(fail.status()).toBe(200);
    expect((await request.post(`${baseURL}/api/webb/orders/${order.id}/pay`, { headers: { origin: baseURL }, data: { outcome: 'success' } })).status()).toBe(409);

    await page.context().addCookies((await request.storageState()).cookies);
    await page.goto(`${baseURL}/webb/checkout?product=${encodeURIComponent(product.product.code)}`, { waitUntil: 'domcontentloaded' });
    await expect(page.getByText(/สถานะ ไม่สำเร็จ/)).toBeVisible();
    await page.getByRole('button', { name: 'ลองชำระอีกครั้ง' }).click();
    await page.getByRole('button', { name: 'จำลองชำระสำเร็จ' }).click();
    await expect(page.getByText('ทดสอบชำระสำเร็จแล้ว')).toBeVisible();
    const persistedOrders = (await (await request.get(`${baseURL}/api/webb/orders`)).json()).data;
    const retryOrder = persistedOrders.find((row: any) => row.id !== order.id && row.status === 'PAID');
    expect(retryOrder).toBeTruthy();
    expect((await db.query('select "status" from "webb_orders" where "id" = $1', [order.id])).rows[0].status).toBe('FAILED');
    const duplicatePurchase = await request.post(`${baseURL}/api/webb/orders`, {
      headers: { origin: baseURL, 'idempotency-key': `duplicate-paid-${Date.now()}` },
      data: { items: [{ offerId: product.offer.id, examSetId: product.examSet.id, quote: product.offer.quote }] },
    });
    expect(duplicatePurchase.status()).toBe(409);
    expect((await db.query('select count(*)::int as count from "webb_purchases" where "orderId" = $1', [retryOrder.id])).rows[0].count).toBe(1);
  } finally { await db.end(); }
});

test('invalid callback payload, invalid amount, and cross-student payment do not alter Order', async ({ request }) => {
  const db = await openDatabase();
  try {
    await registerFreshStudent(request, baseURL);
    const { order } = await createPendingOrder(request, baseURL, `invalid-pay-${Date.now()}`);
    for (const data of [{ outcome: 'refund' }, { outcome: 'success', amount: 0 }, { outcome: 'success', amount: 1 }]) {
      const invalid = await request.post(`${baseURL}/api/webb/orders/${order.id}/pay`, { headers: { origin: baseURL }, data });
      expect(invalid.status()).toBe(400);
    }
    const crossOrigin = await request.post(`${baseURL}/api/webb/orders/${order.id}/pay`, {
      headers: { origin: 'https://untrusted.example' }, data: { outcome: 'success' },
    });
    expect(crossOrigin.status()).toBe(403);
    const anonymous = await playwrightRequest.newContext();
    try {
      const unauthenticated = await anonymous.post(`${baseURL}/api/webb/orders/${order.id}/pay`, {
        headers: { origin: baseURL }, data: { outcome: 'success' },
      });
      expect(unauthenticated.status()).toBe(401);
    } finally { await anonymous.dispose(); }
    const otherStudent = await playwrightRequest.newContext();
    try {
      await registerFreshStudent(otherStudent, baseURL);
      expect((await otherStudent.get(`${baseURL}/api/webb/orders`)).status()).toBe(200);
      expect((await (await otherStudent.get(`${baseURL}/api/webb/orders`)).json()).data).toEqual([]);
      expect((await otherStudent.post(`${baseURL}/api/webb/orders/${order.id}/pay`, { headers: { origin: baseURL }, data: { outcome: 'success' } })).status()).toBe(404);
    } finally { await otherStudent.dispose(); }
    expect((await db.query('select "status" from "webb_orders" where "id" = $1', [order.id])).rows[0].status).toBe('PENDING');
  } finally { await db.end(); }
});

test('payment state survives delayed settlement and Student page reload', async ({ request, page }) => {
  const db = await openDatabase();
  try {
    await registerFreshStudent(request, baseURL);
    const { order } = await createPendingOrder(request, baseURL, `delayed-${Date.now()}`);
    await page.context().addCookies((await request.storageState()).cookies);
    await page.goto(`${baseURL}/webb/my-purchases`, { waitUntil: 'domcontentloaded' });
    await page.getByRole('link', { name: 'ดำเนินการชำระเงินจำลองต่อ' }).click();
    await expect(page.getByText(/สถานะ รอชำระ/)).toBeVisible();
    const timer = page.getByRole('timer');
    await expect(timer).toContainText('เหลือเวลา');
    const initialTime = await timer.textContent();
    await expect(timer).not.toHaveText(initialTime!);
    expect((await db.query('select "status" from "webb_orders" where "id" = $1', [order.id])).rows[0].status).toBe('PENDING');
    await page.reload({ waitUntil: 'domcontentloaded' });
    await expect(page.getByText(/สถานะ รอชำระ/)).toBeVisible();
    await page.getByRole('button', { name: 'จำลองชำระสำเร็จ' }).click();
    await expect(page.getByText('ทดสอบชำระสำเร็จแล้ว')).toBeVisible();
    await page.goto(`${baseURL}/webb/my-purchases`, { waitUntil: 'domcontentloaded' });
    await expect(page.getByRole('heading', { name: order.orderRef })).toBeVisible();
    await expect(page.getByText(/วันที่บันทึกการชำระ/)).toBeVisible();
    await expect(page.getByText(/ช่องทาง Payment Simulator \(Demo\)/)).toBeVisible();
    await page.reload({ waitUntil: 'domcontentloaded' });
    await expect(page.getByText('สำเร็จ')).toBeVisible();
    expect((await db.query('select "status" from "webb_orders" where "id" = $1', [order.id])).rows[0].status).toBe('PAID');
    expect((await db.query('select count(*)::int as count from "webb_purchases" where "orderId" = $1', [order.id])).rows[0].count).toBe(1);
  } finally { await db.end(); }
});

test('a timed-out server deadline cannot grant access and preserves the order reference', async ({ request }) => {
  const db = await openDatabase();
  try {
    await registerFreshStudent(request, baseURL);
    const { order } = await createPendingOrder(request, baseURL, `deadline-${Date.now()}`);
    expect(Date.parse(order.expiresAt) - Date.parse(order.createdAt)).toBe(60 * 60 * 1_000);
    await db.query('update "webb_orders" set "createdAt" = now() - interval \'61 minutes\' where "id" = $1', [order.id]);

    const response = await request.post(`${baseURL}/api/webb/orders/${encodeURIComponent(order.orderRef)}/pay`, {
      headers: { origin: baseURL }, data: { outcome: 'success' },
    });
    expect(response.status()).toBe(200);
    expect((await response.json()).data).toMatchObject({ orderRef: order.orderRef, status: 'EXPIRED', paidAt: null, purchases: [] });
    const replay = await request.post(`${baseURL}/api/webb/orders/${encodeURIComponent(order.orderRef)}/pay`, {
      headers: { origin: baseURL }, data: { outcome: 'success' },
    });
    expect(replay.status()).toBe(200);
    expect((await replay.json()).replayed).toBe(true);
    const record = await db.query('select "status", "paidAt" from "webb_orders" where "id" = $1', [order.id]);
    expect(record.rows).toEqual([{ status: 'EXPIRED', paidAt: null }]);
  } finally { await db.end(); }
});

test('catalog disables only the owned selection and reopens the pending server order', async ({ request, page }) => {
  await registerFreshStudent(request, baseURL);
  const { product, order } = await createPendingOrder(request, baseURL, `client-resume-${Date.now()}`);
  expect(product.examSet.familyCode).toBe('TGAT');
  expect(product.offer.isPrimary).toBe(true);
  const catalogUrl = `${baseURL}/webb/products?setId=${encodeURIComponent(product.examSet.id)}`;
  await page.context().addCookies((await request.storageState()).cookies);
  await page.goto(catalogUrl, { waitUntil: 'domcontentloaded' });
  await expect(page.getByLabel('รายละเอียดชุดข้อสอบที่เลือก')).toBeVisible();
  await page.getByRole('button', { name: /ถัดไป/ }).click();
  await page.getByRole('button', { name: /^ทดลองชำระเงิน/ }).click();
  const dialog = page.getByRole('dialog', { name: 'ทดสอบการชำระเงิน' });
  await expect(dialog.getByRole('timer')).toContainText('เหลือเวลา');
  for (const name of ['ทดสอบชำระเงินสำเร็จ', 'ทดสอบ: ไม่สำเร็จ', 'ทดสอบ: ยกเลิก', 'ทดสอบ: หมดเวลา']) {
    await expect(dialog.getByRole('button', { name, exact: true })).toBeEnabled();
  }
  const pending = (await (await request.get(`${baseURL}/api/webb/orders`)).json()).data;
  expect(pending.map((row: { orderRef: string }) => row.orderRef)).toEqual([order.orderRef]);
  await dialog.getByRole('button', { name: 'ทดสอบชำระเงินสำเร็จ' }).click();
  await expect(page.getByRole('heading', { name: 'ทดสอบชำระเงินสำเร็จ' })).toBeVisible();
  await expect(page.getByText(`#${order.orderRef}`)).toBeVisible();
  await page.goto(catalogUrl, { waitUntil: 'domcontentloaded' });
  await expect(page.getByRole('button', { name: `ชุด ${product.examSet.name} (มีสิทธิ์สอบแล้ว)` })).toBeDisabled();
});

test('concurrent payment replay cannot grant duplicate entitlements', async ({ request }) => {
  await registerFreshStudent(request, baseURL);
  const { order } = await createPendingOrder(request, baseURL, `concurrent-order-${Date.now()}`);
  const pay = async () => {
    const response = await request.post(`${baseURL}/api/webb/orders/${order.id}/pay`, {
      headers: { origin: baseURL }, data: { outcome: 'success' },
    });
    expect(response.status(), await response.text()).toBe(200);
    return response.json();
  };
  const results = await Promise.all([pay(), pay()]);
  expect(results.map((result) => result.replayed).sort()).toEqual([false, true]);
  expect(results.map((result) => result.purchases.length)).toEqual([1, 1]);
});

test('concurrent checkout requests keep each student order idempotent', async () => {
  isolatedDatabaseUrl();
  const sessions = await Promise.all([
    playwrightRequest.newContext({ baseURL }),
    playwrightRequest.newContext({ baseURL }),
  ]);
  try {
    await Promise.all(sessions.map((session) => registerFreshStudent(session, baseURL)));
    const catalog = await sessions[0].get('/api/webb/catalog');
    expect(catalog.status()).toBe(200);
    const entry = (await catalog.json()).data.find((item: { readiness: { purchasable: boolean } }) => item.readiness.purchasable);
    expect(entry).toBeTruthy();
    const key = crypto.randomUUID();
    const create = (session: typeof sessions[number]) => session.post('/api/webb/orders', {
      headers: { origin: new URL(baseURL).origin, 'idempotency-key': key },
      data: { items: [{ offerId: entry.offer.id, examSetId: entry.examSet.id, quote: entry.offer.quote }] },
    });
    const pairs = await Promise.all(sessions.map((session) => Promise.all([create(session), create(session)])));
    const ids: string[] = [];
    for (const responses of pairs) {
      expect(responses.map((response) => response.status()).sort(), (await Promise.all(responses.map((response) => response.text()))).join('\n')).toEqual([200, 201]);
      const [first, replay] = await Promise.all(responses.map((response) => response.json()));
      expect(first.data.id).toBe(replay.data.id);
      ids.push(first.data.id);
    }
    expect(new Set(ids).size).toBe(2);
  } finally {
    await Promise.all(sessions.map((session) => session.dispose()));
  }
});
