import { expect, test } from "@playwright/test";

test.use({ screenshot: "off", trace: "off" });

test("the tester checklist is public and the linked admin pages still require sign-in", async ({ request }) => {
  const response = await request.get("/tester", { maxRedirects: 0 });
  expect(response.status()).toBe(200);
  expect(await response.text()).toContain("ADM-18");

  for (const path of ["/gatpat/admin/dashboard", "/webb/admin/dashboard"]) {
    const admin = await request.get(path, { maxRedirects: 0 });
    expect(admin.status()).toBe(307);
    expect(admin.headers().location).toContain("/auth/sign-in");
  }
  const session = await request.get("/api/webb/admin/session");
  expect(session.status()).toBe(401);
});

test("a guest can use the checklist on desktop and mobile", async ({ page }) => {
  await page.goto("/tester");
  await expect(page).toHaveURL(/\/tester$/);
  await expect(page.getByRole("heading", { name: "เช็กลิสต์สำหรับ Tester" })).toBeVisible();
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", "noindex, nofollow");

  for (const width of [1440, 402]) {
    await page.setViewportSize({ width, height: 850 });
    await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
  }

  await page.getByRole("navigation", { name: "หมวดการทดสอบ" }).getByRole("link", { name: /ห้องสอบจริง/ }).click();
  await expect(page).toHaveURL(/#webb-exams$/);
  const pdfCase = page.getByRole("article", { name: "เอกสารจริง กระดาษคำตอบ และการเลื่อนข้ามพาร์ท" });
  await pdfCase.getByLabel("ผลการตรวจ B-13").selectOption("pass");
  await expect(pdfCase.getByLabel("ผลการตรวจ B-13")).toHaveValue("pass");
  await pdfCase.getByText("หน้าและ API ที่เกี่ยวข้อง").click();
  await expect(pdfCase.getByText("GET /api/webb/pdf-worker", { exact: true })).toBeVisible();
});
