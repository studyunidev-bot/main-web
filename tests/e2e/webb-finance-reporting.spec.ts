import { expect, test } from "@playwright/test";
import { readFileSync } from "node:fs";
import { parse } from "dotenv";

test("read-only Admin can browse Finance and Audit and export the filtered ledger", async ({ page, baseURL }) => {
  expect(new URL(baseURL!).hostname).toMatch(/^(localhost|127\.0\.0\.1)$/);
  const env = parse(readFileSync(".env.e2e.local"));
  const csrf = await page.request.get("/api/auth/csrf");
  await page.request.post("/api/auth/callback/credentials", { form: {
    csrfToken: (await csrf.json()).csrfToken,
    email: env.WEBB_E2E_ADMIN_USERNAME || env.WEBB_E2E_ADMIN_EMAIL,
    password: env.WEBB_E2E_ADMIN_PASSWORD,
    json: "true",
  } });
  expect((await page.request.get("/api/webb/admin/session")).status()).toBe(200);
  // Exercise the UI with a custom read-only role while keeping live API responses.
  await page.route("**/api/webb/admin/session", (route) => route.fulfill({ json: {
    ok: true,
    role: "ผู้ดูแล WebB",
    roleKey: "webb-admin",
    permissions: { finance: { view: true }, audit: { view: true } },
  } }));

  const loaded = page.waitForResponse((response) => {
    const url = new URL(response.url());
    return url.pathname === "/api/webb/admin/orders" && url.searchParams.has("from") && url.searchParams.get("page") === "1";
  });
  await page.goto("/webb/admin/finance");
  const { data, pagination } = await (await loaded).json();
  expect(pagination.total).toBeGreaterThan(50);
  await expect(page.getByText("ยอดชำระ Demo แสดงแยกจากรายได้", { exact: true })).toBeVisible();
  const ledger = page.getByRole("region", { name: "ตารางรายการรายงานการเงิน" });
  await expect(ledger).toContainText(`1–10 จาก ${pagination.total.toLocaleString("th-TH")}`);
  await expect(ledger.getByRole("row").nth(1)).toContainText(data[0].ref);
  await expect(page.getByRole("button", { name: "ดาวน์โหลด CSV", exact: true })).toHaveCount(1);

  const next = page.waitForResponse((response) => {
    const url = new URL(response.url());
    return url.pathname === "/api/webb/admin/orders" && url.searchParams.get("page") === "2";
  });
  await ledger.getByRole("button", { name: "ไปหน้าถัดไป", exact: true }).click();
  const secondPage = (await (await next).json()).data;
  expect(secondPage).toHaveLength(10);
  const ref = secondPage[0].ref as string;
  await expect(ledger.getByRole("row").nth(1)).toContainText(ref);

  const search = page.waitForResponse((response) => {
    const url = new URL(response.url());
    return url.pathname === "/api/webb/admin/orders" && url.searchParams.get("q") === ref;
  });
  await ledger.getByRole("textbox", { name: "ค้นหาคำสั่งซื้อ ผู้เรียน หรือสินค้า" }).fill(ref);
  expect(new URL((await search).url()).searchParams.get("page")).toBe("1");
  await expect(ledger.getByRole("row")).toHaveCount(2);
  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: "ดาวน์โหลด CSV", exact: true }).click();
  const csv = readFileSync((await (await download).path())!, "utf8");
  expect(csv.includes(ref)).toBe(true);
  expect(csv.trim().split("\r\n")).toHaveLength(2);

  const auditLoaded = page.waitForResponse((response) => new URL(response.url()).pathname === "/api/webb/admin/audit");
  await page.goto("/webb/admin/audit");
  expect((await auditLoaded).ok()).toBe(true);
  await expect(page.getByRole("heading", { name: "ประวัติการดำเนินการ" })).toBeVisible();
  await expect(page.getByRole("textbox", { name: "ค้นหา Audit Log" })).toBeEnabled();
  await expect(page.getByRole("region", { name: "ตาราง Audit Log" })).toBeVisible();
});

test("Finance distinguishes cancelled payments without counting them in Dashboard sales", async ({ request, baseURL }) => {
  expect(new URL(baseURL!).hostname).toMatch(/^(localhost|127\.0\.0\.1)$/);
  const env = parse(readFileSync(".env.e2e.local"));
  const csrf = await request.get("/api/auth/csrf");
  await request.post("/api/auth/callback/credentials", { form: {
    csrfToken: (await csrf.json()).csrfToken,
    email: env.WEBB_E2E_ADMIN_USERNAME || env.WEBB_E2E_ADMIN_EMAIL,
    password: env.WEBB_E2E_ADMIN_PASSWORD,
    json: "true",
  } });
  const [finance, dashboard] = await Promise.all([
    request.get("/api/webb/admin/finance"), request.get("/api/webb/admin/dashboard"),
  ]);
  expect(finance.ok()).toBeTruthy();
  expect(dashboard.ok()).toBeTruthy();
  const { data } = await finance.json();
  const { data: overview } = await dashboard.json();
  expect(data.lifecycle).toMatchObject({
    cancelledAfterPayment: { count: expect.any(Number), amount: expect.any(Number) },
    cancelledWithoutPaymentRecord: { count: expect.any(Number), amount: expect.any(Number) },
    refunded: { count: expect.any(Number), amount: expect.any(Number) },
    refundPendingSettlement: { count: expect.any(Number), amount: expect.any(Number) },
    simulatedPaid: { count: expect.any(Number), amount: expect.any(Number) },
  });
  expect(data.lifecycle.cancelledAfterPayment.count + data.lifecycle.cancelledWithoutPaymentRecord.count).toBe(data.states.CANCELLED?.count ?? 0);
  expect(data.states.PAID?.chargedAmount ?? 0).toBe(overview.report.current.metrics.gmv);
});
