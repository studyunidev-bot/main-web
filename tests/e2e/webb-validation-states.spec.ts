import { expect, test } from "@playwright/test";
import { randomBytes, randomInt } from "node:crypto";

test("account creation shows field errors and clears them on correction", async ({ page }) => {
  await page.goto("/webb/register");
  const username = page.getByPlaceholder("ตั้งชื่อผู้ใช้");
  const citizenId = page.getByPlaceholder("เลขบัตรประชาชน 13 หลัก");
  const password = page.getByPlaceholder("อย่างน้อย 8 ตัวอักษร");
  const confirmation = page.getByPlaceholder("กรอกรหัสผ่านอีกครั้ง");
  await expect(username).toBeVisible();
  await expect(username).not.toHaveAttribute("aria-invalid", "true");
  await page.getByRole("button", { name: "ถัดไป", exact: true }).click();
  await expect(username).toHaveAttribute("aria-invalid", "true");
  await expect(username).toHaveCSS("border-color", "rgb(184, 63, 63)");
  await expect(citizenId).toHaveAccessibleDescription("เลขบัตรประชาชนต้องมี 13 หลัก");
  await expect(password).toHaveAccessibleDescription("รหัสผ่านต้องมีอย่างน้อย 8 ตัวอักษร");
  await username.fill("validation_test");
  await expect(username).not.toHaveAttribute("aria-invalid", "true");
  await password.fill("test-password");
  await confirmation.fill("different-password");
  await expect(confirmation).toHaveAccessibleDescription("รหัสผ่านและยืนยันรหัสผ่านไม่ตรงกัน");
});

test("personal information explains invalid touched fields and still blocks progression", async ({ page }) => {
  await page.goto("/webb/register?step=2");
  const phone = page.getByPlaceholder("เบอร์โทรศัพท์");
  const email = page.getByPlaceholder("อีเมลสำหรับรับแจ้งเตือน");
  const province = page.locator("#webb-registration-province");
  await expect(phone).toBeVisible();
  await expect(phone).not.toHaveAttribute("aria-invalid", "true");
  await phone.fill("012");
  await email.fill("invalid");
  await province.focus();
  await page.getByPlaceholder("พิมพ์ชื่อโรงเรียน").focus();
  await expect(phone).toHaveAccessibleDescription("เบอร์โทรศัพท์ต้องเป็นตัวเลข 10 หลัก");
  await expect(email).toHaveAccessibleDescription("รูปแบบอีเมลไม่ถูกต้อง");
  await expect(province).toHaveAccessibleErrorMessage("กรุณาเลือกจังหวัด");
  await expect(page.getByRole("button", { name: "ถัดไป", exact: true })).toBeDisabled();
});

test("corrected registration fields still go through live validation and require consent", async ({ page }) => {
  await page.goto("/webb/register");
  await page.getByPlaceholder("ตั้งชื่อผู้ใช้").fill(`validation_${Date.now()}`);
  await page.getByPlaceholder("เลขบัตรประชาชน 13 หลัก").fill("0000000000000");
  await page.getByPlaceholder("อย่างน้อย 8 ตัวอักษร").fill("test-password");
  await page.getByPlaceholder("กรอกรหัสผ่านอีกครั้ง").fill("test-password");
  const next = page.getByRole("button", { name: "ถัดไป", exact: true });
  const accountValidation = page.waitForResponse((response) => response.url().endsWith("/api/webb/auth/student/register/validate-username"));
  await next.click();
  expect((await accountValidation).status()).toBe(200);
  await page.getByPlaceholder("ชื่อ", { exact: true }).fill("ทดสอบ");
  await page.getByPlaceholder("นามสกุล", { exact: true }).fill("ตรวจสอบ");
  await page.getByPlaceholder("เบอร์โทรศัพท์").fill("0000000000");
  await page.getByPlaceholder("อีเมลสำหรับรับแจ้งเตือน").fill(`webb-ui-${Date.now()}@example.test`);
  const province = page.locator("#webb-registration-province");
  await province.fill("กรุงเทพมหานคร");
  await page.getByRole("option", { name: "กรุงเทพมหานคร", exact: true }).click();
  await page.getByPlaceholder("พิมพ์ชื่อโรงเรียน").fill("โรงเรียนทดสอบ");
  await page.locator("#webb-registration-education").click();
  await page.getByRole("option", { name: "มัธยมศึกษาปีที่ 4", exact: true }).click();
  const profileValidation = page.waitForResponse((response) => response.url().endsWith("/api/webb/auth/student/register/validate"));
  await next.click();
  expect((await profileValidation).status()).toBe(200);
  const consent = page.getByRole("dialog", { name: "ข้อกำหนดการสมัครและใช้งาน" });
  await expect(consent).toBeVisible();
  await expect(consent.getByRole("heading")).toHaveCSS("font-size", "26px");
  await expect(consent.locator("canvas").first()).toBeVisible();
  await expect(consent.getByRole("button", { name: "ยอมรับและสมัคร" })).toBeDisabled();
});

