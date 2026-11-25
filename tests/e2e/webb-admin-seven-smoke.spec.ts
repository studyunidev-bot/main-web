import { test, expect } from "@playwright/test";
import * as dotenv from "dotenv";
import * as path from "path";

dotenv.config({ path: path.resolve(process.cwd(), ".env.e2e.local") });
dotenv.config({ path: path.resolve(process.cwd(), ".env.local") });

const baseURL = process.env.WEBB_E2E_BASE_URL || "http://localhost:3003";
const email = process.env.WEBB_E2E_ADMIN_USERNAME || process.env.WEBB_E2E_ADMIN_EMAIL || "";
const password = process.env.WEBB_E2E_ADMIN_PASSWORD || "";

test("Webb admin central set settings, staff and audit screens render", async ({ page }) => {
  test.skip(!email || !password, "Admin test credentials are not configured");
  const csrf = await page.request.get(`${baseURL}/api/auth/csrf`);
  expect(csrf.ok()).toBeTruthy();
  const { csrfToken } = await csrf.json();
  const login = await page.request.post(`${baseURL}/api/auth/callback/credentials`, {
    form: { csrfToken, email, password, json: "true" },
  });
  expect([200, 302]).toContain(login.status());

  await page.goto(`${baseURL}/webb/admin/approvals`);
  const approvalsResponse = await page.request.get(`${baseURL}/api/webb/admin/approvals?page=1&limit=10`);
  expect(approvalsResponse.status()).toBe(200);
  const approvalsPayload = await approvalsResponse.json();
  expect(approvalsPayload.ok).toBe(true);
  expect(Array.isArray(approvalsPayload.data)).toBe(true);
  await expect(page.locator("tbody tr")).toHaveCount(approvalsPayload.data.length);
  if (approvalsPayload.data.length > 0) {
    await expect(page.getByText(approvalsPayload.data[0].student, { exact: true })).toBeVisible();
  }
  await expect(page.getByText("TKT-2570-0001")).toHaveCount(0);

  const catalog = await page.request.get(`${baseURL}/api/webb/admin/catalog`);
  expect(catalog.status()).toBe(200);
  const catalogBody = await catalog.json();
  expect(catalogBody.ok).toBe(true);
  const setA = catalogBody.data.examSets.find((set: { name: string }) => set.name === "A");
  expect(setA).toBeTruthy();
  expect(setA).toHaveProperty("durationMinutes");
  const badDuration = await page.request.patch(`${baseURL}/api/webb/admin/exam-sets/${setA.id}`, {
    headers: { origin: baseURL },
    data: { durationMinutes: 0 },
  });
  expect(badDuration.status()).toBe(400);
  const badStaff = await page.request.post(`${baseURL}/api/webb/admin/staff`, {
    headers: { origin: baseURL },
    data: { fullName: "ทดสอบ", email: "invalid", password: "short", roleId: "invalid" },
  });
  expect(badStaff.status()).toBe(400);
  const badSale = await page.request.patch(`${baseURL}/api/webb/admin/offers/invalid/status`, {
    headers: { origin: baseURL }, data: { status: "UNKNOWN" },
  });
  expect(badSale.status()).toBe(400);
  const openOffer = catalogBody.data.products.find((product: { status: string; offerId?: string }) => product.status === "เปิดขาย" && product.offerId);
  if (openOffer) {
    const sameSale = await page.request.patch(`${baseURL}/api/webb/admin/offers/${openOffer.offerId}/status`, {
      headers: { origin: baseURL }, data: { status: "ACTIVE" },
    });
    expect(sameSale.status()).toBe(200);
  }

  await page.goto(`${baseURL}/webb/admin/exam-catalog/tgat/tgat-a?tab=content`);
  await expect(page.getByRole("heading", { name: /การตั้งค่ากลางของชุด A/ })).toBeVisible();
  await expect(page.getByLabel("เวลาสอบรวม")).toBeVisible();
  await expect(page.getByText("สินค้าและแพ็กเกตของชุด A")).toHaveCount(0);
  await expect(page.getByRole("button", { name: "สร้างพาร์ท / วิชา" })).toHaveCount(1);
  await page.getByRole("button", { name: "จัดการ", exact: true }).first().click();
  const answerButtons = ["เพิ่มเฉลยรายข้อ", "ลบทั้งหมด"];
  const positions = await Promise.all(answerButtons.map(async (name) => {
    const button = page.getByRole("button", { name });
    await expect(button).toBeVisible();
    return (await button.boundingBox())?.y;
  }));
  expect(positions.every((y) => typeof y === "number" && Math.abs(y - positions[0]!) < 5)).toBe(true);

  await page.goto(`${baseURL}/webb/admin/admins`);
  await expect(page.getByRole("button", { name: "เพิ่มบัญชี" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "สิทธิ์ตามบทบาท" })).toBeVisible();

  await page.goto(`${baseURL}/webb/admin/audit`);
  await expect(page.getByRole("heading", { name: "ประวัติการดำเนินการ" })).toBeVisible();
  await expect(page.getByText("เหตุการณ์ตามตัวกรอง")).toBeVisible();

  await page.goto(`${baseURL}/webb/admin/students`);
  await page.getByRole("button", { name: /เพิ่มผู้เรียน/ }).first().click();
  await page.getByLabel("เลขประจำตัวประชาชน 13 หลัก").fill("abc123456789012345");
  await expect(page.getByLabel("เลขประจำตัวประชาชน 13 หลัก")).toHaveValue("1234567890123");
  await page.getByLabel("ชื่อ", { exact: true }).fill("สมชาย123");
  await expect(page.getByLabel("ชื่อ", { exact: true })).toHaveValue("สมชาย");
  await page.getByLabel("เบอร์โทรศัพท์").fill("08abc123456789");
  await expect(page.getByLabel("เบอร์โทรศัพท์")).toHaveValue("0812345678");
});

