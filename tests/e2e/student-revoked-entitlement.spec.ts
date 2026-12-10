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
  if (!e2eUrl || e2eUrl !== localUrl) throw new Error('Refusing revoke E2E: E2E and local DATABASE_URL differ');
  const target = new URL(e2eUrl);
  if (!['localhost', '127.0.0.1', '::1'].includes(target.hostname) || decodeURIComponent(target.pathname.slice(1)) !== expectedDatabase) {
    throw new Error('Refusing revoke E2E against a non-isolated database target');
  }
  return e2eUrl;
}

test('revoked Student cannot access entitlements while paid purchase and request history remain', async ({ request, playwright }) => {
  const db = new Client({ connectionString: isolatedDatabaseUrl() });
  await db.connect();
  try {
    const target = await db.query('select current_database() as database, inet_server_port() as port');
    expect(target.rows[0]).toEqual({ database: expectedDatabase, port: 5432 });
    await registerFreshStudent(request, baseURL);
    const catalog = await request.get(`${baseURL}/api/webb/catalog`);
    const item = (await catalog.json()).data.find((row: any) => row.readiness?.purchasable);
    expect(item).toBeTruthy();
    const orderResponse = await request.post(`${baseURL}/api/webb/orders`, {
      headers: { origin: baseURL, 'idempotency-key': `revoke-entitlement-${Date.now()}` },
      data: { items: [{ offerId: item.offer.id, examSetId: item.examSet.id, quote: item.offer.quote }] },
    });
    expect(orderResponse.status()).toBe(201);
    const order = (await orderResponse.json()).data;
    expect((await request.post(`${baseURL}/api/webb/orders/${order.id}/pay`, {
      headers: { origin: baseURL }, data: { outcome: 'success' },
    })).status()).toBe(200);
    const entitlement = (await (await request.get(`${baseURL}/api/webb/exam/entitlements`)).json()).data[0];
    expect(entitlement).toBeTruthy();

    const otherStudent = await playwrightRequest.newContext({ baseURL });
    try {
      await registerFreshStudent(otherStudent, baseURL);
      expect((await otherStudent.get(`${baseURL}/api/webb/orders`)).status()).toBe(200);
      expect((await (await otherStudent.get(`${baseURL}/api/webb/orders`)).json()).data).toEqual([]);
      expect((await otherStudent.get(`${baseURL}/api/webb/exam/entitlements`)).status()).toBe(200);
      expect((await (await otherStudent.get(`${baseURL}/api/webb/exam/entitlements`)).json()).data).toEqual([]);
      expect((await otherStudent.post(`${baseURL}/api/webb/orders/${order.id}/pay`, {
        headers: { origin: baseURL }, data: { outcome: 'success' },
      })).status()).toBe(404);
      expect((await otherStudent.get(`${baseURL}/api/webb/student/solutions?purchaseId=${encodeURIComponent(entitlement.id)}`)).status()).toBe(404);
    } finally { await otherStudent.dispose(); }

    const studentRequest = await request.post(`${baseURL}/api/webb/student/requests`, {
      headers: { origin: baseURL, 'idempotency-key': `revoke-request-${entitlement.id}` },
      data: { type: 'REVOKE', purchaseId: entitlement.id, reason: 'ตรวจสิทธิ์ E2E หลังอนุมัติ revoke' },
    });
    expect(studentRequest.status()).toBe(201);
    const requestRef = (await studentRequest.json()).data.requestRef;

    const adminContext = await playwrightRequest.newContext({ baseURL });
    try {
      const csrf = await adminContext.get('/api/auth/csrf');
      expect(csrf.ok()).toBeTruthy();
      const { csrfToken } = await csrf.json();
      const login = await adminContext.post('/api/auth/callback/credentials', {
        form: {
          csrfToken,
          email: process.env.WEBB_E2E_ADMIN_USERNAME || process.env.WEBB_E2E_ADMIN_EMAIL || 'webb-closeout-owner@example.invalid',
          password: process.env.WEBB_E2E_ADMIN_PASSWORD || 'WebbCloseout2026!',
          callbackUrl: baseURL,
          json: 'true',
        },
      });
      expect([200, 302]).toContain(login.status());
      const decision = await adminContext.patch('/api/webb/admin/entitlements/revoke', {
        headers: { origin: baseURL }, data: { requestRef, note: 'E2E: verify entitlement revocation and history retention' },
      });
      expect(decision.status()).toBe(200);
      expect((await decision.json()).historyPreserved).toBe(true);
    } finally { await adminContext.dispose(); }

    const entitlementsAfter = await request.get(`${baseURL}/api/webb/exam/entitlements`);
    expect(entitlementsAfter.status()).toBe(200);
    expect((await entitlementsAfter.json()).data.some((row: any) => row.id === entitlement.id)).toBe(false);
    const ordersAfter = await request.get(`${baseURL}/api/webb/orders`);
    const persistedOrder = (await ordersAfter.json()).data.find((row: any) => row.id === order.id);
    expect(persistedOrder.status).toBe('PAID');
    expect(persistedOrder.purchases.some((row: any) => row.id === entitlement.id)).toBe(true);
    expect((await db.query('select "status" from "webb_student_requests" where "requestRef" = $1', [requestRef])).rows[0].status).toBe('APPROVED');
    expect((await db.query('select count(*)::int as count from "webb_purchase_revocations" where "purchaseId" = $1', [entitlement.id])).rows[0].count).toBe(1);
    expect((await db.query('select "status" from "webb_orders" where "id" = $1', [order.id])).rows[0].status).toBe('PAID');
  } finally { await db.end(); }
});
