import { expectedWebbE2eDatabaseName } from "./support/database-target";
import { expect, test } from "@playwright/test";
import { parse } from "dotenv";
import { existsSync, readFileSync } from "node:fs";
import { Client } from "pg";
import { registerFreshStudent } from "./support/register-fresh-student";

const env = existsSync(".env.e2e.local") ? parse(readFileSync(".env.e2e.local")) : {};

test("catalog access uses one retry action and keeps bill cancellation on Orders", async ({ request, page, baseURL }) => {
  test.setTimeout(90_000);
  test.skip(!env.DATABASE_URL, "isolated WebB database is not configured");
  const target = new URL(env.DATABASE_URL);
  const origin = new URL(baseURL!).origin;
  expect(["localhost", "127.0.0.1"]).toContain(new URL(origin).hostname);
  expect(["localhost", "127.0.0.1"]).toContain(target.hostname);
  expect(target.pathname).toBe(`/${expectedWebbE2eDatabaseName()}`);
  expect(env.DATABASE_URL).toBe(parse(readFileSync(".env.local")).DATABASE_URL);
  const db = new Client({ connectionString: env.DATABASE_URL });
  await db.connect();
  try {
    await registerFreshStudent(request, origin);
    const catalog = await (await request.get("/api/webb/catalog")).json();
    const offer = catalog.data.find((row: { examSet: { id: string }; readiness: { purchasable: boolean } }) =>
      row.examSet.id === "tgat-a" && row.readiness.purchasable);
    expect(offer).toBeTruthy();
    async function buy() {
      const orderResponse = await request.post("/api/webb/orders", {
        headers: { origin, "idempotency-key": `catalog-access-${Date.now()}` },
        data: { items: [{ offerId: offer.offer.id, examSetId: offer.examSet.id, quote: offer.offer.quote }] },
      });
      expect(orderResponse.status()).toBe(201);
      const { data: order } = await orderResponse.json();
      expect((await request.post(`/api/webb/orders/${order.id}/pay`, {
        headers: { origin }, data: { outcome: "success" },
      })).status()).toBe(200);
      const { data: purchases } = await (await request.get("/api/webb/exam/entitlements")).json();
      return { order, purchase: purchases.find((row: { orderId: string }) => row.orderId === order.id) };
    }
    const { order, purchase } = await buy();
    const start = (purchaseId = purchase.id) => request.post("/api/webb/exam/attempts", {
      headers: { origin }, data: { purchaseId },
    });
    const firstStart = await start();
    expect(firstStart.status()).toBe(201);
    const { data: { attempt: firstAttempt } } = await firstStart.json();
    const submit = (id: string, answers: Record<string, string> = {}) => request.post(`/api/webb/exam/attempts/${id}/submit`, {
      headers: { origin }, data: { answers },
    });
    expect((await submit(firstAttempt.id)).status()).toBe(200);
    // Model a legacy disconnect so the existing Student request intake applies.
    await db.query('update webb_attempts set "completionReason" = $2 where id = $1', [firstAttempt.id, "DISCONNECT"]);
    const requestRetry = () => request.post("/api/webb/student/requests", {
      headers: { origin, "idempotency-key": `catalog-retry-${firstAttempt.id}-${Date.now()}` },
      data: { type: "RETRY", purchaseId: purchase.id, attemptId: firstAttempt.id, reason: "ตรวจสอบเหตุขัดข้องในรอบแรก" },
    });
    const retry = await requestRetry();
    expect(retry.status()).toBe(201);
    const { data: { requestRef: rejectedRef } } = await retry.json();

    const csrf = await page.request.get("/api/auth/csrf");
    const login = await page.request.post("/api/auth/callback/credentials", {
      form: {
        csrfToken: (await csrf.json()).csrfToken,
        email: env.WEBB_E2E_ADMIN_USERNAME || env.WEBB_E2E_ADMIN_EMAIL,
        password: env.WEBB_E2E_ADMIN_PASSWORD,
        callbackUrl: origin,
        json: "true",
      },
    });
    expect(login.ok()).toBe(true);
    expect((await page.request.get("/api/webb/admin/session")).ok()).toBe(true);
    const accessPath = "/webb/admin/exam-catalog/tgat/tgat-a?tab=access";
    await page.goto(accessPath);
    const table = page.getByRole("table", { name: "รายการสิทธิ์ของผู้เข้าสอบ" });
    await expect(table).toBeVisible();
    await expect(page.getByRole("table")).toHaveCount(1);
    await expect(page.getByText("คำร้องและรายการรออนุมัติ", { exact: true })).toHaveCount(0);
    await page.getByRole("textbox", { name: "ค้นหาผู้เข้าสอบหรือเลขบิล" }).fill(order.orderRef);
    const row = table.getByRole("row").filter({ hasText: order.orderRef });
    for (const width of [1440, 390]) {
      await page.setViewportSize({ width, height: 900 });
      await expect(row).toBeVisible();
      await expect.poll(() => table.evaluate((element) => {
        const frame = element.parentElement!;
        return frame.scrollWidth <= frame.clientWidth + 1 && element.getBoundingClientRect().right <= window.innerWidth + 1;
      })).toBe(true);
    }
    await expect(row.getByRole("button", { name: "ให้สอบใหม่", exact: true })).toHaveCount(1);
    await expect(table.getByRole("button", { name: /รอตรวจคำร้อง|ยกเลิกรอบนี้และให้สอบใหม่|ยกเลิกบิล/ })).toHaveCount(0);
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.getByRole("link", { name: "คำร้องทุกชุดสอบ" }).click();
    await page.getByRole("textbox", { name: "ค้นหาผู้เรียน เลขคำร้อง หรือรายการซื้อ" }).fill(rejectedRef);
    const ticket = page.getByRole("row").filter({ hasText: rejectedRef });
    const [rejection] = await Promise.all([
      page.waitForResponse((response) => new URL(response.url()).pathname === "/api/webb/admin/requests" && response.request().method() === "PATCH"),
      ticket.getByRole("button", { name: "ปฏิเสธ", exact: true }).click(),
    ]);
    expect(rejection.status()).toBe(200);
    expect((await db.query('select status from webb_student_requests where "requestRef" = $1', [rejectedRef])).rows[0].status).toBe("REJECTED");
    const secondRetry = await requestRetry();
    expect(secondRetry.status()).toBe(201);
    const { data: { requestRef: approvedRef } } = await secondRetry.json();
    await page.goto(accessPath);
    await page.getByRole("textbox", { name: "ค้นหาผู้เข้าสอบหรือเลขบิล" }).fill(order.orderRef);
    await row.getByRole("button", { name: "ให้สอบใหม่", exact: true }).click();
    await expect(page.getByRole("dialog")).toContainText("ตรวจสอบเหตุขัดข้องในรอบแรก");
    await page.getByRole("dialog").getByRole("button", { name: "ให้สอบใหม่", exact: true }).click();
    await expect(row).toContainText("ยังไม่เริ่มสอบ");
    expect((await db.query('select "requestRef" from webb_student_requests where "attemptId" = $1 and status = $2', [firstAttempt.id, "APPROVED"])).rows)
      .toEqual([{ requestRef: approvedRef }]);

    const secondStart = await start();
    expect(secondStart.status()).toBe(201);
    const { data: { attempt: secondAttempt, exam } } = await secondStart.json();
    expect(secondAttempt.id).not.toBe(firstAttempt.id);
    await page.reload();
    await page.getByRole("textbox", { name: "ค้นหาผู้เข้าสอบหรือเลขบิล" }).fill(order.orderRef);
    await expect(row).toContainText("หมดเวลา");
    await expect(row.getByRole("button", { name: "ให้สอบใหม่", exact: true })).toHaveCount(0);
    const { studentId } = (await db.query('select "studentId" from webb_purchases where id = $1', [purchase.id])).rows[0];
    const resetCase = { studentId, purchaseId: purchase.id, attemptRef: secondAttempt.attemptRef, decision: "reset" };
    const reason = "ยืนยันเหตุขัดข้องจากการตรวจสอบ E2E";
    expect((await page.request.post("/api/webb/admin/approvals/cases", {
      headers: { origin }, data: { ...resetCase, reason },
    })).status()).toBe(409);
    const answers = { [exam.questions[0].id]: "1" };
    expect((await submit(secondAttempt.id, answers)).status()).toBe(200);
    expect((await db.query('select "answersJson" from webb_attempts where id = $1', [secondAttempt.id])).rows[0].answersJson)
      .toEqual(answers);
    await page.reload();
    await page.getByRole("textbox", { name: "ค้นหาผู้เข้าสอบหรือเลขบิล" }).fill(order.orderRef);
    await row.getByRole("button", { name: "ให้สอบใหม่", exact: true }).click();
    await page.getByRole("dialog").getByPlaceholder("ระบุเหตุผลที่ให้สอบใหม่").fill(reason);
    await page.getByRole("dialog").getByRole("button", { name: "บันทึก" }).click();
    await expect(row).toContainText("ยังไม่เริ่มสอบ");
    expect((await db.query('select status, "answersJson", "deadlineAt" from webb_attempts where id = $1', [secondAttempt.id])).rows[0])
      .toEqual({ status: "cancelled", answersJson: {}, deadlineAt: null });
    expect((await page.request.post("/api/webb/admin/approvals/cases", {
      headers: { origin }, data: { ...resetCase, reason },
    })).status()).toBe(409);
    expect((await db.query('select reason from webb_student_requests where "attemptId" = $1 and status = $2', [secondAttempt.id, "APPROVED"])).rows)
      .toEqual([{ reason }]);
    const thirdStart = await start();
    expect(thirdStart.status()).toBe(201);
    const { data: { attempt: thirdAttempt } } = await thirdStart.json();
    expect(thirdAttempt.id).not.toBe(secondAttempt.id);
    const thirdRuntime = await (await request.get(`/api/webb/exam/attempts/${thirdAttempt.id}`)).json();
    expect(thirdRuntime.data.answers).toEqual({});
    expect(thirdAttempt.durationSeconds).toBe(secondAttempt.durationSeconds);

    await page.goto("/webb/admin/orders");
    await page.getByPlaceholder("ค้นหาผู้เรียน เลขคำสั่งซื้อ หรือชุดสอบ").fill(order.orderRef);
    await page.getByRole("row").filter({ hasText: order.orderRef }).getByRole("button", { name: "ยกเลิกบิล", exact: true }).click();
    await expect(page.getByRole("dialog")).toContainText(order.orderRef);
    const [cancellation] = await Promise.all([
      page.waitForResponse((response) => new URL(response.url()).pathname === "/api/webb/admin/orders" && response.request().method() === "PATCH"),
      page.getByRole("dialog").getByRole("button", { name: "บังคับยกเลิกบิล" }).click(),
    ]);
    expect(cancellation.status()).toBe(200);
    await page.goto(accessPath);
    await page.getByRole("textbox", { name: "ค้นหาผู้เข้าสอบหรือเลขบิล" }).fill(order.orderRef);
    await expect(row).toContainText("ยกเลิกบิลแล้ว");
    const orders = await (await request.get("/api/webb/orders")).json();
    expect(orders.data.find((item: { id: string }) => item.id === order.id).status).toBe("CANCELLED");
    expect((await db.query("select status from webb_attempts where id = $1", [thirdAttempt.id])).rows[0].status).toBe("interrupted");
    const entitlements = await (await request.get("/api/webb/exam/entitlements")).json();
    expect(entitlements.data.some((row: { id: string }) => row.id === purchase.id)).toBe(false);

    const { order: newOrder, purchase: newPurchase } = await buy();
    const newStart = await start(newPurchase.id);
    expect(newStart.status()).toBe(201);
    const { data: { attempt: newAttempt } } = await newStart.json();
    expect((await submit(newAttempt.id)).status()).toBe(200);
    await page.reload();
    await page.getByRole("textbox", { name: "ค้นหาผู้เข้าสอบหรือเลขบิล" }).fill(newOrder.orderRef);
    const newRow = table.getByRole("row").filter({ hasText: newOrder.orderRef });
    await newRow.getByRole("button", { name: "ถอนสิทธิ์สอบ" }).click();
    await page.getByRole("dialog").getByPlaceholder("ระบุเหตุผลที่ถอนสิทธิ์").fill("ยืนยันการถอนเฉพาะสิทธิ์สอบ");
    await page.getByRole("dialog").getByRole("button", { name: "บันทึก" }).click();
    await expect(newRow).toContainText("ถูกเพิกถอน");
    expect((await db.query("select status from webb_orders where id = $1", [newOrder.id])).rows[0].status).toBe("PAID");
    expect((await db.query('select "purchaseId" from webb_purchase_revocations where "purchaseId" = $1', [newPurchase.id])).rowCount).toBe(1);
    await page.goto("/webb/admin/approvals");
    await expect(page.getByRole("heading", { name: "คำร้องและรายการรออนุมัติ" })).toBeVisible();
  } finally {
    await db.end();
  }
});
