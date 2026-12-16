import { randomUUID } from "node:crypto";
import { test, expect } from "@playwright/test";
import { registerFreshStudent } from "./support/register-fresh-student";
import * as dotenv from "dotenv";

dotenv.config({ path: ".env.e2e.local" });
dotenv.config({ path: ".env.local" });

const baseURL = process.env.WEBB_E2E_BASE_URL || "http://localhost:3003";
const origin = new URL(baseURL).origin;
const money = (amount: number) => `${amount.toLocaleString("th-TH")} บาท`;

test.setTimeout(90_000);

test("checkout keeps set details and the student's enrollment card groups paid TGAT sets", async ({ request, page, browser }) => {
  await registerFreshStudent(request, baseURL);
  const catalogResponse = await request.get(`${baseURL}/api/webb/catalog`);
  expect(catalogResponse.ok()).toBeTruthy();
  const catalog = (await catalogResponse.json()).data as Array<{
    offer: { id: string; isPrimary?: boolean; name: string; price: number; payPrice: number; description?: string; requiredParts: string[]; quote: string };
    examSet: { id: string; name: string; familyCode: string; durationMinutes: number; questionCount: number; parts: Array<{ id: string; title: string }> };
    readiness: { purchasable: boolean };
  }>;
  const paidTgat = catalog.filter((row) => row.examSet.familyCode === "TGAT" && row.offer.isPrimary && row.readiness.purchasable);
  const entry = paidTgat.find((row) => row.examSet.id === "tgat-b") ?? paidTgat[0];
  expect(entry, "an isolated paid TGAT primary offer is required").toBeTruthy();
  const { offer, examSet } = entry!;
  const second = paidTgat.find((row) => row.examSet.id !== examSet.id);
  expect(second, "a second paid TGAT set is required").toBeTruthy();
  const parts = examSet.parts.filter((part) => offer.requiredParts.includes(part.id));
  const description = offer.description?.trim();

  await page.context().addCookies((await request.storageState()).cookies);
  await page.goto(`${baseURL}/webb/products`, { waitUntil: "domcontentloaded" });
  await page.locator(".wb-pick-head[role=checkbox]").click();
  await page.getByRole("button", { name: `ชุด ${examSet.name}`, exact: true }).click();
  const selectedDetails = page.getByLabel("รายละเอียดชุดข้อสอบที่เลือก");
  await expect(selectedDetails).toContainText(offer.name);
  await expect(selectedDetails).toContainText(money(offer.payPrice));
  await expect(selectedDetails).toContainText(`ชุด ${examSet.name}`);
  await page.getByRole("button", { name: /ถัดไป/ }).click();
  const review = page.locator(".wb-order-review");
  await expect(review).toContainText(offer.name);
  await expect(review.locator(".wb-live-review-amount")).toHaveText(money(offer.payPrice));
  await expect(review.getByText(/ราคาสินค้า/)).toHaveCount(0);
  await expect(review).toContainText(`${examSet.durationMinutes} นาที`);
  await expect(review).toContainText(`${examSet.questionCount} ข้อ`);
  await review.getByRole("button", { name: "รายละเอียดข้อสอบ" }).click();
  if (description) await expect(review).toContainText(description);
  for (const part of parts) await expect(review).toContainText(part.title);

  const order = await request.post(`${baseURL}/api/webb/orders`, {
    headers: { origin, "idempotency-key": randomUUID() },
    data: { items: [{ offerId: offer.id, examSetId: examSet.id, quote: offer.quote }] },
  });
  expect(order.status()).toBe(201);
  const orderRow = (await order.json()).data;
  expect(orderRow).toMatchObject({ baseAmount: offer.price, chargedAmount: offer.payPrice, items: [{ title: offer.name }] });
  const payment = await request.post(`${baseURL}/api/webb/orders/${orderRow.id}/pay`, { headers: { origin }, data: { outcome: "success" } });
  expect(payment.status()).toBe(200);
  const secondOrder = await request.post(`${baseURL}/api/webb/orders`, {
    headers: { origin, "idempotency-key": randomUUID() },
    data: { items: [{ offerId: second!.offer.id, examSetId: second!.examSet.id, quote: second!.offer.quote }] },
  });
  expect(secondOrder.status()).toBe(201);
  const secondPayment = await request.post(`${baseURL}/api/webb/orders/${(await secondOrder.json()).data.id}/pay`, {
    headers: { origin }, data: { outcome: "success" },
  });
  expect(secondPayment.status()).toBe(200);

  await page.goto(`${baseURL}/webb/student`, { waitUntil: "domcontentloaded" });
  const families = await request.get(`${baseURL}/api/webb/home-catalog?family=TGAT`);
  expect(families.ok()).toBe(true);
  const family = (await families.json()).data.find((row: { code: string }) => row.code === examSet.familyCode);
  expect(family?.name).toBeTruthy();
  const familyName: string = family.name;
  const enrolled = page.locator(".wb-dashboard-enroll-card");
  await expect(enrolled.getByRole("button")).toHaveCount(1);
  await expect(enrolled.getByRole("button")).toHaveText(familyName);

  await page.setViewportSize({ width: 390, height: 844 });
  const mobileEnroll = page.locator(".wb-mobile-enroll-card");
  const enrolledFamily = mobileEnroll.getByRole("button", { name: familyName, exact: true });
  const toggleEnrollments = mobileEnroll.getByRole("button", { name: "ข้อสอบชุดที่สมัครสอบ" });
  await expect(mobileEnroll.locator(".wb-mobile-enroll-pills").getByRole("button")).toHaveCount(1);
  await expect(enrolledFamily).toBeVisible();
  await toggleEnrollments.click();
  await expect(enrolledFamily).toBeHidden();
  await toggleEnrollments.click();
  await enrolledFamily.click();
  await expect(page).toHaveURL(/view=exam/);
  const examTitles = page.locator(".wb-exam-subject-col b");
  await expect(examTitles).toHaveCount(2);
  await expect(examTitles.getByText(offer.name, { exact: true })).toBeVisible();
  await expect(examTitles.getByText(second!.offer.name, { exact: true })).toBeVisible();

  const stranger = await browser.newContext();
  try {
    await registerFreshStudent(stranger.request, baseURL);
    const otherPage = await stranger.newPage();
    await otherPage.goto(`${baseURL}/webb/student`, { waitUntil: "domcontentloaded" });
    const otherCard = otherPage.locator(".wb-dashboard-enroll-card");
    await expect(otherCard).toContainText("ยังไม่มีชุดข้อสอบที่สมัคร");
    expect((await (await stranger.request.get(`${baseURL}/api/webb/exam/entitlements`)).json()).data).toEqual([]);
  } finally {
    await stranger.close();
  }
});

