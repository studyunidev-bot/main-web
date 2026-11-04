import { test, expect } from "@playwright/test";
import * as dotenv from "dotenv";
import * as path from "path";

dotenv.config({ path: path.resolve(process.cwd(), ".env.e2e.local") });
dotenv.config({ path: path.resolve(process.cwd(), ".env.local") });

test.describe("WEBB Interactive Full Lifecycle Journeys", () => {
  const baseURL = process.env.WEBB_E2E_BASE_URL || "http://localhost:3003";
  const adminEmail = process.env.WEBB_E2E_ADMIN_USERNAME || process.env.WEBB_E2E_ADMIN_EMAIL || "webb-closeout-owner@example.invalid";
  const adminPassword = process.env.WEBB_E2E_ADMIN_PASSWORD || "0joI1L8tlre_z9cP6X7DdFgcZpEzb7O7";
  const studentUsername = process.env.WEBB_E2E_STUDENT_USERNAME || "webb_closeout_student";
  const studentPassword = process.env.WEBB_E2E_STUDENT_PASSWORD || "90qUPsnU58GaVeAwN3BdHI8zfUN4f_s0";

  test("Journey 1: หลังบ้านแก้ไขข้อมูล (Settings) -> หน้าบ้าน Public เปลี่ยนแปลงทันที", async ({ playwright, page }) => {
    const adminContext = await playwright.request.newContext({ baseURL });

    // 1. Admin login
    const csrfRes = await adminContext.get("/api/auth/csrf");
    const { csrfToken } = await csrfRes.json();
    const loginRes = await adminContext.post("/api/auth/callback/credentials", {
      form: { csrfToken, email: adminEmail, password: adminPassword, callbackUrl: baseURL, json: "true" },
    });
    expect(loginRes.status()).toBe(200);

    // 2. Admin update home settings with dynamic timestamp
    const dynamicBenefit = `ข้อสอบจำลอง TCAS อัปเดต ${Date.now()}`;
    const patchRes = await adminContext.patch("/api/webb/admin/settings", {
      headers: { origin: baseURL },
      data: {
        key: "homePage",
        value: {
          studentCover: "/images/webb/hero.webp",
          confidenceCover: "/images/webb/confidence.webp",
          freeTrialCover: "/images/webb/trial.webp",
          tcasMockCover: "/images/webb/tcas.webp",
          benefits: [
            {
              id: "b-live",
              title: dynamicBenefit,
              detail: "ระบบจับเวลาเสมือนห้องสอบจริง",
              image: "/images/webb/blueprint.webp",
            },
          ],
        },
      },
    });
    expect(patchRes.status()).toBe(200);

    // 3. หน้าบ้าน Public ดึงข้อมูลและตรวจสอบว่าแสดงผลตรงกับที่หลังบ้านแก้ไข
    const anonContext = await playwright.request.newContext({ baseURL });
    const publicHomeRes = await anonContext.get("/api/webb/home-settings");
    expect(publicHomeRes.status()).toBe(200);
    const publicHome = await publicHomeRes.json();
    expect(publicHome.data.benefits[0].title).toBe(dynamicBenefit);

    // 4. เปิดดูหน้าบ้านในเบราว์เซอร์
    const pageRes = await page.goto(`${baseURL}/webb`, { waitUntil: "domcontentloaded" });
    expect(pageRes?.status()).toBe(200);
    console.log("Journey 1 ผ่าน: หลังบ้านแก้ไขการตั้งค่า -> หน้าบ้านเปลี่ยนแปลงทันที");
  });

  test("Journey 2: นักเรียนซื้อข้อสอบ -> ทำข้อสอบ -> ส่งตรวจได้คะแนน -> ดูเฉลย (Solutions)", async ({ playwright, page }) => {
    const studentContext = await playwright.request.newContext({ baseURL });

    // 1. Student login
    const loginRes = await studentContext.post("/api/webb/auth/student/login", {
      headers: { origin: baseURL },
      data: { identifier: studentUsername, password: studentPassword },
    });
    expect(loginRes.status()).toBe(200);

    // 2. สั่งซื้อข้อสอบผ่าน Checkout
    const catalogRes = await studentContext.get("/api/webb/catalog");
    const catalog = (await catalogRes.json()).data;
    const item = catalog.find((c: any) => c.readiness.purchasable);
    expect(item).toBeTruthy();

    const orderRes = await studentContext.post("/api/webb/orders", {
      headers: {
        origin: baseURL,
        "idempotency-key": `e2e-order-${Date.now()}`,
      },
      data: {
        items: [{ offerId: item.offer.id, examSetId: item.examSet.id }],
      },
    });
    expect(orderRes.status()).toBe(201);
    const orderData = (await orderRes.json()).data;

    // 3. ชำระเงินผ่าน Payment Simulator
    const payRes = await studentContext.post(`/api/webb/orders/${orderData.id}/pay`, {
      headers: { origin: baseURL },
      data: { outcome: "success" },
    });
    expect(payRes.status()).toBe(200);

    // 4. ตรวจสอบสิทธิ์สอบ (Entitlement)
    const entRes = await studentContext.get("/api/webb/exam/entitlements");
    const entitlements = (await entRes.json()).data;
    const purchase = entitlements.find((p: any) => p.orderId === orderData.id);
    expect(purchase).toBeTruthy();

    // 5. เริ่มทำข้อสอบ
    const attemptRes = await studentContext.post("/api/webb/exam/attempts", {
      headers: { origin: baseURL },
      data: { purchaseId: purchase.id },
    });
    expect(attemptRes.status()).toBe(201);
    const attemptBody = await attemptRes.json();
    const attemptId = attemptBody.data.attempt.id;
    const questions = attemptBody.data.exam.questions;

    // 6. ส่งคำตอบและส่งตรวจข้อสอบ (Submit)
    const answers: Record<string, string> = {};
    for (const q of questions) {
      // ตอบตัวเลือกแรก
      answers[q.id] = q.choices ? q.choices[0].id : "1";
    }

    const submitRes = await studentContext.post(`/api/webb/exam/attempts/${attemptId}/submit`, {
      headers: { origin: baseURL },
      data: { answers },
    });
    expect(submitRes.status()).toBe(200);
    const submitResult = await submitRes.json();
    expect(submitResult.ok).toBe(true);
    expect(typeof submitResult.data.totalScore).toBe("number");
    console.log(`ตรวจข้อสอบสำเร็จ: ได้คะแนน ${submitResult.data.totalScore}/${submitResult.data.maxScore}`);

    // 7. นักเรียนดูเฉลย (Solutions)
    const solRes = await studentContext.get(`/api/webb/student/solutions?purchaseId=${purchase.id}`);
    expect(solRes.status()).toBe(200);
    const solBody = await solRes.json();
    expect(solBody.ok).toBe(true);

    // 8. เปิดหน้าจอเฉลยในเบราว์เซอร์
    await page.goto(`${baseURL}/webb/solutions`, { waitUntil: "domcontentloaded" });
    await expect(page).toHaveTitle(/เฉลย/);
    console.log("Journey 2 ผ่าน: ซื้อข้อสอบ -> ทำข้อสอบ -> ส่งตรวจได้คะแนน -> เปิดดูเฉลยสำเร็จ");
  });

  test("Journey 3: นักเรียนแจ้งปัญหา/ขอสอบใหม่ (Requests) -> หน้าหลังบ้านตรวจรายการ", async ({ playwright }) => {
    const studentContext = await playwright.request.newContext({ baseURL });

    // 1. Student login
    await studentContext.post("/api/webb/auth/student/login", {
      headers: { origin: baseURL },
      data: { identifier: studentUsername, password: studentPassword },
    });

    // 2. นักเรียนดูรายการคำร้องที่มี
    const reqRes = await studentContext.get("/api/webb/student/requests");
    expect(reqRes.status()).toBe(200);
    const reqBody = await reqRes.json();
    expect(reqBody.ok).toBe(true);

    // 3. Admin เข้าดูหน้ารายการ Approvals หลังบ้าน
    const adminContext = await playwright.request.newContext({ baseURL });
    const csrfRes = await adminContext.get("/api/auth/csrf");
    const { csrfToken } = await csrfRes.json();
    await adminContext.post("/api/auth/callback/credentials", {
      form: { csrfToken, email: adminEmail, password: adminPassword, callbackUrl: baseURL, json: "true" },
    });

    const approvalsRes = await adminContext.get("/api/webb/admin/approvals?page=1&limit=10");
    expect(approvalsRes.status()).toBe(200);
    const approvalsBody = await approvalsRes.json();
    expect(approvalsBody.ok).toBe(true);
    expect(approvalsBody.pagination).toBeTruthy();
    console.log("Journey 3 ผ่าน: หน้าบ้านระบบคำร้องเชื่อมต่อกับหลังบ้าน Approvals");
  });

  test("Journey 4: รายงานหลังบ้าน (Dashboard, Results & Orders CSV Export)", async ({ playwright, page }) => {
    const adminContext = await playwright.request.newContext({ baseURL });
    const csrfRes = await adminContext.get("/api/auth/csrf");
    const { csrfToken } = await csrfRes.json();
    await adminContext.post("/api/auth/callback/credentials", {
      form: { csrfToken, email: adminEmail, password: adminPassword, callbackUrl: baseURL, json: "true" },
    });

    // 1. ดูรายงาน Dashboard หลังบ้าน
    const dashRes = await adminContext.get("/api/webb/admin/dashboard");
    expect(dashRes.status()).toBe(200);
    const dashBody = await dashRes.json();
    expect(dashBody.ok).toBe(true);

    // 2. ดูรายงาน Results สรุปผลสอบ
    const resultsRes = await adminContext.get("/api/webb/admin/results");
    expect(resultsRes.status()).toBe(200);
    const resultsBody = await resultsRes.json();
    expect(resultsBody.ok).toBe(true);
    expect(resultsBody.report.count).toBeGreaterThan(0);
    console.log(`รายงานผลสอบ: มีผู้ส่งกระดาษคำตอบรวม ${resultsBody.report.count} ชุด`);

    // 3. ตรวจสอบการ Export CSV ข้อมูลคำสั่งซื้อ
    const exportRes = await adminContext.get("/api/webb/admin/orders/export");
    expect(exportRes.status()).toBe(200);
    const csvContent = await exportRes.text();
    expect(csvContent.length).toBeGreaterThan(500);

    // 4. เข้าหน้า Dashboard และ Orders ในเบราว์เซอร์
    await page.goto(`${baseURL}/webb/admin/dashboard`, { waitUntil: "domcontentloaded" });
    await page.goto(`${baseURL}/webb/admin/orders`, { waitUntil: "domcontentloaded" });
    console.log("Journey 4 ผ่าน: รายงานหลังบ้าน Dashboard, Results, และ CSV Export ใช้งานได้สมบูรณ์");
  });
});
