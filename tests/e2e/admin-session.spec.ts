import { test, expect } from '@playwright/test';
import * as dotenv from 'dotenv';
import * as path from 'path';

dotenv.config({ path: path.resolve(process.cwd(), '.env.e2e.local') });
dotenv.config({ path: path.resolve(process.cwd(), '.env.local') });

const baseURL = process.env.WEBB_E2E_BASE_URL || 'http://localhost:3003';
const adminEmail = process.env.WEBB_E2E_ADMIN_USERNAME || '';
const adminPassword = process.env.WEBB_E2E_ADMIN_PASSWORD || '';

test.describe('Task 1: Admin Session and Logout', () => {
  test('Step 4 & 5: Fresh Admin login, GET session 200, logout, GET session 401', async ({ request, playwright }) => {
    // 1. Get CSRF token
    const csrfRes = await request.get(`${baseURL}/api/auth/csrf`);
    expect(csrfRes.status()).toBe(200);
    const { csrfToken } = await csrfRes.json();
    expect(csrfToken).toBeTruthy();

    // 2. Perform fresh login
    const loginRes = await request.post(`${baseURL}/api/auth/callback/credentials`, {
      form: {
        csrfToken,
        email: adminEmail,
        password: adminPassword,
        json: 'true',
      },
    });
    console.log('login status:', loginRes.status(), await loginRes.text());
    expect([200, 302]).toContain(loginRes.status());

    // 3. Verify GET /api/webb/admin/session returns 200 + role
    const sessionRes = await request.get(`${baseURL}/api/webb/admin/session`);
    expect(sessionRes.status()).toBe(200);
    const sessionData = await sessionRes.json();
    expect(sessionData.ok).toBe(true);
    expect(sessionData.roleKey).toBeTruthy();
    expect(sessionData.permissions).toBeTruthy();

    // 4. Logout / signout
    const logoutCsrfRes = await request.get(`${baseURL}/api/auth/csrf`);
    const { csrfToken: logoutCsrf } = await logoutCsrfRes.json();
    const signoutRes = await request.post(`${baseURL}/api/auth/signout`, {
      form: {
        csrfToken: logoutCsrf,
        json: 'true',
      },
    });
    expect([200, 302]).toContain(signoutRes.status());

    // 5. Verify GET /api/webb/admin/session returns 401 after logout
    const postLogoutSessionRes = await request.get(`${baseURL}/api/webb/admin/session`);
    expect(postLogoutSessionRes.status()).toBe(401);

    // 6. Verify unauthenticated anonymous GET returns 401
    const anonContext = await playwright.request.newContext();
    const anonRes = await anonContext.get(`${baseURL}/api/webb/admin/session`);
    expect(anonRes.status()).toBe(401);
  });
});
