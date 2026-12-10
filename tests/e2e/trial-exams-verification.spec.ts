import { expectedWebbE2eDatabaseName } from "./support/database-target";
import { test, expect } from "@playwright/test";
import * as dotenv from "dotenv";
import * as path from "path";
import { getTrialDisplayTitle } from "../../src/components/webb/trial-display-title";

dotenv.config({ path: path.resolve(process.cwd(), ".env.e2e.local") });
dotenv.config({ path: path.resolve(process.cwd(), ".env.local") });

test.describe("Trial Exams Verification E2E", () => {
  const baseURL = process.env.WEBB_E2E_BASE_URL || "http://localhost:3003";
  const adminEmail = process.env.WEBB_E2E_ADMIN_USERNAME || "webb-closeout-owner@example.invalid";
  const adminPassword = process.env.WEBB_E2E_ADMIN_PASSWORD || "0joI1L8tlre_z9cP6X7DdFgcZpEzb7O7";

  test("1. Admin can manage and preview trial exams at /webb/admin/trial-exams", async ({ playwright, page }) => {
    const catalog = await page.request.get(`${baseURL}/api/webb/exam/trial/catalog`);
    expect(catalog.ok()).toBeTruthy();
    const offering = (await catalog.json()).data.find((row: { set: string; examPdfUrl: string }) => row.set === "ชุดทดลอง 2" && row.examPdfUrl);
    expect(offering, "A published trial PDF fixture is required").toBeTruthy();
    const trialName = getTrialDisplayTitle(offering.title, offering.set);
    // 1. Authenticate Admin via NextAuth credentials API
    const adminContext = await playwright.request.newContext({ baseURL });
    const csrfRes = await adminContext.get("/api/auth/csrf");
    expect(csrfRes.status()).toBe(200);
    const { csrfToken } = await csrfRes.json();
    const loginRes = await adminContext.post("/api/auth/callback/credentials", {
      form: {
        csrfToken,
        email: adminEmail,
        password: adminPassword,
        json: "true",
      },
    });
    expect([200, 302]).toContain(loginRes.status());

    // 2. Set admin cookies on browser page
    const storageState = await adminContext.storageState();
    await page.context().addCookies(storageState.cookies);

    // 3. Navigate to /webb/admin/trial-exams
    await page.goto(`${baseURL}/webb/admin/trial-exams`, { waitUntil: "domcontentloaded" });
    await expect(page).toHaveTitle(/ชุดทดลอง/);

    // Select an authored PDF set before opening the exam-room Preview.
    await page.getByRole("row").getByRole("button", { name: `แก้ไข ${trialName}`, exact: true }).click();
    await expect(page.getByRole("button", { name: "บันทึกทั้งหมด", exact: true })).toBeEnabled();
    await expect(page.getByRole("button", { name: "บันทึกการตั้งค่า", exact: true })).toHaveCount(0);
    await expect(page.getByRole("button", { name: "บันทึกเฉลย", exact: true })).toHaveCount(0);
    await expect(page.getByRole("button", { name: "บันทึก PDF", exact: true })).toHaveCount(0);
    await expect(page.getByRole("button", { name: "บันทึกชื่อ", exact: true })).toHaveCount(0);
    const nameField = page.getByRole("textbox", { name: "ชื่อชุดทดลอง", exact: true });
    await expect(nameField).toHaveValue(trialName);
    await expect(page.getByRole("button", { name: "← กลับรายการ" })).toHaveCount(0);
    await expect(page.getByText(/^ชุดทดลอง\s*·\s*Revision/)).toHaveCount(0);
    await expect(page.getByText("ทดลองฟรี", { exact: true })).toHaveCount(0);
    const settingsFields = [
      nameField,
      page.getByRole("spinbutton", { name: "จำนวนข้อ", exact: true }),
      page.getByRole("spinbutton", { name: "เริ่มเลขข้อสอบที่", exact: true }),
      page.getByRole("combobox", { name: "จำนวนตัวเลือกของพาร์ท", exact: true }),
      page.getByRole("spinbutton", { name: "คะแนนเต็ม", exact: true }),
    ];
    await Promise.all(settingsFields.map((field) => expect(field).toBeVisible()));
    const boxes = await Promise.all(settingsFields.map((field) => field.boundingBox()));
    const fieldCenters = boxes.map((box) => box!.y + box!.height / 2);
    expect(Math.max(...fieldCenters) - Math.min(...fieldCenters)).toBeLessThan(5);
    const answerTable = page.getByRole("region", { name: "ตารางเฉลยรายข้อ" });
    await expect(answerTable.getByRole("row").nth(1)).toBeVisible();
    await expect(answerTable.getByRole("columnheader", { name: "ข้อ", exact: true })).toBeVisible();
    await expect(answerTable.getByText("TGAT1-READING", { exact: true })).toHaveCount(0);
    const previewBtn = page.getByRole("button", { name: /Preview ข้อสอบ/ }).first();
    await expect(previewBtn).toBeVisible();
    await previewBtn.click();
    const previewDialog = page.getByRole("dialog", { name: /Preview ข้อสอบ/ });
    await expect(previewDialog).toBeVisible();
    await expect(previewDialog.locator("canvas").first()).toBeVisible({ timeout: 20_000 });
  });

  test("2. Front-end student can take the trial exam 100% end-to-end", async ({ page }) => {
    // 1. Visit homepage
    await page.goto(`${baseURL}/webb`, { waitUntil: "domcontentloaded" });
    const trialLink = page.locator("a:has-text('ทดลองระบบสอบ')").first();
    await expect(trialLink).toBeVisible();
    await trialLink.click();

    // 2. Rules page
    await page.waitForURL("**/webb/rules**", { timeout: 10000 });
    await expect(page).toHaveTitle(/กติกา/);
    const examType = page.locator(".wb-rules-facts article").filter({ hasText: "ประเภทข้อสอบ" }).locator("b");
    await expect(examType).toHaveText("ปรนัย 4-5 ตัวเลือก");
    const startBtn = page.locator("button:has-text('เริ่มทำข้อสอบ')");
    await expect(startBtn).toBeVisible();
    await startBtn.click();

    // 3. Confirm modal
    const confirmStartBtn = page.locator("button:has-text('รับทราบเริ่มทำข้อสอบ'), button:has-text('รับทราบ ทำข้อสอบต่อ')");
    await expect(confirmStartBtn.first()).toBeVisible();
    await confirmStartBtn.first().click();

    // 4. Exam room
    await page.waitForURL("**/webb/exam**", { timeout: 10000 });
    await expect(page).toHaveTitle(/ห้องสอบจำลอง/);

    // Verify PDF viewer is present with real PDF (no fallback unavailable error)
    const unavailableNotice = page.locator(".wb-purchased-exam-unavailable");
    await expect(unavailableNotice).toHaveCount(0);

    const pdfViewer = page.locator(".wb-pdf-viewer, .wb-purchased-exam-document");
    await expect(pdfViewer.first()).toBeVisible({ timeout: 10000 });
    console.log("PDF viewer loaded in front-end trial exam room");

    // Verify answer paper
    const answerPaper = page.locator(".wb-answer-panel");
    await expect(answerPaper).toBeVisible();

    const choiceBtn = page.locator("button[aria-label*='ตัวเลือก']").first();
    await expect(choiceBtn).toBeVisible();
    await choiceBtn.click();
    console.log("Selected choice in answer paper");

    // Verify answered counter updated
    const answeredCount = page.locator(".wb-answer-panel-header em");
    await expect(answeredCount).toHaveText("1");

    // 5. Submit exam
    const submitBtn = page.locator("button:has-text('ส่งคำตอบ')");
    await expect(submitBtn).toBeVisible();
    await submitBtn.click();

    const confirmSubmitBtn = page.locator("button:has-text('ยืนยันส่งคำตอบ'), button:has-text('ยืนยันการส่งข้อสอบ'), button:has-text('ส่งข้อสอบ')");
    await expect(confirmSubmitBtn.first()).toBeVisible();
    await confirmSubmitBtn.first().click();

    // 6. Verify redirected back to /webb
    await page.waitForURL("**/webb**", { timeout: 10000 });
    console.log("Trial exam submitted and successfully returned to /webb");
  });

  test("Admin renames a trial from its details and guests can resume with the new display name", async ({ page, browser }) => {
    const origin = new URL(baseURL).origin;
    expect(new URL(baseURL).hostname).toMatch(/^(localhost|127\.0\.0\.1)$/);
    const database = new URL(process.env.DATABASE_URL!);
    expect(database.hostname).toMatch(/^(localhost|127\.0\.0\.1)$/);
    expect(database.pathname).toBe(`/${expectedWebbE2eDatabaseName()}`);

    const guest = await browser.newPage();
    const catalog = await guest.request.get(`${baseURL}/api/webb/exam/trial/catalog`);
    expect(catalog.ok()).toBeTruthy();
    const offering = (await catalog.json()).data.find((row: { set: string }) => row.set === "ชุดทดลอง 2");
    expect(offering).toBeTruthy();
    const currentName = getTrialDisplayTitle(offering.title, offering.set);
    const renameUrl = `${baseURL}/api/webb/admin/trial-exams/${offering.offerId}`;
    const name = `ชุดทดลองแก้ไข ${Date.now()}`;
    const listUrl = `${baseURL}/webb/admin/trial-exams`;
    const attemptUrl = `${baseURL}/api/webb/exam/trial/attempts`;
    const attemptInput = { headers: { origin }, data: { product: offering.productId, set: offering.set } };
    let renamed = false;
    try {
      const { csrfToken } = await (await page.request.get(`${baseURL}/api/auth/csrf`)).json();
      await page.request.post(`${baseURL}/api/auth/callback/credentials`, {
        form: { csrfToken, email: adminEmail, password: adminPassword, json: "true" },
      });
      await page.goto(listUrl, { waitUntil: "domcontentloaded" });
      await page.getByRole("row").getByRole("button", { name: `แก้ไข ${currentName}`, exact: true }).click();
      const nameField = page.getByRole("textbox", { name: "ชื่อชุดทดลอง", exact: true });
      await expect(nameField).toHaveValue(currentName);
      let contentWrites = 0;
      page.on("request", (request) => {
        if (request.method() === "POST" && request.url().endsWith(`/exam-sets/${offering.setId}/content-save`)) contentWrites += 1;
      });

      const anonymous = await guest.request.patch(renameUrl, { headers: { origin }, data: { name } });
      expect(anonymous.status()).toBe(401);
      const invalid = await page.request.patch(renameUrl, { headers: { origin }, data: { name: "   " } });
      expect(invalid.status()).toBe(400);
      const started = await guest.request.post(attemptUrl, attemptInput);
      expect(started.status()).toBe(201);
      const { attempt } = (await started.json()).data;

      await nameField.fill(name);
      const saved = page.waitForResponse((res) => res.request().method() === "PATCH" && res.url() === renameUrl);
      await page.getByRole("button", { name: "บันทึกทั้งหมด", exact: true }).click();
      renamed = (await saved).ok();
      expect(renamed).toBeTruthy();
      await expect(nameField).toHaveValue(name);
      await page.reload({ waitUntil: "domcontentloaded" });
      await expect(nameField).toHaveValue(name);
      expect(contentWrites).toBe(0);
      await page.getByRole("link", { name: "จัดการทดลองสอบ", exact: true }).click();
      await expect(page.getByRole("row").filter({ hasText: name })).toBeVisible();

      const params = new URLSearchParams({ product: offering.productId, set: offering.set, type: "trial" });
      const { data: offerings } = await (await guest.request.get(`${baseURL}/api/webb/exam/trial/catalog`)).json();
      const updated = offerings.find((row: { offerId: string }) => row.offerId === offering.offerId);
      expect(updated).toMatchObject({ title: name, set: offering.set });
      await guest.goto(`${baseURL}/webb/rules?${params}`, { waitUntil: "domcontentloaded" });
      await expect(guest.getByRole("heading", { name: updated.displayTitle || name, exact: true })).toBeVisible();
      const resumed = await guest.request.post(attemptUrl, attemptInput);
      expect(resumed.status()).toBe(200);
      expect((await resumed.json()).data.attempt.id).toBe(attempt.id);
      await guest.goto(`${baseURL}/webb/exam?${params}`, { waitUntil: "domcontentloaded" });
      await expect(guest.locator(".wb-answer-header-person strong")).toHaveText(updated.displayTitle || name);
      await expect(guest.locator(".wb-answer-instruction b")).toHaveText(name);
      await expect(guest.locator(".wb-answer-instruction small")).toContainText("ตัวเลือก");
    } finally {
      if (renamed) {
        const restored = await page.request.patch(renameUrl, { headers: { origin }, data: { name: offering.title } });
        expect(restored.ok()).toBeTruthy();
      }
      await guest.context().close();
    }
  });
});