test("set settings provision one package without a package editor or sale side effect", async ({ request, page }) => {
  const username = process.env.WEBB_E2E_ADMIN_USERNAME || process.env.WEBB_E2E_ADMIN_EMAIL;
  const password = process.env.WEBB_E2E_ADMIN_PASSWORD;
  test.skip(!username || !password, "Admin test credentials are not configured");
  const csrf = await request.get(`${baseURL}/api/auth/csrf`);
  expect(csrf.ok()).toBeTruthy();
  const login = await request.post(`${baseURL}/api/auth/callback/credentials`, {
    form: { csrfToken: (await csrf.json()).csrfToken, email: username!, password: password!, json: "true" },
  });
  expect([200, 302]).toContain(login.status());
  const session = await request.get(`${baseURL}/api/webb/admin/session`);
  expect(session.ok()).toBeTruthy();
  const tgatDisplay = await request.get(`${baseURL}/api/webb/catalog/tgat-display`);
  expect(tgatDisplay.ok()).toBeTruthy();
  const { data: tgatSettings } = await tgatDisplay.json();

  const name = `E2E ${randomUUID().slice(0, 8)}`;
  const setResponse = await request.post(`${baseURL}/api/webb/admin/exam-sets`, {
    headers: { origin },
    data: { familyId: "TGAT", name, durationMinutes: 180 },
  });
  expect(setResponse.status()).toBe(201);
  const examSetId = (await setResponse.json()).data.id as string;
  const setUrl = `${baseURL}/api/webb/admin/exam-sets/${examSetId}`;
  try {
    await page.context().addCookies((await request.storageState()).cookies);
    await page.goto(`${baseURL}/webb/admin/exam-catalog/tgat/${examSetId}?tab=offers`, { waitUntil: "domcontentloaded" });
    const centralName = page.getByRole("textbox", { name: "ชื่อแพ็กเกจรวม" });
    await expect(centralName).toBeVisible({ timeout: 20_000 });
    const setDuration = page.getByRole("spinbutton", { name: "เวลาสอบรวม", exact: true });
    await expect(setDuration).toHaveValue(String(tgatSettings?.durationMinutes ?? 180));
    await expect(setDuration).toHaveJSProperty("readOnly", true);
    await expect(page.getByRole("button", { name: "รูปแบบการเปิดใช้" })).toHaveCount(0);
    const packageName = `แพ็กเกจรวม ${name}`;
    await centralName.fill(packageName);
    await page.getByRole("spinbutton", { name: "ราคาชุดสอบ" }).fill("179");
    await page.getByRole("spinbutton", { name: "ยอดชำระชุดสอบ" }).fill("200");
    const savedResponse = page.waitForResponse((response) =>
      response.url() === setUrl && response.request().method() === "PATCH");
    await page.getByRole("button", { name: "บันทึกการตั้งค่าชุด" }).click();
    const saved = await savedResponse;
    expect(saved.status()).toBe(200);
    expect(saved.request().postDataJSON()).not.toHaveProperty("durationMinutes");
    await expect(page.getByText("บันทึกการตั้งค่ากลางของชุดสอบแล้ว")).toBeVisible();
    await page.reload({ waitUntil: "domcontentloaded" });
    await expect(centralName).toHaveValue(packageName, { timeout: 20_000 });
    await expect(page.getByRole("spinbutton", { name: "ราคาชุดสอบ" })).toHaveValue("179");
    await expect(page.getByRole("spinbutton", { name: "ยอดชำระชุดสอบ" })).toHaveValue("200");
    const stored = (await (await request.get(setUrl, { headers: { origin } })).json()).data;
    expect(stored.offers).toHaveLength(1);

    const conflicting = await request.patch(setUrl, {
      headers: { origin },
      data: { package: { offerId: null, name: "stale caller", price: 1, payPrice: 1 } },
    });
    expect(conflicting.status()).toBe(409);
    const publicCatalog = (await (await request.get(`${baseURL}/api/webb/catalog`)).json()).data as Array<{
      examSet: { id: string };
      readiness: { purchasable: boolean };
    }>;
    expect(publicCatalog.some((row) => row.examSet.id === examSetId && row.readiness.purchasable)).toBe(false);
  } finally {
    const cleanup = await request.delete(setUrl, { headers: { origin } });
    expect(cleanup.status()).toBe(200);
  }
});
