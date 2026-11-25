import { test, expect, type APIRequestContext, type Page } from "@playwright/test";
import * as dotenv from "dotenv";
import * as path from "node:path";

dotenv.config({ path: path.resolve(process.cwd(), ".env.e2e.local") });
dotenv.config({ path: path.resolve(process.cwd(), ".env.local") });

const baseURL = process.env.WEBB_E2E_BASE_URL || "http://localhost:3003";
const email = process.env.WEBB_E2E_ADMIN_USERNAME || process.env.WEBB_E2E_ADMIN_EMAIL || "";
const password = process.env.WEBB_E2E_ADMIN_PASSWORD || "";

async function loginAdmin(request: APIRequestContext, page: Page) {
  const csrf = await request.get(`${baseURL}/api/auth/csrf`);
  const { csrfToken } = await csrf.json();
  const login = await request.post(`${baseURL}/api/auth/callback/credentials`, {
    form: { csrfToken, email, password, json: "true" },
  });
  expect([200, 302]).toContain(login.status());
  await page.context().addCookies((await request.storageState()).cookies);
}

test("WebB login starts with empty credentials and opens the email OTP form", async ({ page }) => {
  await page.goto(`${baseURL}/webb/login`);
  await expect(page.getByLabel("ชื่อผู้ใช้")).toHaveValue("");
  await expect(page.locator('input[name="password"]')).toHaveValue("");
  await page.getByRole("button", { name: "ลืมรหัสผ่าน?" }).click();
  await expect(page.getByLabel("อีเมลนักเรียน")).toBeVisible();
  await expect(page.getByRole("button", { name: "ส่ง OTP ทางอีเมล" })).toBeDisabled();
  await page.getByRole("button", { name: "กลับเข้าสู่ระบบ" }).click();
  await expect(page.getByLabel("ชื่อผู้ใช้")).toBeVisible();
});

test("Admin Exam Versions accepts persisted bindings and rejects mismatched persisted IDs without 503", async ({ request, page }) => {
  test.skip(!email || !password, "Admin test credentials are not configured");
  await loginAdmin(request, page);
  const catalogResponse = await request.get(`${baseURL}/api/webb/admin/catalog`);
  expect(catalogResponse.status()).toBe(200);
  const catalog = (await catalogResponse.json()).data as {
    products: { id: string }[];
    examSets: { id: string; productId?: string; name: string }[];
  };
  const boundSet = catalog.examSets.find((set) => set.productId && catalog.products.some((product) => product.id === set.productId));
  expect(boundSet?.productId).toBeTruthy();
  const valid = await request.get(`${baseURL}/api/webb/admin/exam-versions?${new URLSearchParams({ examSetId: boundSet!.id, productId: boundSet!.productId! })}`);
  expect(valid.status()).toBe(200);
  expect(Array.isArray((await valid.json()).invalidVersions)).toBe(true);

  const unboundProducts = catalog.products.filter((product) => product.id !== boundSet!.productId);
  let mismatchedStatus: number | undefined;
  for (const product of unboundProducts) {
    const mismatched = await request.get(`${baseURL}/api/webb/admin/exam-versions?${new URLSearchParams({ examSetId: boundSet!.id, productId: product.id })}`);
    if (mismatched.status() === 409) {
      mismatchedStatus = mismatched.status();
      break;
    }
    expect(mismatched.status()).not.toBe(503);
  }
  expect(mismatchedStatus, "expected a persisted Product with no relationship to this Exam Set").toBe(409);

  const versionResponses: { url: string; status: number }[] = [];
  page.on("response", (response) => {
    if (response.url().includes("/api/webb/admin/exam-versions?")) {
      versionResponses.push({ url: response.url(), status: response.status() });
    }
  });
  await page.goto(`${baseURL}/webb/admin/solutions?product=${encodeURIComponent(boundSet!.productId!)}&set=${encodeURIComponent(boundSet!.id)}`);
  await expect(page.getByRole("heading", { name: "สื่อเฉลยสำหรับผู้เรียน" })).toBeVisible();
  await expect.poll(() => versionResponses.length).toBeGreaterThan(0);
  expect(versionResponses.every((item) => item.status === 200)).toBe(true);
  // The Admin screen normalizes persisted IDs to the catalog's canonical product/set codes.
  expect(versionResponses.every((item) => item.status === 200)).toBe(true);
});

test("Live Admin lists show API errors separately from a real empty response", async ({ request, page }) => {
  test.skip(!email || !password, "Admin test credentials are not configured");
  await loginAdmin(request, page);
  await page.route("**/api/webb/admin/requests?**", (route) => route.fulfill({
    status: 503,
    contentType: "application/json",
    body: JSON.stringify({ ok: false, error: "test API outage" }),
  }));
  await page.goto(`${baseURL}/webb/admin/approvals`);
  await expect(page.getByText("test API outage", { exact: true })).toBeVisible();
  await expect(page.getByText("ยังไม่มีคำร้องขอสอบใหม่จากผู้เรียน")).toHaveCount(0);

  const catalog = await request.get(`${baseURL}/api/webb/admin/catalog`);
  const data = (await catalog.json()).data as { products: { id: string }[]; examSets: { id: string; productId?: string }[] };
  const boundSet = data.examSets.find((set) => set.productId && data.products.some((product) => product.id === set.productId));
  expect(boundSet?.productId).toBeTruthy();
  await page.route("**/api/webb/admin/exam-versions?**", (route) => route.fulfill({
    status: 503,
    contentType: "application/json",
    body: JSON.stringify({ ok: false, error: "test version outage" }),
  }));
  await page.goto(`${baseURL}/webb/admin/solutions?product=${encodeURIComponent(boundSet!.productId!)}&set=${encodeURIComponent(boundSet!.id)}`);
  await expect(page.getByText("test version outage", { exact: true })).toBeVisible();
  await expect(page.getByText("ยังไม่มีสื่อเฉลยของชุดนี้")).toHaveCount(0);

  await page.route("**/api/webb/admin/catalog", (route) => route.fulfill({
    status: 503, contentType: "application/json", body: JSON.stringify({ ok: false, error: "test catalog outage" }),
  }));
  await page.goto(`${baseURL}/webb/admin/exam-catalog/tgat/${encodeURIComponent(boundSet!.id)}`);
  await expect(page.getByRole("alert").filter({ hasText: "โหลดข้อมูลคลังข้อสอบไม่สำเร็จ" })).toBeVisible();
  await expect(page.getByText("TGAT · ชุด A", { exact: true })).toHaveCount(0);
});
