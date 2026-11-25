import { expect, test } from "@playwright/test";
import { parse } from "dotenv";
import { readFileSync } from "node:fs";
import { registerFreshStudent } from "./support/register-fresh-student";

test("saved WebB company, contact links and uploaded logo reach the public shell", async ({ page, request, baseURL, playwright }) => {
  const databaseName = process.env.WEBB_E2E_DATABASE_NAME;
  test.skip(!databaseName || !/^webb_e2e_[a-z0-9_]+$/.test(databaseName), "Requires a disposable WebB E2E database");
  const localDatabaseUrl = parse(readFileSync(".env.local")).DATABASE_URL;
  const database = new URL(localDatabaseUrl);
  expect(["localhost", "127.0.0.1"]).toContain(database.hostname);
  expect(database.pathname).toBe(`/${databaseName}`);
  expect(process.env.DATABASE_URL).toBe(localDatabaseUrl);

  const origin = new URL(baseURL!).origin;
  const settingsPath = "/api/webb/admin/settings";
  const publicSettingsPath = "/api/webb/social-settings";
  const admin = await playwright.request.newContext({ baseURL });
  const companyName = "บริษัท ทดสอบการตั้งค่า WebB จำกัด";
  const companyDescription = "ข้อความแนะนำบริษัทจากหลังบ้าน";
  const uploadedLogo = page.locator(".wb-brand-uploaded");

  try {
    expect((await request.get(settingsPath)).status()).toBe(401);
    const { csrfToken } = await (await admin.get("/api/auth/csrf")).json();
    await admin.post("/api/auth/callback/credentials", {
      form: {
        csrfToken,
        email: process.env.WEBB_E2E_ADMIN_USERNAME || "",
        password: process.env.WEBB_E2E_ADMIN_PASSWORD || "",
        callbackUrl: origin,
        json: "true",
      },
    });
    const initialResponse = await admin.get(settingsPath);
    expect(initialResponse.status()).toBe(200);
    const { data: initial } = await initialResponse.json();
    const mutation = { key: "branding", value: { companyName, companyDescription, logo: "" } };
    expect((await request.patch(settingsPath, { headers: { origin }, data: mutation })).status()).toBe(401);
    expect((await admin.patch(settingsPath, {
      headers: { origin },
      data: { ...mutation, value: { ...mutation.value, logo: "data:image/svg+xml,<svg/>" } },
    })).status()).toBe(400);

    await page.context().addCookies((await admin.storageState()).cookies);
    await page.goto("/webb/admin/settings");
    await page.getByLabel("ชื่อบริษัทใน Footer", { exact: true }).fill(companyName);
    await page.getByLabel("ข้อความแนะนำบริษัทใน Footer").fill(companyDescription);
    await page.getByLabel("โลโก้ Navbar และ Footer", { exact: true }).setInputFiles("public/images/webb/login-left.png");
    await expect(page.getByRole("img", { name: "โลโก้ Navbar และ Footer" })).toBeVisible();
    await page.getByRole("button", { name: "บันทึกข้อมูลบริษัทและโลโก้" }).click();
    await expect(page.getByText("บันทึกข้อมูลบริษัทและโลโก้สำเร็จ", { exact: true }).first()).toBeVisible();
    await page.reload();
    await expect(page.getByLabel("ชื่อบริษัทใน Footer", { exact: true })).toHaveValue(companyName);
    await expect(page.getByRole("img", { name: "โลโก้ Navbar และ Footer" })).toBeVisible();

    const publicSettings = await (await request.get(publicSettingsPath)).json();
    expect(publicSettings.branding).toMatchObject({ companyName, companyDescription, logo: expect.stringMatching(/^data:image\/webp;base64,/) });
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/webb");
    await expect(uploadedLogo).toHaveCount(2);
    await expect(uploadedLogo.first()).toHaveAttribute("src", publicSettings.branding.logo);
    await expect(uploadedLogo.last()).toHaveAttribute("src", publicSettings.branding.logo);
    await expect.poll(() => uploadedLogo.evaluateAll((images) => images.every((image) => (image as HTMLImageElement).naturalWidth > 0))).toBe(true);
    await expect(page.locator(".wb-footer-company")).toContainText(companyDescription);
    await expect(page.locator(".wb-footer-bottom")).toContainText(companyName);
    const footer = page.locator("#footer");
    const { supportEmail, lineId, lineUrl, facebookUrl, facebookName } = publicSettings.data;
    expect(supportEmail && lineId && facebookUrl).toBeTruthy();
    await expect(footer.getByRole("link", { name: supportEmail, exact: true })).toHaveAttribute("href", `mailto:${supportEmail}`);
    await expect(footer.getByRole("link", { name: lineId, exact: true })).toHaveAttribute("href", lineUrl || `https://line.me/R/ti/p/${encodeURIComponent(lineId)}`);
    await expect(footer.getByRole("link", { name: facebookName || facebookUrl, exact: true })).toHaveAttribute("href", facebookUrl);

    await registerFreshStudent(request, origin);
    await page.context().addCookies((await request.storageState()).cookies);
    await page.goto("/webb/student");
    await expect(page.locator(".wb-header .wb-brand-uploaded")).toHaveAttribute("src", publicSettings.branding.logo);
    await expect(page.locator("#footer .wb-brand-uploaded")).toHaveAttribute("src", publicSettings.branding.logo);

    await page.goto("/webb/admin/settings");
    await page.getByRole("button", { name: "ใช้โลโก้เดิม" }).click();
    await page.getByRole("button", { name: "บันทึกข้อมูลบริษัทและโลโก้" }).click();
    await expect(page.getByText("บันทึกข้อมูลบริษัทและโลโก้สำเร็จ", { exact: true }).first()).toBeVisible();
    await page.goto("/webb");
    await expect(page.locator(".wb-footer-company")).toContainText(companyDescription);
    await expect(uploadedLogo).toHaveCount(0);
    await expect(page.locator(".wb-header .wb-brand-symbol")).toBeVisible();
    expect((await (await request.get(publicSettingsPath)).json()).data).toEqual(initial.social);
  } finally {
    await admin.dispose();
  }
});