test("WebB Admin Live solutions show the empty backend state without demo fixtures", async ({ page }) => {
  test.skip(!email || !password, "Admin test credentials are not configured");
  const csrf = await page.request.get(`${baseURL}/api/auth/csrf`);
  const { csrfToken } = await csrf.json();
  const login = await page.request.post(`${baseURL}/api/auth/callback/credentials`, {
    form: { csrfToken, email, password, json: "true" },
  });
  expect([200, 302]).toContain(login.status());

  const missingSolutionDelete = await page.request.delete(`${baseURL}/api/webb/admin/solutions/missing-solution-id`, {
    headers: { origin: baseURL },
  });
  expect(missingSolutionDelete.status()).toBe(404);

  const solutionRequest = page.waitForResponse((response) =>
    response.url().includes("/api/webb/admin/solutions?") && response.request().method() === "GET",
    { timeout: 15000 },
  );
  await page.goto(`${baseURL}/webb/admin/exam-management?tab=solutions&family=tgat&set=tgat-a`);
  await expect(page.getByText("สื่อเฉลยสำหรับผู้เรียน")).toBeVisible();
  const solutionsResponse = await solutionRequest;
  expect(solutionsResponse.status()).toBe(200);
  const solutionsPayload = await solutionsResponse.json();
  expect(solutionsPayload.ok).toBe(true);
  expect(Array.isArray(solutionsPayload.data)).toBe(true);
  if (solutionsPayload.data.length > 0) {
    const content = solutionsPayload.data[0].content ?? {};
    const name = String(content.name || `เฉลยข้อ ${content.questionNumber || ""}`);
    await expect(page.getByText(name, { exact: true })).toBeVisible();
  } else {
    await expect(page.getByText("ยังไม่มีสื่อเฉลยของชุดนี้")).toBeVisible();
  }
  await expect(page.getByText("tgat1-set-04.pdf", { exact: true })).toHaveCount(0);
});
