import { test, expect } from '@playwright/test';
import * as dotenv from 'dotenv';
import * as path from 'path';
import { registerFreshStudent } from './support/register-fresh-student';

dotenv.config({ path: path.resolve(process.cwd(), '.env.e2e.local') });
dotenv.config({ path: path.resolve(process.cwd(), '.env.local') });

const baseURL = process.env.WEBB_E2E_BASE_URL || 'http://localhost:3003';

test.describe('Task 7: Student Checkout, Payment Simulator, Entitlement E2E', () => {
  test('Order creation, idempotency replay, demo payment, and entitlement grant', async ({ request }) => {
    // 1. Register a dedicated Student so this persisted purchase test is repeatable.
    await registerFreshStudent(request, baseURL);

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
        items: [{ offerId, examSetId, quote: purchasable.offer.quote }],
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
        items: [{ offerId, examSetId, quote: purchasable.offer.quote }],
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
    const persistedOrders = await request.get(`${baseURL}/api/webb/orders`);
    expect(persistedOrders.status()).toBe(200);
    expect((await persistedOrders.json()).data.find((order: any) => order.id === orderId)?.status).toBe('PAID');
    console.log(`Entitlement verified: purchaseId=${granted.id}, status=${granted.examStatus}`);
  });

  for (const outcome of [
    { value: 'failed', status: 'FAILED' },
    { value: 'cancelled', status: 'CANCELLED' },
    { value: 'timeout', status: 'EXPIRED' },
  ] as const) {
    test(`Payment Simulator ${outcome.value} outcome persists without entitlement`, async ({ request }) => {
      await registerFreshStudent(request, baseURL);
      const catalogRes = await request.get(`${baseURL}/api/webb/catalog`);
      expect(catalogRes.status()).toBe(200);
      const catalog = await catalogRes.json();
      const purchasable = catalog.data.find((item: any) => item.readiness.purchasable);
      expect(purchasable).toBeTruthy();

      const orderRes = await request.post(`${baseURL}/api/webb/orders`, {
        headers: { origin: baseURL, 'idempotency-key': `e2e-${outcome.value}-${Date.now()}` },
        data: { items: [{ offerId: purchasable.offer.id, examSetId: purchasable.examSet.id, quote: purchasable.offer.quote }] },
      });
      expect(orderRes.status()).toBe(201);
      const order = (await orderRes.json()).data;

      const paymentRes = await request.post(`${baseURL}/api/webb/orders/${order.id}/pay`, {
        headers: { origin: baseURL },
        data: { outcome: outcome.value },
      });
      expect(paymentRes.status()).toBe(200);
      expect((await paymentRes.json()).data.status).toBe(outcome.status);

      const replayRes = await request.post(`${baseURL}/api/webb/orders/${order.id}/pay`, {
        headers: { origin: baseURL },
        data: { outcome: outcome.value },
      });
      expect(replayRes.status()).toBe(200);
      expect((await replayRes.json()).replayed).toBe(true);

      const persistedOrders = await request.get(`${baseURL}/api/webb/orders`);
      expect(persistedOrders.status()).toBe(200);
      const persisted = (await persistedOrders.json()).data.find((row: any) => row.id === order.id);
      expect(persisted?.status).toBe(outcome.status);
      expect(persisted?.purchases).toHaveLength(0);
      const entitlements = await request.get(`${baseURL}/api/webb/exam/entitlements`);
      expect(entitlements.status()).toBe(200);
      expect((await entitlements.json()).data.some((row: any) => row.orderId === order.id)).toBe(false);
    });
  }
});
