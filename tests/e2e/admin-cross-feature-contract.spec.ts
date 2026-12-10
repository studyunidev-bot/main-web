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
const expectedDatabase = expectedWebbE2eDatabaseName();

function isolatedDatabaseUrl() {
  const e2eUrl = dotenv.parse(fs.readFileSync(path.resolve(process.cwd(), '.env.e2e.local'), 'utf8')).DATABASE_URL;
  const localUrl = dotenv.parse(fs.readFileSync(path.resolve(process.cwd(), '.env.local'), 'utf8')).DATABASE_URL;
  if (!e2eUrl || e2eUrl !== localUrl) throw new Error('Refusing Admin contract E2E: E2E and local DATABASE_URL differ');
  const target = new URL(e2eUrl);
  if (!['localhost', '127.0.0.1', '::1'].includes(target.hostname) || decodeURIComponent(target.pathname.slice(1)) !== expectedDatabase) {
    throw new Error('Refusing Admin contract E2E against a non-isolated database target');
  }
  return e2eUrl;
}

test('Admin request permissions, page-two UI, and API rows match isolated PostgreSQL', async ({ request, playwright, page }) => {
  const db = new Client({ connectionString: isolatedDatabaseUrl() });
  await db.connect();
  const anonymous = await playwrightRequest.newContext({ baseURL });
  const admin = await playwrightRequest.newContext({ baseURL });
  try {
    const target = await db.query('select current_database() as database, inet_server_port() as port');
    expect(target.rows[0]).toEqual({ database: expectedDatabase, port: 5432 });

    const protectedEndpoints = [
      '/api/webb/admin/dashboard', '/api/webb/admin/students', '/api/webb/admin/orders',
      '/api/webb/admin/settings', '/api/webb/admin/approvals', '/api/webb/admin/attempts',
      '/api/webb/admin/results', '/api/webb/admin/requests',
    ];
    expect((await anonymous.get('/api/webb/admin/feedback')).status()).toBe(404);
    for (const endpoint of protectedEndpoints) {
      const anonymousRead = await anonymous.get(endpoint);
      expect([401, 403], `Anonymous access to ${endpoint}`).toContain(anonymousRead.status());
    }
    await registerFreshStudent(request, baseURL);
    for (const endpoint of protectedEndpoints) {
      const studentRead = await request.get(`${baseURL}${endpoint}`);
      expect([401, 403], `Student access to ${endpoint}`).toContain(studentRead.status());
    }

    const csrf = await admin.get('/api/auth/csrf');
    expect(csrf.status()).toBe(200);
    const { csrfToken } = await csrf.json();
    const login = await admin.post('/api/auth/callback/credentials', {
      form: { csrfToken, email: process.env.WEBB_E2E_ADMIN_USERNAME || process.env.WEBB_E2E_ADMIN_EMAIL || 'webb-closeout-owner@example.invalid', password: process.env.WEBB_E2E_ADMIN_PASSWORD || 'WebbCloseout2026!', callbackUrl: baseURL, json: 'true' },
    });
    expect([200, 302]).toContain(login.status());

    for (const endpoint of protectedEndpoints) {
      expect((await admin.get(endpoint)).status(), `Authorized Admin access to ${endpoint}`).toBe(200);
    }

    const response = await admin.get('/api/webb/admin/requests?page=1&limit=5');
    expect(response.status()).toBe(200);
    const body = await response.json();
    expect(body.ok).toBe(true);
    const persisted = await db.query('select "requestRef", "type", "status", "studentId", "purchaseId", "attemptId" from "webb_student_requests" order by "createdAt" desc, "id" desc limit 5');
    expect(body.data.map((row: any) => ({ requestRef: row.requestRef, type: row.type, status: row.status, studentId: row.studentId, purchaseId: row.purchaseId, attemptId: row.attemptId })))
      .toEqual(persisted.rows);
    expect(body.pagination).toMatchObject({ page: 1, limit: 5, total: await db.query('select count(*)::int count from "webb_student_requests"').then((result) => result.rows[0].count) });
    expect(body.pagination.total).toBeGreaterThan(5);
    const pageTwoResponse = await admin.get('/api/webb/admin/requests?page=2&limit=5');
    expect(pageTwoResponse.status()).toBe(200);
    const pageTwo = await pageTwoResponse.json();
    const persistedPageTwo = await db.query('select "requestRef", "type", "status", "studentId", "purchaseId", "attemptId" from "webb_student_requests" order by "createdAt" desc, "id" desc limit 5 offset 5');
    expect(pageTwo.data.map((row: any) => ({ requestRef: row.requestRef, type: row.type, status: row.status, studentId: row.studentId, purchaseId: row.purchaseId, attemptId: row.attemptId })))
      .toEqual(persistedPageTwo.rows);
    expect(pageTwo.pagination).toMatchObject({ page: 2, limit: 5, total: body.pagination.total });

    const retryCount = await db.query('select count(*)::int total from "webb_student_requests" where "type" = $1', ['RETRY']);
    for (let index = retryCount.rows[0].total; index < 11; index += 1) {
      const student = await playwright.request.newContext({ baseURL });
      try {
        await registerFreshStudent(student, baseURL);
        const catalog = (await (await student.get(`${baseURL}/api/webb/catalog`)).json()).data;
        const offer = catalog.find((item: any) => item.readiness?.purchasable && item.examVersion?.id);
        expect(offer).toBeTruthy();
        const origin = new URL(baseURL).origin;
        const orderResponse = await student.post(`${baseURL}/api/webb/orders`, {
          headers: { origin, 'idempotency-key': `requests-page2-${Date.now()}-${index}` },
          data: { items: [{ offerId: offer.offer.id, examSetId: offer.examSet.id, quote: offer.offer.quote }] },
        });
        expect(orderResponse.status()).toBe(201);
        const order = (await orderResponse.json()).data;
        expect((await student.post(`${baseURL}/api/webb/orders/${order.id}/pay`, {
          headers: { origin }, data: { outcome: 'success' },
        })).status()).toBe(200);
        const entitlements = (await (await student.get(`${baseURL}/api/webb/exam/entitlements`)).json()).data;
        const purchase = entitlements.find((item: any) => item.examStatus === 'available');
        expect(purchase).toBeTruthy();
        const start = await student.post(`${baseURL}/api/webb/exam/attempts`, {
          headers: { origin }, data: { purchaseId: purchase.id },
        });
        expect(start.status()).toBe(201);
        const attempt = (await start.json()).data;
        const question = attempt.exam.questions[0];
        const answer = question.content?.schemaVersion === 1
          ? question.content.choices[0].id
          : question.content?.response?.type === 'single-choice' || question.content?.response?.type === 'multiple-choice'
            ? question.content.blocks.find((block: any) => block.type === 'choice-set').choices[0].id
            : question.content?.response?.type === 'numeric'
              ? '0'
              : question.content?.response?.type === 'short-text'
                ? 'E2E'
                : Object.fromEntries(question.content.response.config.responseIds.map((id: string) => [id, 'E2E']));
        const submit = await student.post(`${baseURL}/api/webb/exam/attempts/${attempt.attempt.id}/submit`, {
          headers: { origin }, data: { answers: { [question.id]: answer } },
        });
        expect(submit.status()).toBe(200);
        await db.query('update webb_attempts set "completionReason" = $2 where id = $1', [attempt.attempt.id, 'EXIT']);
        const retry = await student.post(`${baseURL}/api/webb/student/requests`, {
          headers: { origin, 'idempotency-key': `requests-page2-retry-${Date.now()}-${index}` },
          data: { type: 'RETRY', purchaseId: purchase.id, attemptId: attempt.attempt.id, reason: `E2E pagination verification ${index}` },
        });
        expect(retry.status()).toBe(201);
      } finally {
        await student.dispose();
      }
    }

    await page.context().addCookies((await admin.storageState()).cookies);
    const [firstPageResponse] = await Promise.all([
      page.waitForResponse((response) =>
        response.url().includes('/api/webb/admin/requests') && response.url().includes('page=1') && response.url().includes('limit=10')),
      page.goto(`${baseURL}/webb/admin/approvals`, { waitUntil: 'domcontentloaded' }),
    ]);
    expect(firstPageResponse.status()).toBe(200);
    const firstPage = await firstPageResponse.json();
    const persistedUiPageOne = await db.query('select "requestRef" from "webb_student_requests" where "type" = $1 order by "createdAt" desc, "id" desc limit 10', ['RETRY']);
    expect(firstPage.data.map((row: any) => row.requestRef)).toEqual(persistedUiPageOne.rows.map((row: any) => row.requestRef));
    for (const row of firstPage.data) await expect(page.getByText(row.requestRef, { exact: true })).toBeVisible();
    const nextPage = page.getByRole('button', { name: 'ไปหน้าถัดไป' });
    const retryTotal = await db.query('select count(*)::int total from "webb_student_requests" where "type" = $1', ['RETRY']);
    expect(firstPage.pagination.total).toBe(retryTotal.rows[0].total);
    if (retryTotal.rows[0].total > 10) {
      await expect(nextPage).toBeEnabled();
      const uiPageTwoResponsePromise = page.waitForResponse((response) =>
        response.url().includes('/api/webb/admin/requests') && response.url().includes('page=2') && response.url().includes('limit=10'),
      );
      await nextPage.click();
      const uiPageTwoResponse = await uiPageTwoResponsePromise;
      expect(uiPageTwoResponse.status()).toBe(200);
      const uiPageTwo = await uiPageTwoResponse.json();
      const persistedUiPageTwo = await db.query('select "requestRef" from "webb_student_requests" where "type" = $1 order by "createdAt" desc, "id" desc limit 10 offset 10', ['RETRY']);
      expect(uiPageTwo.data.map((row: any) => row.requestRef)).toEqual(persistedUiPageTwo.rows.map((row: any) => row.requestRef));
      for (const row of uiPageTwo.data) await expect(page.getByText(row.requestRef, { exact: true })).toBeVisible();
      await expect(page.getByRole('button', { name: 'ไปหน้า 2', exact: true })).toHaveAttribute('aria-current', 'page');
    } else {
      await expect(nextPage).toBeDisabled();
      await expect(page.getByRole('button', { name: 'ไปหน้า 1', exact: true })).toHaveAttribute('aria-current', 'page');
    }
  } finally {
    await anonymous.dispose();
    await admin.dispose();
    await db.end();
  }
});
