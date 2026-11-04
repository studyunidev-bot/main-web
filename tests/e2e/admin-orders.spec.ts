import { test, expect } from '@playwright/test';
import * as dotenv from 'dotenv';
import * as path from 'path';

dotenv.config({ path: path.resolve(process.cwd(), '.env.e2e.local') });
dotenv.config({ path: path.resolve(process.cwd(), '.env.local') });

const baseURL = process.env.WEBB_E2E_BASE_URL || 'http://localhost:3003';
const adminEmail = process.env.WEBB_E2E_ADMIN_USERNAME || '';
const adminPassword = process.env.WEBB_E2E_ADMIN_PASSWORD || '';

test.describe('Task 4: Orders, Finance, CSV Export E2E', () => {
  test('Admin Orders list, CSV download, and Finance API', async ({ request }) => {
    // 1. Login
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

    // Step 1: Orders GET with status filter
    const ordersRes = await request.get(`${baseURL}/api/webb/admin/orders?status=PAID&page=1&limit=20`);
    expect(ordersRes.status()).toBe(200);
    const ordersBody = await ordersRes.json();
    expect(ordersBody.ok).toBe(true);
    expect(Array.isArray(ordersBody.data)).toBe(true);
    console.log(`Step 1: Orders count = ${ordersBody.data.length}, total = ${ordersBody.pagination?.total}`);

    // Step 2 & 3: CSV Export
    const csvRes = await request.get(`${baseURL}/api/webb/admin/orders/export?status=PAID`);
    expect(csvRes.status()).toBe(200);
    const contentType = csvRes.headers()['content-type'];
    expect(contentType).toContain('text/csv');
    const csvText = await csvRes.text();
    expect(csvText.length).toBeGreaterThan(0);
    // Verify header line
    expect(csvText).toContain('เลขคำสั่งซื้อ');
    // Verify no mock fixture labels
    expect(csvText).not.toContain('ตัวอย่าง');
    console.log(`Step 2 & 3: CSV export length = ${csvText.length} bytes`);

    // Step 5: Finance GET
    const financeRes = await request.get(`${baseURL}/api/webb/admin/finance`);
    expect(financeRes.status()).toBe(200);
    const financeBody = await financeRes.json();
    expect(financeBody.ok).toBe(true);
    expect(financeBody.data).toBeTruthy();
    expect(financeBody.data.states).toBeTruthy();
    console.log(`Step 5: Finance states:`, JSON.stringify(financeBody.data.states));

    // Dashboard GET
    const dashboardRes = await request.get(`${baseURL}/api/webb/admin/dashboard`);
    expect(dashboardRes.status()).toBe(200);
    const dashboardBody = await dashboardRes.json();
    expect(dashboardBody.ok).toBe(true);
    console.log(`Dashboard OK, summary gmv:`, dashboardBody.data?.current?.metrics?.gmv);
  });
});
