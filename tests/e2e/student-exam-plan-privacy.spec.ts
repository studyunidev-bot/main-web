import { expect, test } from "@playwright/test";
import { registerFreshStudent } from "./support/register-fresh-student";

for (const { set, width, height } of [{ set: "A", width: 402, height: 874 }, { set: "B", width: 1440, height: 1000 }]) {
  test(`paid PDF exam uses only authorized plan data for set ${set}`, async ({ page, request, baseURL }) => {
    test.setTimeout(90_000);
    const origin = new URL(baseURL!).origin;
    const catalog = await request.get("/api/webb/catalog");
    expect(catalog.ok()).toBeTruthy();
    const offering = (await catalog.json()).data.find((row: {
      examSet: { id: string }; readiness: { purchasable: boolean }
    }) => row.examSet.id === `tgat-${set.toLowerCase()}` && row.readiness.purchasable);
    test.skip(!offering, "Requires a published TGAT offer in the test database");
    expect((await request.get("/api/webb/exam/plan")).status()).toBe(401);

    await registerFreshStudent(page.request, origin);
    const selected = { offerId: offering.offer.id, examSetId: offering.examSet.id, quote: offering.offer.quote };
    const submitOrder = (quote: string) => page.request.post("/api/webb/orders", {
      headers: { origin, "idempotency-key": crypto.randomUUID() },
      data: { items: [{ ...selected, quote }] },
    });
    if (offering.offer.hasClosedParts) {
      const stale = await submitOrder("0".repeat(64));
      expect(stale.status()).toBe(409);
      expect((await stale.json()).code).toBe("ORDER_PART_SCOPE_CHANGED");
      expect((await (await page.request.get("/api/webb/orders")).json()).data).toEqual([]);
    }
    const order = await submitOrder(offering.offer.quote);
    expect(order.status()).toBe(201);
    const orderData = (await order.json()).data;
    expect(orderData.items[0].requiredPartIds).toEqual([...offering.offer.requiredParts].sort());
    const orderId = orderData.id;
    const pay = await page.request.post(`/api/webb/orders/${orderId}/pay`, { headers: { origin }, data: { outcome: "success" } });
    expect(pay.status(), await pay.text()).toBe(200);
    expect((await pay.json()).purchases[0].requiredPartIds).toEqual([...offering.offer.requiredParts].sort());
    const entitlements = await page.request.get("/api/webb/exam/entitlements");
    expect(entitlements.ok()).toBeTruthy();
    const purchase = (await entitlements.json()).data.find((item: { orderId: string }) => item.orderId === orderId);
    expect(purchase).toBeTruthy();
    expect(purchase).not.toHaveProperty("examSet");
    expect(purchase).not.toHaveProperty("results");
    expect(purchase.examVersion).not.toHaveProperty("parts");
    expect(purchase.examVersion).not.toHaveProperty("manifest");
    expect(purchase.resultId).toBeNull();

    const planPath = `/api/webb/exam/plan?purchaseId=${purchase.id}`;
    expect((await request.get(planPath)).status()).toBe(401);
    const response = await page.request.get(planPath);
    expect(response.ok()).toBeTruthy();
    const plan = (await response.json()).data;
    expect(plan).not.toHaveProperty("answers");
    expect(plan.parts.map((part: { id: string }) => part.id).sort()).toEqual([...offering.offer.requiredParts].sort());
    for (const part of plan.parts) {
      expect(part).not.toHaveProperty("answers");
      expect(part).not.toHaveProperty("metadataSnapshot");
    }
    expect(plan.title).toBe(purchase.subjectTitle);
    expect(plan.questionCount).toBe(purchase.questionCount);
    expect(plan.durationMinutes).toBe(purchase.durationMinutes);

    const pdfRequests: string[] = [];
    page.on("response", (res) => {
      if (res.status() === 200 && res.url().includes("/api/webb/student/exam-artifacts/")) pdfRequests.push(res.url());
    });
    await page.setViewportSize({ width, height });
    const query = new URLSearchParams({ product: purchase.productId, set: purchase.setName, type: "purchased", purchaseId: purchase.id });
    await page.goto(`/webb/rules?${query}`);
    await expect(page.locator(".wb-rules-title")).toHaveText(plan.title);
    await expect(page.locator(".wb-rules-facts")).toContainText(`${plan.questionCount} ข้อ`);
    await page.getByRole("button", { name: "เริ่มทำข้อสอบ", exact: true }).click();
    if (width < 768) await page.getByRole("button", { name: "รับทราบและไปต่อ" }).click();
    await page.getByRole("button", { name: "รับทราบเริ่มทำข้อสอบ" }).click();
    await page.waitForURL("**/webb/exam?**");
    const first = page.locator('[data-exam-section-index="0"] canvas').first();
    await expect(first).toBeVisible({ timeout: 25_000 });
    if (width < 768) {
      const headerHeight = await page.locator(".wb-answer-header").evaluate((node) => node.getBoundingClientRect().height);
      expect(headerHeight).toBeLessThan(65);
    }
    await expect(page.locator("[data-exam-section-index]")).toHaveCount(plan.parts.length);
    if (width >= 768 && plan.parts.length > 1) {
      await page.getByTestId("exam-document-sequence").evaluate((container) => {
        const second = container.querySelector('[data-exam-section-index="1"]')!;
        container.scrollTop += second.getBoundingClientRect().top - container.getBoundingClientRect().top + 10;
      });
      await expect(page.locator('[data-exam-section-index="1"] canvas').first()).toBeVisible({ timeout: 20_000 });
      await expect(page.locator(".wb-answer-panel")).toContainText(plan.parts[1].title);
      expect(new Set(pdfRequests).size).toBe(pdfRequests.length);
    }
    await page.getByRole("button", { name: /^ข้อ .*ตัวเลือก 1$/ }).first().click();
    await page.getByRole("button", { name: "ส่งคำตอบ", exact: true }).click();
    await page.getByRole("button", { name: "ยืนยันส่งคำตอบ" }).click();
    await expect(page).toHaveURL(/view=results&result=/, { timeout: 15_000 });
    const resultId = new URL(page.url()).searchParams.get("result");
    const after = await page.request.get("/api/webb/exam/entitlements");
    const submitted = (await after.json()).data.find((item: { id: string }) => item.id === purchase.id);
    expect(submitted.resultId).toBe(resultId);
    const results = await page.request.get(`/api/webb/student/results?result=${encodeURIComponent(resultId!)}`);
    expect(results.status()).toBe(200);
    const result = (await results.json()).data.find((item: { id: string }) => item.id === resultId);
    expect(result.parts.map((part: { partId: string }) => part.partId).sort()).toEqual([...offering.offer.requiredParts].sort());
  });
}
