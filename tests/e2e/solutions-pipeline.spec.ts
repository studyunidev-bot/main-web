import { test, expect } from "@playwright/test";
import * as dotenv from "dotenv";
import * as path from "path";
import { randomUUID } from "node:crypto";

dotenv.config({ path: path.resolve(process.cwd(), ".env.e2e.local") });
dotenv.config({ path: path.resolve(process.cwd(), ".env.local") });

test.describe("Exam Solutions Full Pipeline E2E", () => {
  const baseURL = process.env.WEBB_E2E_BASE_URL || "http://localhost:3003";
  const adminEmail = process.env.WEBB_E2E_ADMIN_USERNAME || process.env.WEBB_E2E_ADMIN_EMAIL || "webb-closeout-owner@example.invalid";
  const adminPassword = process.env.WEBB_E2E_ADMIN_PASSWORD || "0joI1L8tlre_z9cP6X7DdFgcZpEzb7O7";
  const studentUsername = process.env.WEBB_E2E_STUDENT_USERNAME || "webb_closeout_student";
  const studentPassword = process.env.WEBB_E2E_STUDENT_PASSWORD || "90qUPsnU58GaVeAwN3BdHI8zfUN4f_s0";

  test("Step 1 -> 4: Admin checks solutions, student views solutions on /webb/solutions", async ({ playwright, request, page }) => {
    // 1. Admin login
    const csrfRes = await request.get(`${baseURL}/api/auth/csrf`);
    const { csrfToken } = await csrfRes.json();
    const adminLoginRes = await request.post(`${baseURL}/api/auth/callback/credentials`, {
      form: {
        csrfToken,
        email: adminEmail,
        password: adminPassword,
        json: "true",
      },
    });
    expect([200, 302]).toContain(adminLoginRes.status());

    // 2. Student login & check entitlements
    const studentContext = await playwright.request.newContext({ baseURL });
    const studentLoginRes = await studentContext.post("/api/webb/auth/student/login", {
      headers: { origin: baseURL },
      data: { identifier: studentUsername, password: studentPassword },
    });
    expect(studentLoginRes.status()).toBe(200);

    const entRes = await studentContext.get("/api/webb/exam/entitlements");
    expect(entRes.status()).toBe(200);
    const entitlements = (await entRes.json()).data;
    const submittedPurchase = entitlements.find(
      (p: any) => p.attempts?.some((a: any) => a.status === "SUBMITTED" || a.submittedAt) || (p.results && p.results.length > 0)
    );
    expect(submittedPurchase).toBeTruthy();

    const examVersionId = submittedPurchase.examVersionId;
    expect(examVersionId).toBeTruthy();

    // 3. Admin checks solutions for this version
    const existingSolRes = await request.get(`/api/webb/admin/solutions?examVersionId=${examVersionId}`);
    expect(existingSolRes.status()).toBe(200);
    const existingSolutions = (await existingSolRes.json()).data;
    console.log(`Found ${existingSolutions.length} existing admin solutions for version ${examVersionId}`);

    // 4. Student views solutions page in real browser
    // Set student auth cookie for the page
    const storageState = await studentContext.storageState();
    const studentBrowserContext = await page.context();
    await studentBrowserContext.addCookies(storageState.cookies);

    await page.goto(`${baseURL}/webb/solutions`, { waitUntil: "domcontentloaded" });
    await expect(page).toHaveTitle(/เฉลย/);

    // Verify solutions view rendered cleanly without "เฉลยยังไม่พร้อมใช้งาน" error placeholder
    const blockedError = page.locator("text=เฉลยยังไม่พร้อมใช้งาน");
    await expect(blockedError).toHaveCount(0);

    const heading = page.locator("h2:has-text('เฉลยข้อสอบ')");
    await expect(heading).toBeVisible();

    console.log("Exam Solutions pipeline verified successfully: student can access /webb/solutions without blocking errors");
  });

  test("Step 5: Admin Exam Catalog family edit, PDF preview gate, and persisted part creation", async ({ page, request }) => {
    // 1. Admin login
    const csrfRes = await request.get(`${baseURL}/api/auth/csrf`);
    const { csrfToken } = await csrfRes.json();
    await request.post(`${baseURL}/api/auth/callback/credentials`, {
      form: {
        csrfToken,
        email: adminEmail,
        password: adminPassword,
        json: "true",
      },
    });

    const storageState = await request.storageState();
    await page.context().addCookies(storageState.cookies);

    // 2. Visit /webb/admin/exam-catalog
    await page.goto(`${baseURL}/webb/admin/exam-catalog`, { waitUntil: "domcontentloaded" });

    // 3. Open the family detail, then use its current accessible edit action
    const tgatCard = page.locator("button:has-text('TGAT')").first();
    await tgatCard.click();
    const tgatEditBtn = page.getByRole("button", { name: "แก้ไขหน้าบ้าน TGAT" });
    await expect(tgatEditBtn).toBeVisible();

    // Click edit button and verify modal opens
    await tgatEditBtn.click();
    const editModalTitle = page.locator("h2:has-text('แก้ไขข้อมูลหน้าบ้าน · TGAT')");
    await expect(editModalTitle).toBeVisible();

    // Close edit modal
    const closeEditBtn = page.locator("button[title='ปิดหน้าต่าง']");
    await closeEditBtn.click();
    await expect(editModalTitle).toHaveCount(0);

    // 4. The family detail remains open and keeps its existing edit action
    await expect(page.getByRole("heading", { name: "คลังข้อสอบ / TGAT" })).toBeVisible();
    await expect(tgatEditBtn).toBeVisible();

    // 6. Verify persisted catalog rows and its CSV export without assuming a removed create-set control
    await expect(page.locator("tr:has-text('ชุด A')")).toBeVisible();
    const csvDownload = page.waitForEvent("download");
    await page.getByRole("button", { name: "ดาวน์โหลด CSV" }).click();
    expect((await csvDownload).suggestedFilename()).toMatch(/^exam_sets_tgat_.*\.csv$/);

    // 7. Open Set A to manage its persisted parts and offers
    await page.goto("http://localhost:3003/webb/admin/exam-catalog/tgat/tgat-a");
    await page.waitForLoadState("networkidle");

    // Switch to "ข้อสอบและเฉลย" tab
    const contentTabBtn = page.getByRole("button", { name: "ข้อสอบและเฉลย", exact: true });
    await expect(contentTabBtn).toBeVisible();
    await contentTabBtn.click();

    // Click "จัดการ" on TGAT1 - should not throw TypeError
    const managePartBtn = page.locator("tr:has-text('TGAT1') button:has-text('จัดการ')");
    await expect(managePartBtn).toBeVisible();
    await managePartBtn.click();

    // Verify embedded WebBAdminDemo loaded without crash
    const embeddedDemo = page.locator("#catalog-part-modal-title");
    await expect(embeddedDemo).toBeVisible();

    // Close part modal
    const closePartModalBtn = page.locator("button[aria-label='ปิดหน้าต่าง']").first();
    await closePartModalBtn.click();

    // The persisted TGAT1 part is protected by its exam version.
    const tgat1Row = page.getByRole("row").filter({ hasText: "TGAT1 การสื่อสารภาษาอังกฤษ" });
    await expect(tgat1Row.getByRole("switch", { name: /เปิดหรือปิดพาร์ท/ })).toBeVisible();
    await expect(tgat1Row.getByRole("button", { name: "ลบ TGAT1 การสื่อสารภาษาอังกฤษ" })).toHaveCount(0);

    const previewSet = page.getByRole("button", { name: "Preview ข้อสอบชุด A", exact: true });
    await expect(previewSet).toBeVisible();
    const pdfResponsePromise = page.waitForResponse((response) =>
      response.url().includes("/api/webb/exam/artifacts?")
    );
    await previewSet.click();
    const pdfResponse = await pdfResponsePromise;
    expect(pdfResponse.status()).toBe(200);
    expect(pdfResponse.headers()["content-type"]).toContain("application/pdf");
    expect((await pdfResponse.body()).subarray(0, 5).toString()).toBe("%PDF-");
    const preview = page.getByRole("dialog", { name: /Preview/ });
    await expect(preview.locator('[data-exam-section-index="0"] canvas').first()).toBeVisible();
    await preview.getByRole("button", { name: "ถัดไป", exact: true }).click();
    await expect(preview.locator('[data-exam-section-index="1"] canvas').first()).toBeVisible();
    await preview.getByRole("button", { name: "กลับหน้ารายการ", exact: true }).click();
    await expect(preview).toHaveCount(0);

    // Create a uniquely named part and verify it remains after a page reload.
    const addPartBtn = page.locator("button:has-text('สร้างพาร์ท / วิชา')");
    await expect(addPartBtn).toBeVisible();
    await addPartBtn.click();

    const newPartName = `Codex E2E ${Date.now()}`;
    const partNameInput = page.locator("input[placeholder='เช่น พาร์ทการคิดวิเคราะห์']");
    await partNameInput.fill(newPartName);
    const savePartBtn = page.locator("button[type='submit']:has-text('บันทึกข้อมูล')");
    const partsUrl = `${baseURL}/api/webb/admin/exam-sets/tgat-a/parts`;
    const createdResponse = page.waitForResponse((response) => response.url() === partsUrl && response.request().method() === "POST");
    await savePartBtn.click();
    const created = await createdResponse;
    expect(created.status()).toBe(201);
    const partId = (await created.json()).data.id;
    try {
      const newPartDeleteBtn = page.getByRole("button", { name: `ลบ ${newPartName}`, exact: true });
      await expect(newPartDeleteBtn).toBeEnabled();
      await page.reload({ waitUntil: "domcontentloaded" });
      const contentTabAfterReload = page.getByRole("button", { name: "ข้อสอบและเฉลย", exact: true });
      await expect(contentTabAfterReload).toBeVisible();
      await contentTabAfterReload.click();
      await expect(page.getByRole("row").filter({ hasText: newPartName })).toBeVisible();
    } finally {
      const removed = await request.delete(partsUrl, { headers: { origin: baseURL }, data: { partId } });
      expect(removed.status()).toBe(200);
    }

    console.log("Persisted part creation and live PDF artifact preview verified successfully");

  });

  test("Admin Solution deletion removes a persisted Draft and keeps an audit record", async ({ request }) => {
    const csrfRes = await request.get(`${baseURL}/api/auth/csrf`);
    const { csrfToken } = await csrfRes.json();
    const adminLoginRes = await request.post(`${baseURL}/api/auth/callback/credentials`, {
      form: { csrfToken, email: adminEmail, password: adminPassword, json: "true" },
    });
    expect([200, 302]).toContain(adminLoginRes.status());

    const catalog = await request.get(`${baseURL}/api/webb/catalog`);
    expect(catalog.status()).toBe(200);
    const rows = (await catalog.json()).data as { readiness: { purchasable: boolean }; examVersion?: { id: string } }[];
    const examVersionId = rows.find((row) => row.readiness.purchasable && row.examVersion?.id)?.examVersion?.id;
    expect(examVersionId, "a purchasable published version for the deferred solution").toBeTruthy();

    const solutionName = `Codex persisted solution ${Date.now()}`;
    const createRes = await request.post(`${baseURL}/api/webb/admin/solutions`, {
      headers: { origin: baseURL },
      data: { examVersionId, scopeKey: `solution:${randomUUID()}`, deferPublication: true, content: { name: solutionName, kind: "Video", videoUrl: "https://example.invalid/codex-solution" } },
    });
    expect(createRes.status()).toBe(201);
    const createdSolution = (await createRes.json()).data;
    expect(createdSolution.status).toBe("DRAFT");
    const beforeDelete = await request.get(`${baseURL}/api/webb/admin/solutions?examVersionId=${examVersionId}`);
    expect((await beforeDelete.json()).data.some((row: { id: string }) => row.id === createdSolution.id)).toBe(true);

    const deleteRes = await request.delete(`${baseURL}/api/webb/admin/solutions/${createdSolution.id}`, { headers: { origin: baseURL } });
    expect(deleteRes.status()).toBe(200);
    const afterDelete = await request.get(`${baseURL}/api/webb/admin/solutions?examVersionId=${examVersionId}`);
    expect((await afterDelete.json()).data.some((row: { id: string }) => row.id === createdSolution.id)).toBe(false);

    const auditRes = await request.get(`${baseURL}/api/webb/admin/audit?q=${encodeURIComponent(createdSolution.id)}`);
    expect(auditRes.status()).toBe(200);
    expect(JSON.stringify(await auditRes.json())).toContain("ลบ Solution");
  });
});
