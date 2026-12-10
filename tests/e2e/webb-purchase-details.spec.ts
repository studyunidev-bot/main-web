import { expect, test } from "@playwright/test";
import { Client } from "pg";
import { config } from "dotenv";
import { expectedWebbE2eDatabaseName } from "./support/database-target";

config({ path: ".env.e2e.local", quiet: true });

const fixtureNote = "Internal product fixture metadata";
const publicDescription = "รายละเอียดแพ็กเกจจากหลังบ้าน";
const tutorName = "ติวเตอร์ของพาร์ทนี้";

test("TGAT uses the family display settings while only the selected prices are added", async ({ page }) => {
  const [settingsResponse, catalogResponse] = await Promise.all([
    page.request.get("/api/webb/catalog/tgat-display"), page.request.get("/api/webb/catalog"),
  ]);
  expect(settingsResponse.ok()).toBeTruthy();
  expect(catalogResponse.ok()).toBeTruthy();
  const { data: settings } = await settingsResponse.json();
  const { data: catalog } = await catalogResponse.json();
  const findSet = (id: string) => catalog.find((entry: any) =>
    entry.examSet.id === id && entry.offer.isPrimary !== false && entry.readiness.purchasable);
  const setA = findSet("tgat-a");
  const setB = findSet("tgat-b");
  test.skip(!settings || !setA || !setB, "Requires configured TGAT display settings and two available sets");

  await page.goto("/webb/products");
  const header = page.locator(".wb-pick-head[role=checkbox]");
  const metrics = header.locator(".wb-pick-head-text > span");
  const price = header.locator(".wb-pick-price");
  const expectedMetrics = `⏱ ${settings.durationMinutes} นาที · 📝 ${settings.questionCount} ข้อ`;
  const money = (amount: number) => `${amount.toLocaleString("th-TH")} บาท`;
  const setAButton = page.getByRole("button", { name: "ชุด A", exact: true });
  await expect(metrics).toHaveText(expectedMetrics);
  await expect(setAButton).toBeDisabled();
  await expect(setAButton).toHaveCSS("background-color", "rgb(255, 255, 255)");
  await header.click();

  await setAButton.click();
  await expect(setAButton).toHaveCSS("background-color", "rgb(0, 0, 0)");
  await expect(metrics).toHaveText(expectedMetrics);
  await expect(price).toHaveText(money(setA.offer.payPrice));
  await page.getByRole("button", { name: "ชุด B", exact: true }).click();
  await expect(metrics).toHaveText(expectedMetrics);
  await expect(price).toHaveText(money(setA.offer.payPrice + setB.offer.payPrice));
  await setAButton.click();
  await expect(metrics).toHaveText(expectedMetrics);
  await expect(price).toHaveText(money(setB.offer.payPrice));
});

