import { test, expect } from '@playwright/test';
import * as dotenv from 'dotenv';
import * as path from 'path';

dotenv.config({ path: path.resolve(process.cwd(), '.env.e2e.local') });
dotenv.config({ path: path.resolve(process.cwd(), '.env.local') });

const baseURL = process.env.WEBB_E2E_BASE_URL || 'http://localhost:3003';
const studentUsername = process.env.WEBB_E2E_STUDENT_USERNAME || '';
const studentPassword = process.env.WEBB_E2E_STUDENT_PASSWORD || '';

test.describe('Task 5: Student Auth and Profile E2E', () => {
  test('Student fresh login, session check, profile read, and logout', async ({ request, playwright }) => {
    // 1. Fresh login
    const loginRes = await request.post(`${baseURL}/api/webb/auth/student/login`, {
      headers: {
        origin: baseURL,
      },
      data: {
        identifier: studentUsername,
        password: studentPassword,
      },
    });
    expect(loginRes.status()).toBe(200);
    const loginBody = await loginRes.json();
    expect(loginBody.ok).toBe(true);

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
});
