import { test, expect } from "@playwright/test";
import * as dotenv from "dotenv";
import * as path from "node:path";
import { registerFreshStudent } from "./support/register-fresh-student";

dotenv.config({ path: path.resolve(process.cwd(), ".env.e2e.local") });
dotenv.config({ path: path.resolve(process.cwd(), ".env.local") });

test("Student profile edits persist in PostgreSQL and remain after page reload", async ({ page }) => {
  const baseURL = process.env.WEBB_E2E_BASE_URL || "http://localhost:3003";
  const origin = new URL(baseURL).origin;
  const request = page.request;
  const credentials = await registerFreshStudent(request, baseURL);

  const suffix = Date.now().toString(36);
  const profilePatch = {
    firstName: "Persisted Student",
    lastName: `Student${suffix}`,
    phone: "0812345678",
    province: "กรุงเทพมหานคร",
    school: `E2E School ${suffix}`,
    education: "มัธยมศึกษาปีที่ 6",
  };
  const save = await request.patch(`${baseURL}/api/webb/student/profile`, {
    headers: { origin },
    data: profilePatch,
  });
  expect(save.status()).toBe(200);

  const readback = await request.get(`${baseURL}/api/webb/student/profile`);
  expect(readback.status()).toBe(200);
  expect((await readback.json()).data).toMatchObject(profilePatch);

  const avatar = "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 1 1'%3E%3C/svg%3E";
  const saveAvatar = await request.patch(`${baseURL}/api/webb/student/profile`, {
    headers: { origin },
    data: { avatar },
  });
  expect(saveAvatar.status()).toBe(200);
  expect((await saveAvatar.json()).data.avatar).toBe(avatar);

  await page.goto(`${baseURL}/webb/profile`);
  await expect(page.locator('input[name="firstName"]')).toHaveValue(profilePatch.firstName);
  await expect(page.locator('input[name="lastName"]')).toHaveValue(profilePatch.lastName);
  await expect(page.locator(".wb-dashboard-avatar-image").first()).toHaveAttribute("src", avatar);
  await page.reload();
  await expect(page.locator('input[name="firstName"]')).toHaveValue(profilePatch.firstName);
  await expect(page.locator('input[name="lastName"]')).toHaveValue(profilePatch.lastName);
  await expect(page.locator(".wb-dashboard-avatar-image").first()).toHaveAttribute("src", avatar);

  const newPassword = "NewPass!2026";
  await page.locator('input[name="currentPassword"]').fill(credentials.password);
  await page.locator('input[name="newPassword"]').fill(newPassword);
  await page.locator('input[name="confirmPassword"]').fill(newPassword);
  const passwordForm = page.locator("form").filter({ has: page.locator('input[name="currentPassword"]') });
  const passwordResponse = page.waitForResponse((response) => response.url().includes("/api/webb/auth/student/password"));
  await passwordForm.getByRole("button", { name: "บันทึกแก้ไข" }).click();
  expect((await passwordResponse).status()).toBe(200);
  await expect(page.getByRole("status").filter({ hasText: "เปลี่ยนรหัสผ่านสำเร็จ" })).toBeVisible();
  await expect(page.locator(".wb-profile-error")).toHaveCount(0);
  expect((await request.get(`${baseURL}/api/webb/auth/student/session`)).status()).toBe(200);

  const logout = await request.post(`${baseURL}/api/webb/auth/student/logout`, { headers: { origin } });
  expect(logout.status()).toBe(200);
  const oldPasswordLogin = await request.post(`${baseURL}/api/webb/auth/student/login`, {
    headers: { origin }, data: { identifier: credentials.username, password: credentials.password },
  });
  expect(oldPasswordLogin.status()).toBe(401);
  const newPasswordLogin = await request.post(`${baseURL}/api/webb/auth/student/login`, {
    headers: { origin }, data: { identifier: credentials.username, password: newPassword },
  });
  expect(newPasswordLogin.status()).toBe(200);
  const profileAfterLogin = await request.get(`${baseURL}/api/webb/student/profile`);
  expect((await profileAfterLogin.json()).data).toMatchObject({ ...profilePatch, avatar });
});