test("TGAT Set B keeps its price and remains purchasable with its enabled Parts", async ({ page, playwright, baseURL }) => {
  test.skip(!process.env.WEBB_E2E_DATABASE_NAME, "Requires an isolated local WebB database");
  const target = new URL(process.env.DATABASE_URL!);
  const origin = new URL(baseURL!).origin;
  expect(new URL(origin).hostname).toMatch(/^(localhost|127\.0\.0\.1)$/);
  expect(target.hostname).toMatch(/^(localhost|127\.0\.0\.1)$/);
  expect(target.pathname).toBe(`/${expectedWebbE2eDatabaseName()}`);
  const db = new Client({ connectionString: target.href });
  await db.connect();
  const admin = await playwright.request.newContext({ baseURL });
  const endpoint = '/api/webb/admin/exam-sets/tgat-b/parts';
  let restorePart: string | undefined;
  try {
    await db.query("BEGIN READ ONLY");
    const { rows } = await db.query<{ partId: string; examSetId: string; offerId: string; price: number; payPrice: number | null; disabled: boolean }>(`
      SELECT p.id AS "partId", p."examSetId", o.id AS "offerId", o.price::float AS price, o."payPrice"::float AS "payPrice",
        s.id IS NOT NULL AS disabled
      FROM webb_exam_parts p
      LEFT JOIN webb_system_settings s ON s."settingKey" = 'exam-part-disabled:v1:' || p.id
      JOIN webb_offer_sets b ON b."examSetId" = p."examSetId"
      JOIN webb_offers o ON o.id = b."offerId"
      WHERE p."examSetId" = 'tgat-b' AND p.title = 'ทดสอบ 02' AND o.status = 'ACTIVE'
        AND b."versionBindingStatus" = 'KNOWN' AND (o."requiredParts" ? p.id OR o."requiredParts" ? p.code)
    `);
    expect(rows.length, "TGAT B fixture must include a second Part linked to a paid offer").toBeGreaterThan(0);
    if (!rows[0].disabled) {
      const csrf = await admin.get('/api/auth/csrf');
      await admin.post('/api/auth/callback/credentials', { form: {
        csrfToken: (await csrf.json()).csrfToken,
        email: process.env.WEBB_E2E_ADMIN_USERNAME || process.env.WEBB_E2E_ADMIN_EMAIL || '',
        password: process.env.WEBB_E2E_ADMIN_PASSWORD || '', json: 'true',
      } });
      expect((await admin.get('/api/webb/admin/session')).status()).toBe(200);
      const controls = await admin.get(`${endpoint}?deletion=1`);
      expect(controls.status()).toBe(200);
      const part = (await controls.json()).data.find(({ partId }: { partId: string }) => partId === rows[0].partId);
      expect(part?.enabled).toBe(true);
      const expectedOfferIds = part.dependentOffers.map(({ id }: { id: string }) => id);
      const disabled = await admin.patch(endpoint, { headers: { origin }, data: { partId: rows[0].partId, enabled: false, expectedOfferIds } });
      expect(disabled.status()).toBe(200);
      restorePart = rows[0].partId;
    }

    const [catalogResponse, homeResponse] = await Promise.all([
      page.request.get("/api/webb/catalog"), page.request.get("/api/webb/home-catalog?family=TGAT"),
    ]);
    expect(catalogResponse.ok()).toBeTruthy();
    expect(homeResponse.ok()).toBeTruthy();
    const catalog = (await catalogResponse.json()).data as { examSet: { id: string; parts: { id: string }[] }; offer: { id: string; requiredParts: string[]; price: number; payPrice: number }; readiness: { purchasable: boolean } }[];
    const sets = (await homeResponse.json()).data[0].sets as { id: string; parts: { id: string }[]; packages: { id: string; parts: string[]; saleAvailable: boolean }[] }[];
    for (const row of rows) {
      const set = sets.find((entry) => entry.id === row.examSetId);
      expect(set?.parts.some((part) => part.id === row.partId)).toBe(false);
      const packageRow = set?.packages.find((offer) => offer.id === row.offerId);
      expect(packageRow?.parts).toEqual(["TGAT1 การสื่อสารภาษาอังกฤษ"]);
      expect(packageRow?.saleAvailable).toBe(true);
      const entry = catalog.find((entry) => entry.examSet.id === row.examSetId && entry.offer.id === row.offerId);
      expect(entry?.readiness.purchasable).toBe(true);
      expect(entry?.offer.requiredParts).toHaveLength(1);
      expect(entry?.offer.requiredParts).not.toContain(row.partId);
      expect(entry?.offer.price).toBe(row.price);
      expect(entry?.offer.payPrice).toBe(row.payPrice ?? row.price + Math.ceil(row.price * 0.1));
      expect(catalog.some((entry) => entry.examSet.parts.some((part) => part.id === row.partId))).toBe(false);
    }

    await page.goto("/webb/tgat?family=TGAT&setId=tgat-b");
    await expect(page.getByRole("heading", { name: "TGAT1 การสื่อสารภาษาอังกฤษ" })).toBeVisible();
    await expect(page.getByRole("heading", { name: "ทดสอบ 02", exact: true })).toHaveCount(0);

    await page.goto("/webb/products?setId=tgat-b");
    await expect(page.locator(".wb-pick-head[role=checkbox]")).toBeVisible();
    await expect(page.getByRole("button", { name: "ชุด B", exact: true })).toBeEnabled();
    await page.getByRole("button", { name: /ถัดไป/ }).click();
    const review = page.locator(".wb-order-review");
    await review.getByRole("button", { name: "รายละเอียดข้อสอบ" }).click();
    await expect(review.getByText(/TGAT1 การสื่อสารภาษาอังกฤษ/)).toBeVisible();
    await expect(page.getByText("ทดสอบ 02", { exact: true })).toHaveCount(0);
  } finally {
    try {
      if (restorePart) {
        const restored = await admin.patch(endpoint, { headers: { origin }, data: { partId: restorePart, enabled: true, expectedOfferIds: [] } });
        expect(restored.status()).toBe(200);
      }
    } finally {
      await admin.dispose();
      await db.end();
    }
  }
});

