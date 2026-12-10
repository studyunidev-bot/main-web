import { expect, type APIRequestContext } from "@playwright/test";
import { randomUUID } from "node:crypto";
import { registerFreshStudent } from "./register-fresh-student";

export async function submitPaidExam(request: APIRequestContext, baseURL: string) {
  const origin = new URL(baseURL).origin;
  expect(new URL(origin).hostname).toMatch(/^(localhost|127\.0\.0\.1)$/);
  await registerFreshStudent(request, origin);

  const catalog = await request.get(`${origin}/api/webb/catalog`);
  expect(catalog.status()).toBe(200);
  const offers = (await catalog.json()).data.filter((row: any) =>
    row.readiness.purchasable && !row.offer.hasClosedParts && row.examVersion?.id);
  const offer = offers.find((row: any) => row.examSet.id === "tgat-a") ?? offers[0];
  expect(offer, "A purchasable, published exam is required").toBeTruthy();

  const checkout = await request.post(`${origin}/api/webb/orders`, {
    headers: { origin, "idempotency-key": randomUUID() },
    data: { items: [{ offerId: offer.offer.id, examSetId: offer.examSet.id, quote: offer.offer.quote }] },
  });
  expect(checkout.status()).toBe(201);
  const orderId = (await checkout.json()).data.id;
  expect((await request.post(`${origin}/api/webb/orders/${orderId}/pay`, {
    headers: { origin }, data: { outcome: "success" },
  })).status()).toBe(200);

  const entitlements = await request.get(`${origin}/api/webb/exam/entitlements`);
  expect(entitlements.status()).toBe(200);
  const purchase = (await entitlements.json()).data.find((row: any) => row.orderId === orderId);
  expect(purchase).toBeTruthy();

  const started = await request.post(`${origin}/api/webb/exam/attempts`, {
    headers: { origin }, data: { purchaseId: purchase.id },
  });
  expect(started.status()).toBe(201);
  const attemptId = (await started.json()).data.attempt.id;
  const submitted = await request.post(`${origin}/api/webb/exam/attempts/${attemptId}/submit`, {
    headers: { origin }, data: { answers: {} },
  });
  expect(submitted.status()).toBe(200);
  return { examVersionId: purchase.examVersionId as string };
}