test("registration validation and saving both require the same profile fields", async ({ request, baseURL }) => {
  expect(baseURL).toBeTruthy();
  const headers = { origin: new URL(baseURL!).origin };
  const unique = randomBytes(8).toString("hex");
  const data = {
    username: `validation_${unique}`,
    password: "test-password",
    citizenId: `9${Date.now().toString().slice(-8)}${randomInt(1000, 10000)}`,
    firstName: "ทดสอบ",
    lastName: "ตรวจสอบ",
    email: `${unique}@example.test`,
    phone: "0000000000",
    education: "มัธยมศึกษาปีที่ 4",
    province: "กรุงเทพมหานคร",
    school: " ",
    termsAccepted: true,
  };
  for (const path of ["/api/webb/auth/student/register/validate", "/api/webb/auth/student/register"]) {
    const response = await request.post(path, { headers, data });
    expect(response.status()).toBe(400);
  }
});

test("sign-in shows local errors and a generic invalid credentials response", async ({ page }) => {
  await page.goto("/webb/login");
  const username = page.getByPlaceholder("ชื่อผู้ใช้");
  const password = page.getByPlaceholder("รหัสผ่าน", { exact: true });
  const submit = page.getByRole("button", { name: "เข้าสู่ระบบ", exact: true });
  await expect(username).toBeVisible();
  await submit.click();
  await expect(username).toHaveAccessibleDescription("กรุณากรอกชื่อผู้ใช้");
  await expect(password).toHaveAccessibleDescription("กรุณากรอกรหัสผ่าน");
  await username.fill(`missing_validation_${Date.now()}`);
  await password.fill("invalid-password");
  const login = page.waitForResponse((response) => response.url().endsWith("/api/webb/auth/student/login") && response.request().method() === "POST");
  await submit.click();
  expect((await login).status()).toBe(401);
  await expect(username).toHaveAccessibleDescription("ชื่อผู้ใช้หรือรหัสผ่านไม่ถูกต้อง");
  await expect(password).toHaveAccessibleDescription("ชื่อผู้ใช้หรือรหัสผ่านไม่ถูกต้อง");
  await password.fill("another-password");
  await expect(username).not.toHaveAttribute("aria-invalid", "true");
});

test("subject selection explains a missing selection before showing order review", async ({ page }) => {
  await page.goto("/webb/products");
  const next = page.getByRole("button", { name: "ถัดไป" });
  const subjects = page.getByRole("group", { name: "ชุดข้อสอบ" });
  await expect(page.getByText("เลือกได้มากกว่า 1 วิชา", { exact: false })).toBeVisible();
  await next.click();
  await expect(subjects).toHaveAccessibleDescription("กรุณาเลือกวิชาและชุดข้อสอบอย่างน้อย 1 ชุด");
  await expect(page.getByRole("heading", { name: "เลือกซื้อข้อสอบเพิ่ม" })).toBeVisible();
  await subjects.getByRole("checkbox").click();
  await subjects.locator(".wb-pick-pill:enabled").first().click();
  await expect(subjects).not.toHaveAttribute("aria-describedby");
  await next.click();
  await expect(page.getByRole("heading", { name: "ตรวจสอบความถูกต้องและยอดชำระ" })).toBeVisible();
});
