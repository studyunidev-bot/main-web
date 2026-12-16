import { test, expect } from '@playwright/test';
import * as dotenv from 'dotenv';
import * as path from 'path';

dotenv.config({ path: path.resolve(process.cwd(), '.env.e2e.local') });
dotenv.config({ path: path.resolve(process.cwd(), '.env.local') });

const baseURL = process.env.WEBB_E2E_BASE_URL || 'http://localhost:3003';
const adminEmail = process.env.WEBB_E2E_ADMIN_USERNAME || '';
const adminPassword = process.env.WEBB_E2E_ADMIN_PASSWORD || '';

test.describe('Task 2: Admin Write Journeys E2E', () => {
  test('Admin Students, Settings, Roles E2E Flow', async ({ request }) => {
    // 1. Fresh Admin Login
    const csrfRes = await request.get(`${baseURL}/api/auth/csrf`);
    const { csrfToken } = await csrfRes.json();
    const loginRes = await request.post(`${baseURL}/api/auth/callback/credentials`, {
      form: {
        csrfToken,
        email: adminEmail,
        password: adminPassword,
        json: 'true',
      },
    });
    expect([200, 302]).toContain(loginRes.status());

    // Step 1: Admin Students GET
    const studentsRes = await request.get(`${baseURL}/api/webb/admin/students`);
    expect(studentsRes.status()).toBe(200);
    const studentsBody = await studentsRes.json();
    expect(studentsBody.ok).toBe(true);
    expect(Array.isArray(studentsBody.data)).toBe(true);
    console.log(`Step 1: Students count = ${studentsBody.data.length}`);

    // Step 2: Student search filter ?q=
    const searchRes = await request.get(`${baseURL}/api/webb/admin/students?q=test`);
    expect(searchRes.status()).toBe(200);
    const searchBody = await searchRes.json();
    expect(searchBody.ok).toBe(true);
    expect(Array.isArray(searchBody.data)).toBe(true);
    console.log(`Step 2: Search students 'test' count = ${searchBody.data.length}`);

    // Step 4: Admin Settings GET + PATCH sales
    const settingsGetRes = await request.get(`${baseURL}/api/webb/admin/settings`);
    expect(settingsGetRes.status()).toBe(200);
    const settingsGetBody = await settingsGetRes.json();
    expect(settingsGetBody.ok).toBe(true);

    const patchSalesRes = await request.patch(`${baseURL}/api/webb/admin/settings`, {
      headers: {
        origin: baseURL,
      },
      data: {
        key: 'sales',
        value: { openSales: true },
      },
    });
    const publicDemo = settingsGetBody.salesRuntime.paymentDemoEnabled;
    expect(typeof publicDemo).toBe('boolean');
    expect(patchSalesRes.status()).toBe(publicDemo ? 409 : 200);
    expect((await patchSalesRes.json()).ok).toBe(!publicDemo);
    const verifySalesRes = await request.get(`${baseURL}/api/webb/admin/settings`);
    expect(verifySalesRes.status()).toBe(200);
    const verifySalesBody = await verifySalesRes.json();
    if (publicDemo) {
      expect(verifySalesBody.data.sales).toEqual(settingsGetBody.data.sales);
      expect(verifySalesBody.salesRuntime.open).toBe(true);
    } else {
      expect(verifySalesBody.data.sales?.openSales).toBe(true);
    }

    // Step 5: Admin Settings PATCH social
    const patchSocialRes = await request.patch(`${baseURL}/api/webb/admin/settings`, {
      headers: {
        origin: baseURL,
      },
      data: {
        key: 'social',
        value: {
          lineId: '@studyunith',
          lineUrl: 'https://line.me/R/ti/p/@studyunith',
          facebookUrl: 'https://facebook.com/studyunith',
          instagramUrl: 'https://instagram.com/studyunith',
          tiktokUrl: 'https://tiktok.com/@studyunith',
          youtubeUrl: 'https://youtube.com/@studyunith',
          supportEmail: 'support@studyunith.local',
        },
      },
    });
    expect(patchSocialRes.status()).toBe(200);
    const patchSocialBody = await patchSocialRes.json();
    expect(patchSocialBody.ok).toBe(true);

    // Step 6: Admin Roles GET
    const rolesRes = await request.get(`${baseURL}/api/webb/admin/access`);
    expect(rolesRes.status()).toBe(200);
    const rolesBody = await rolesRes.json();
    expect(rolesBody.ok).toBe(true);
    expect(Array.isArray(rolesBody.data.roles)).toBe(true);
    expect(Array.isArray(rolesBody.data.memberships)).toBe(true);
    console.log(`Step 6: Roles count = ${rolesBody.data.roles.length}, Memberships = ${rolesBody.data.memberships.length}`);
  });
});
