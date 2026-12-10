import { test, expect, type Page } from '@playwright/test';
import * as dotenv from 'dotenv';
import * as path from 'path';
import { registerFreshStudent } from './support/register-fresh-student';

dotenv.config({ path: path.resolve(process.cwd(), '.env.e2e.local') });
dotenv.config({ path: path.resolve(process.cwd(), '.env.local') });

const baseURL = process.env.WEBB_E2E_BASE_URL || 'http://localhost:3003';

async function openPaidExamRules(page: Page) {
  const request = page.request;
  await registerFreshStudent(request, baseURL);

  const catalogResponse = await request.get(`${baseURL}/api/webb/catalog`);
  expect(catalogResponse.ok()).toBeTruthy();
  const catalog = (await catalogResponse.json()).data;
  const product = catalog.find((row: any) => row.readiness?.purchasable);
  expect(product).toBeTruthy();

  const orderResponse = await request.post(`${baseURL}/api/webb/orders`, {
    headers: { origin: baseURL, 'idempotency-key': `live-failure-${Date.now()}` },
    data: { items: [{ offerId: product.offer.id, examSetId: product.examSet.id, quote: product.offer.quote }] },
  });
  expect(orderResponse.status()).toBe(201);
  const order = (await orderResponse.json()).data;
  const paymentResponse = await request.post(`${baseURL}/api/webb/orders/${order.id}/pay`, {
    headers: { origin: baseURL },
    data: { outcome: 'success' },
  });
  expect(paymentResponse.ok()).toBeTruthy();

  const entitlementsResponse = await request.get(`${baseURL}/api/webb/exam/entitlements`);
  expect(entitlementsResponse.ok()).toBeTruthy();
  const entitlement = (await entitlementsResponse.json()).data.find((row: any) => row.examStatus === 'available');
  expect(entitlement).toBeTruthy();

  await page.goto(`${baseURL}/webb/rules?product=${encodeURIComponent(entitlement.productId)}&set=${encodeURIComponent(entitlement.setName)}&purchaseId=${encodeURIComponent(entitlement.id)}&type=purchased`);
}

async function startPaidExam(page: Page) {
  await page.getByRole('button', { name: 'เริ่มทำข้อสอบ' }).click();
  await page.getByRole('button', { name: 'รับทราบเริ่มทำข้อสอบ' }).click();
}

test('Live exam start failure does not create a local mock attempt', async ({ page }) => {
  await openPaidExamRules(page);
  await page.route('**/api/webb/exam/attempts**', async (route) => {
    await route.fulfill({ status: 503, contentType: 'application/json', body: JSON.stringify({ ok: false, error: 'test unavailable' }) });
  });
  let dialogMessage = '';
  page.on('dialog', async (dialog) => {
    dialogMessage = dialog.message();
    await dialog.accept();
  });
  await startPaidExam(page);

  await expect.poll(() => dialogMessage).toBe('test unavailable');
  await expect(page).toHaveURL(/\/webb\/rules/);
});

test('Heartbeat failure on entry does not warn about unsaved answers', async ({ page }) => {
  await openPaidExamRules(page);
  await page.route('**/api/webb/exam/attempts/*/heartbeat', (route) => route.fulfill({
    status: 503,
    contentType: 'application/json',
    body: JSON.stringify({ ok: false, error: 'test unavailable' }),
  }));
  const failedHeartbeat = page.waitForResponse((response) => response.url().endsWith('/heartbeat') && response.status() === 503);
  await startPaidExam(page);
  await failedHeartbeat;
  await expect(page.getByRole('button', { name: 'ส่งคำตอบ', exact: true })).toBeVisible();
  await expect(page.getByText('คำตอบอาจยังไม่ได้บันทึก')).not.toBeVisible();
  await expect(page).toHaveURL(/\/webb\/exam\?/);
});

test('Exam Room reports entitlement API failure instead of an empty exam list', async ({ page }) => {
  await registerFreshStudent(page.request, baseURL);
  await page.route('**/api/webb/exam/entitlements', (route) => route.fulfill({
    status: 503,
    contentType: 'application/json',
    body: JSON.stringify({ ok: false, error: 'test entitlement outage' }),
  }));

  await page.context().addCookies((await page.request.storageState()).cookies);
  await page.goto(`${baseURL}/webb/student?view=exam`);
  await expect(page.locator('.wb-empty-state[role="alert"]')).toContainText('test entitlement outage');
  await expect(page.getByText('ยังไม่มีชุดข้อสอบที่สมัคร เมื่อเลือกซื้อแล้วรายการสอบจะแสดงที่นี่')).toHaveCount(0);

  await page.goto(`${baseURL}/webb/student?view=overview`);
  await expect(page.locator('.wb-dashboard-enroll-card [role="alert"]')).toContainText('โหลดรายการสอบไม่สำเร็จ');
  await expect(page.getByText('ยังไม่มีรายการสมัครสอบ เมื่อเลือกซื้อข้อสอบแล้ว รายการและความคืบหน้าจะแสดงที่นี่')).toHaveCount(0);
  await expect(page.locator('.wb-progress-copy')).toContainText('test entitlement outage');
});

test('Student Dashboard keeps history API failure separate from empty history', async ({ page }) => {
  await registerFreshStudent(page.request, baseURL);
  await page.route('**/api/webb/student/history', (route) => route.fulfill({
    status: 503,
    contentType: 'application/json',
    body: JSON.stringify({ ok: false, error: 'test history outage' }),
  }));
  await page.context().addCookies((await page.request.storageState()).cookies);

  await page.goto(`${baseURL}/webb/student?view=overview`);
  await expect(page.locator('.wb-history-card [role="alert"]')).toContainText('test history outage');
  await expect(page.getByText('ยังไม่มีประวัติการสอบที่เสร็จสมบูรณ์')).toHaveCount(0);
});