for (const viewport of [{ width: 1440, height: 900 }, { width: 402, height: 874 }]) {
  test(`live purchase details keep the original layout at ${viewport.width}px`, async ({ page }) => {
    await page.setViewportSize(viewport);
    let payPrice = "";
    await page.route("**/api/webb/catalog", async (route) => {
      const response = await route.fetch();
      const body = await response.json();
      const row = body.data.find((entry: any) => entry.examSet.id === "tgat-a" && entry.offer.isPrimary);
      expect(row?.readiness.purchasable).toBe(true);
      payPrice = `${Number(row.offer.payPrice).toLocaleString("th-TH")} บาท`;
      row.product.description = fixtureNote;
      row.offer.description = viewport.width > 500 ? publicDescription : null;
      await route.fulfill({ response, json: body });
    });
    await page.route((url) => url.pathname === "/api/webb/home-catalog" && url.searchParams.get("includeTutors") === "names", async (route) => {
      const response = await route.fetch();
      const body = await response.json();
      const family = body.data.find((entry: any) => entry.code === "TGAT");
      const part = family.sets.find((entry: any) => entry.id === "tgat-a").parts.find((entry: any) => entry.id === "tgat1-part");
      part.tutor = { ...part.tutor, tutor: tutorName };
      await route.fulfill({ response, json: body });
    });
    await page.goto("/webb/products", { waitUntil: "domcontentloaded" });
    await page.locator(".wb-pick-head[role=checkbox]").click();
    await page.getByRole("button", { name: "ชุด A", exact: true }).click();
    const selection = page.getByLabel("รายละเอียดชุดข้อสอบที่เลือก");
    const summary = selection.locator(".wb-pick-detail-entry");
    await expect(summary).toHaveCount(1);
    await expect(summary).toContainText("ชุด A");
    await expect(selection.getByText(publicDescription)).toHaveCount(0);
    await expect(selection.getByText(fixtureNote)).toHaveCount(0);
    await expect(selection.getByText("TGAT1 การสื่อสารภาษาอังกฤษ")).toHaveCount(0);

    await page.getByRole("button", { name: /ถัดไป/ }).click();
    const review = page.locator(".wb-order-review");
    await expect(review.locator(".wb-live-review-amount")).toHaveText(payPrice);
    await expect(review.getByText(/ราคาสินค้า/)).toHaveCount(0);
    await expect(review.getByText(payPrice, { exact: true })).toHaveCount(2);
    const toggle = review.getByRole("button", { name: "รายละเอียดข้อสอบ" });
    await expect(toggle).toHaveAttribute("aria-expanded", "false");
    await expect(review.getByText(publicDescription)).toBeHidden();
    await toggle.click();
    await expect(toggle).toHaveAttribute("aria-expanded", "true");
    const details = toggle.locator("..");
    await expect(details.getByText("ชุดข้อสอบ A")).toBeVisible();
    if (viewport.width > 500) await expect(details.getByText(publicDescription)).toBeVisible();
    await expect(details.getByText(/TGAT1 การสื่อสารภาษาอังกฤษ.*ติวเตอร์ของพาร์ทนี้/)).toBeVisible();
    await expect(review.getByText(fixtureNote)).toHaveCount(0);
    await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth)).toBe(viewport.width);
    if (viewport.width < 500) {
      const back = await page.getByRole("button", { name: "ย้อนกลับ" }).boundingBox();
      const pay = await page.getByRole("link", { name: "เข้าสู่ระบบเพื่อชำระเงิน" }).boundingBox();
      expect(pay!.y).toBeLessThan(back!.y);
    }
    await toggle.click();
    await expect(review.getByText(publicDescription)).toBeHidden();
  });
}
