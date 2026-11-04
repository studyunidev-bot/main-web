import { test, expect } from '@playwright/test';
import * as dotenv from 'dotenv';
import * as path from 'path';

dotenv.config({ path: path.resolve(process.cwd(), '.env.e2e.local') });
dotenv.config({ path: path.resolve(process.cwd(), '.env.local') });

const baseURL = process.env.WEBB_E2E_BASE_URL || 'http://localhost:3003';
const studentUsername = process.env.WEBB_E2E_STUDENT_USERNAME || '';
const studentPassword = process.env.WEBB_E2E_STUDENT_PASSWORD || '';

test.describe('Task 7: Student Checkout, Payment Simulator, Entitlement E2E', () => {
  test('Order creation, idempotency replay, demo payment, and entitlement grant', async ({ request }) => {
    // 1. Student Login
    const loginRes = await request.post(`${baseURL}/api/webb/auth/student/login`, {
      headers: { origin: baseURL },
      data: { identifier: studentUsername, password: studentPassword },
    });
    expect(loginRes.status()).toBe(200);

    // 2. Fetch Catalog for purchasable item
    const catalogRes = await request.get(`${baseURL}/api/webb/catalog`);
    expect(catalogRes.status()).toBe(200);
    const catalog = await catalogRes.json();
    const purchasable = catalog.data.find((item: any) => item.readiness.purchasable);
    expect(purchasable).toBeTruthy();
    const offerId = purchasable.offer.id;
    const examSetId = purchasable.examSet.id;
    console.log(`Found purchasable offer: ${offerId}, set: ${examSetId}`);

    // 3. Create Order with Idempotency Key
    const idempotencyKey = `e2e-order-${Date.now()}`;
    const orderRes = await request.post(`${baseURL}/api/webb/orders`, {
      headers: {
        origin: baseURL,
        'idempotency-key': idempotencyKey,
      },
      data: {
        items: [{ offerId, examSetId }],
      },
    });
    expect(orderRes.status()).toBe(201);
    const orderBody = await orderRes.json();
    expect(orderBody.ok).toBe(true);
    const orderId = orderBody.data.id;
    console.log(`Created order: id=${orderId}, orderRef=${orderBody.data.orderRef}`);

    // 4. Replay order creation with SAME Idempotency Key -> must return existing order
    const replayOrderRes = await request.post(`${baseURL}/api/webb/orders`, {
      headers: {
        origin: baseURL,
        'idempotency-key': idempotencyKey,
      },
      data: {
        items: [{ offerId, examSetId }],
      },
    });
    expect(replayOrderRes.status()).toBe(200);
    const replayBody = await replayOrderRes.json();
    expect(replayBody.ok).toBe(true);
    expect(replayBody.replayed).toBe(true);
    expect(replayBody.data.id).toBe(orderId);
    console.log(`Idempotency replay verified: same order ${orderId} returned`);

    // 5. Simulate Payment: success
    const payRes = await request.post(`${baseURL}/api/webb/orders/${orderId}/pay`, {
      headers: { origin: baseURL },
      data: { outcome: 'success' },
    });
    expect(payRes.status()).toBe(200);
    const payBody = await payRes.json();
    expect(payBody.ok).toBe(true);
    console.log(`Payment simulator successful for order ${orderId}`);

    // 6. Check Entitlements endpoint
    const entitlementsRes = await request.get(`${baseURL}/api/webb/exam/entitlements`);
    expect(entitlementsRes.status()).toBe(200);
    const entitlementsBody = await entitlementsRes.json();
    expect(entitlementsBody.ok).toBe(true);
    expect(Array.isArray(entitlementsBody.data)).toBe(true);
    const granted = entitlementsBody.data.find((e: any) => e.orderId === orderId);
    expect(granted).toBeTruthy();
    expect(granted.examStatus).toBe('available');
    console.log(`Entitlement verified: purchaseId=${granted.id}, status=${granted.examStatus}`);
  });
});
