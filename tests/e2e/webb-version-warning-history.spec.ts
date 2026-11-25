import { expect, test } from "@playwright/test";
import { config } from "dotenv";

config({ path: ".env.e2e.local" });
config({ path: ".env.local" });

test("the answer editor hides past integrity failures and explains a failed current version", async ({ page, baseURL }) => {
  const email = process.env.WEBB_E2E_ADMIN_USERNAME;
  const password = process.env.WEBB_E2E_ADMIN_PASSWORD;
  test.skip(!email || !password, "Requires WebB E2E admin credentials");

  const csrf = await page.request.get("/api/auth/csrf");
  expect(csrf.ok()).toBe(true);
  await page.request.post("/api/auth/callback/credentials", {
    form: { csrfToken: (await csrf.json()).csrfToken, email: email!, password: password!, json: "true" },
  });
  expect((await page.request.get("/api/webb/admin/session")).ok()).toBe(true);

  let active = false;
  await page.route("**/api/webb/admin/exam-versions?**", async (route) => {
    const response = await route.fetch();
    if (!response.ok()) return route.fulfill({ response });
    const body = await response.json();
    await route.fulfill({ response, json: {
      ...body,
      invalidVersions: [{ id: "history-warning-fixture", revision: 7, reason: "PDF ต้นฉบับหาย", isActive: active }],
    } });
  });

  const openEditor = async () => {
    await page.goto(`${baseURL}/webb/admin/exam-catalog/tgat/tgat-a?tab=content`);
    await page.getByRole("row").filter({ hasText: "TGAT1 การสื่อสารภาษาอังกฤษ" })
      .getByRole("button", { name: "จัดการ", exact: true }).click({ timeout: 45_000 });
  };
  await openEditor();
  const history = page.locator("details").filter({ hasText: "ประวัติเวอร์ชันที่ตรวจสอบไม่ผ่าน" });
  await expect(history).toHaveCount(0);
  await expect(page.getByRole("alert").filter({ hasText: "history-warning-fixture" })).toHaveCount(0);
  await expect(page.getByText("PDF ต้นฉบับหาย", { exact: false })).toHaveCount(0);

  active = true;
  await openEditor();
  await expect(page.getByRole("alert").filter({ hasText: "เวอร์ชันที่ใช้งานตรวจสอบไม่ผ่าน" })).toContainText("Revision 7");
  await expect(page.getByRole("alert").filter({ hasText: "เวอร์ชันที่ใช้งานตรวจสอบไม่ผ่าน" })).toContainText("PDF ต้นฉบับหาย");
  await expect(history).toHaveCount(0);
  await expect(page.getByRole("alert").filter({ hasText: "history-warning-fixture" })).toHaveCount(0);
});
