import { test, expect } from '@playwright/test';
import * as dotenv from 'dotenv';
import * as path from 'path';
import { registerFreshStudent } from './support/register-fresh-student';

dotenv.config({ path: path.resolve(process.cwd(), '.env.e2e.local') });
dotenv.config({ path: path.resolve(process.cwd(), '.env.local') });

const baseURL = process.env.WEBB_E2E_BASE_URL || 'http://localhost:3003';
test.describe('Task 5: Student Auth and Profile E2E', () => {
  test('Invalid Student credentials are rejected without creating a session', async ({ request }) => {
    const invalidLogin = await request.post(`${baseURL}/api/webb/auth/student/login`, {
      headers: { origin: baseURL },
      data: { identifier: `missing_${Date.now()}`, password: 'invalid-password' },
    });
    expect(invalidLogin.status()).toBe(401);
    const session = await request.get(`${baseURL}/api/webb/auth/student/session`);
    expect(session.status()).toBe(401);
  });

  test('Student fresh login, session check, profile read, and logout', async ({ request, playwright }) => {
    // Register and authenticate a real Student in the isolated E2E database.
    await registerFreshStudent(request, baseURL);

    // 2. Check session endpoint
    const sessionRes = await request.get(`${baseURL}/api/webb/auth/student/session`);
    expect(sessionRes.status()).toBe(200);
    const sessionBody = await sessionRes.json();
    expect(sessionBody.ok).toBe(true);
    expect(sessionBody.student?.id).toBeTruthy();
    console.log(`Student login success: id=${sessionBody.student.id}, name=${sessionBody.student.displayName}`);

    // 3. Check profile endpoint
    const profileRes = await request.get(`${baseURL}/api/webb/student/profile`);
    expect(profileRes.status()).toBe(200);
    const profileBody = await profileRes.json();
    expect(profileBody.ok).toBe(true);
    expect(profileBody.data?.email).toBeTruthy();

    // 4. Logout
    const logoutRes = await request.post(`${baseURL}/api/webb/auth/student/logout`, {
      headers: {
        origin: baseURL,
      },
    });
    expect(logoutRes.status()).toBe(200);

    // 5. Verify unauthenticated anonymous check returns 401
    const anonContext = await playwright.request.newContext();
    const anonRes = await anonContext.get(`${baseURL}/api/webb/auth/student/session`);
    expect(anonRes.status()).toBe(401);
  });

  test('Student feedback shows delivery failure and confirms a successful retry', async ({ request, page }) => {
    await registerFreshStudent(request, baseURL);
    const storageState = await request.storageState();
    await page.context().addCookies(storageState.cookies);
    const hydrationSignal = page.waitForResponse((response) =>
      response.url().endsWith('/api/webb/social-settings') && response.request().method() === 'GET'
    );
    await page.goto(`${baseURL}/webb/student`, { waitUntil: 'domcontentloaded' });
    await hydrationSignal;

    const accountMenu = page.getByRole('button', { name: 'เปิดเมนูบัญชีผู้เข้าสอบ' });
    await expect(accountMenu).toHaveAttribute('aria-expanded', 'false');
    await accountMenu.click();
    await expect(accountMenu).toHaveAttribute('aria-expanded', 'true');
    const openAccountMenu = page.locator('.wb-dashboard-account-dropdown.is-open');
    const feedbackAction = openAccountMenu.getByRole('button', { name: 'ส่งความคิดเห็น' });
    await expect(feedbackAction).toBeVisible();
    await feedbackAction.click();
    const dialog = page.getByRole('dialog', { name: 'ส่งความคิดเห็น' });
    await expect(dialog).toBeVisible();
    const message = `Browser feedback ${Date.now()}`;
    await dialog.getByLabel('เล่าให้เราฟังเพิ่มเติม').fill(message);
    const submit = dialog.getByRole('button', { name: 'ส่งความคิดเห็น' });
    await expect(submit).toBeEnabled();
    let deliveryAttempts = 0;
    await page.route('**/api/webb/student/feedback', async (route) => {
      expect(route.request().method()).toBe('POST');
      expect(route.request().postDataJSON()).toMatchObject({
        submissionId: expect.any(String), kind: 'ข้อเสนอแนะ', message,
      });
      deliveryAttempts += 1;
      await route.fulfill({ status: deliveryAttempts === 1 ? 503 : 200, json: { ok: deliveryAttempts > 1 } });
    });
    await submit.click();
    await expect(page.getByText('ส่งความคิดเห็นไม่สำเร็จ กรุณาลองอีกครั้ง', { exact: true })).toBeVisible();
    await expect(dialog.getByLabel('เล่าให้เราฟังเพิ่มเติม')).toHaveValue(message);
    await submit.click();
    await expect(dialog).toBeHidden();
    await expect(page.getByText('ส่งความคิดเห็นถึงอีเมลบริษัทแล้ว', { exact: true })).toBeVisible();
    expect(deliveryAttempts).toBe(2);
  });
});
