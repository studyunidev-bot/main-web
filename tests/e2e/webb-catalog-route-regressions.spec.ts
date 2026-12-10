import { expectedWebbE2eDatabaseName } from "./support/database-target";
import { test, expect, type APIRequestContext, type Page } from "@playwright/test";
import { Client } from "pg";
import { randomUUID } from "node:crypto";
import * as dotenv from "dotenv";
import * as path from "node:path";

dotenv.config({ path: path.resolve(process.cwd(), ".env.e2e.local") });
dotenv.config({ path: path.resolve(process.cwd(), ".env.local") });

const baseURL = process.env.WEBB_E2E_BASE_URL || "http://localhost:3003";
const adminEmail = process.env.WEBB_E2E_ADMIN_USERNAME || process.env.WEBB_E2E_ADMIN_EMAIL || "";
const adminPassword = process.env.WEBB_E2E_ADMIN_PASSWORD || "";

async function loginAdmin(request: APIRequestContext, page: Page) {
  const csrfResponse = await request.get(`${baseURL}/api/auth/csrf`);
  const { csrfToken } = await csrfResponse.json();
  const loginResponse = await request.post(`${baseURL}/api/auth/callback/credentials`, {
    form: { csrfToken, email: adminEmail, password: adminPassword, json: "true" },
  });
  expect([200, 302]).toContain(loginResponse.status());
  await page.context().addCookies((await request.storageState()).cookies);
}

async function readAdminCatalog(request: APIRequestContext) {
  const response = await request.get(`${baseURL}/api/webb/admin/catalog`);
  expect(response.status()).toBe(200);
  const envelope = await response.json();
  expect(envelope.ok).toBe(true);
  return envelope.data as {
    examSets: Array<{ id: string; productId?: string; parts: Array<{ id: string; examSetId: string; settings: Record<string, unknown> | null }> }>;
  };
}

test("Admin Catalog shows the four main exam families in order", async ({ request, page }) => {
  test.skip(!adminEmail || !adminPassword, "Admin test credentials are not configured");
  await loginAdmin(request, page);
  await page.goto("/webb/admin/exam-catalog");
  const covers = page.getByRole("region", { name: "ประเภทสอบ" }).getByRole("img");
  await expect(covers).toHaveCount(4);
  for (const [index, name] of ["TGAT", "TPAT", "A-Level", "NETSAT"].entries()) {
    await expect(covers.nth(index)).toHaveAttribute("alt", new RegExp(`^รูปปก ${name}(?: |$)`, "i"));
  }
  await covers.first().click();
  await expect(page.getByRole("dialog", { name: /^คลังข้อสอบ \/ TGAT(?: |$)/ })).toBeVisible();
});

test("Admin Catalog route does not fabricate answer 1 for a persisted PDF part without an answer key", async ({ request, page }) => {
  test.skip(!adminEmail || !adminPassword, "Admin test credentials are not configured");
  await loginAdmin(request, page);
  const catalog = await readAdminCatalog(request);
  const candidate = catalog.examSets.flatMap((set) => set.parts.map((part) => ({ set, part })))
    .find(({ part }) => typeof part.settings?.examPdfUrl === "string");
  expect(candidate, "isolated DB must contain a persisted PDF part").toBeTruthy();
  const { set, part } = candidate!;
  const database = new URL(process.env.DATABASE_URL!);
  expect(new URL(baseURL).hostname).toMatch(/^(localhost|127\.0\.0\.1)$/);
  expect(database.hostname).toMatch(/^(localhost|127\.0\.0\.1)$/);
  expect(database.pathname).toBe(`/${expectedWebbE2eDatabaseName()}`);
  const session = await request.get(`${baseURL}/api/auth/session`);
  const userId = (await session.json()).user.id;
  const key = `exam-part-settings:${set.id}:${part.id}`;
  const fixture = { ...part.settings };
  delete fixture.answers;
  const db = new Client({ connectionString: database.href });
  await db.connect();
  try {
    const { rows: [previous] } = await db.query('select value from webb_system_settings where "settingKey" = $1', [key]);
    await db.query(`insert into webb_system_settings (id, "settingKey", value, "updatedById", "updatedAt")
      values ($1, $2, $3, $4, now()) on conflict ("settingKey") do update set value = excluded.value`,
    [randomUUID(), key, JSON.stringify(fixture), userId]);
    try {
      const updated = await readAdminCatalog(request);
      const settings = updated.examSets.find(({ id }) => id === set.id)?.parts.find(({ id }) => id === part.id)?.settings;
      expect(settings?.examPdfUrl).toBe(part.settings?.examPdfUrl);
      expect(settings).not.toHaveProperty("answers");
    } finally {
      if (previous) await db.query('update webb_system_settings set value = $2 where "settingKey" = $1', [key, JSON.stringify(previous.value)]);
      else await db.query('delete from webb_system_settings where "settingKey" = $1', [key]);
    }
  } finally { await db.end(); }
});

test("Admin Catalog offers an availability switch for a protected Part", async ({ request, page }) => {
  test.skip(!adminEmail || !adminPassword, "Admin test credentials are not configured");
  await loginAdmin(request, page);
  await page.goto("/webb/admin/exam-catalog/tgat/tgat-a?tab=content");
  const row = page.getByRole("row").filter({ hasText: /TGAT1/ }).first();
  await expect(row).toBeVisible();
  const methods: string[] = [];
  page.on("request", (entry) => {
    if (new URL(entry.url()).pathname === "/api/webb/admin/exam-sets/tgat-a/parts") methods.push(entry.method());
  });
  await expect(row.getByRole("button", { name: /^ลบ / })).toHaveCount(0);
  const toggle = row.getByRole("switch", { name: /เปิดหรือปิดพาร์ท/ });
  await expect(toggle).toBeChecked();
  await toggle.click();
  const notice = page.getByRole("dialog", { name: "ปิดพาร์ทนี้หรือไม่?" });
  await expect(notice).toContainText("TGAT ความถนัดทั่วไป");
  await notice.getByRole("button", { name: "ยกเลิก", exact: true }).click();
  await expect(notice).toBeHidden();
  await expect(row).toBeVisible();
  await expect(toggle).toBeChecked();
  expect(methods).not.toContain("PATCH");
  expect(methods).not.toContain("DELETE");
});

test("Admin Catalog offers Delete for an unreferenced Part", async ({ request, page }) => {
  test.skip(!adminEmail || !adminPassword, "Admin test credentials are not configured");
  await loginAdmin(request, page);
  await page.goto("/webb/admin/exam-catalog/tpat/tpat2-a?tab=content");
  const row = page.getByRole("row").filter({ hasText: "TPAT2.1 ทัศนศิลป์" });
  await row.getByRole("button", { name: "ลบ TPAT2.1 ทัศนศิลป์", exact: true }).click();
  const confirmation = page.getByRole("dialog", { name: "ลบรายการนี้หรือไม่?" });
  await expect(confirmation.getByRole("button", { name: "ลบรายการ" })).toBeVisible();
  await confirmation.getByRole("button", { name: "ยกเลิก", exact: true }).click();
  await expect(confirmation).toBeHidden();
  await expect(row).toBeVisible();
});

test("Admin Catalog aligns controls for Parts with and without Delete", async ({ request, page }) => {
  test.skip(!adminEmail || !adminPassword, "Admin test credentials are not configured");
  await loginAdmin(request, page);
  const catalog = await readAdminCatalog(request);
  const productId = catalog.examSets.find(({ id, productId }) => id === "tgat-c" && productId)?.productId;
  expect(productId, "TGAT set C needs a bound product").toBeTruthy();
  const path = `${baseURL}/api/webb/admin/exam-sets/tgat-c/parts`;
  const headers = { origin: new URL(baseURL).origin };
  const code = `E2E-${randomUUID()}`;
  const created = await request.post(path, { headers, data: { productId, code, title: code } });
  expect(created.status()).toBe(201);
  const partId = (await created.json()).data.id;
  try {
    await page.goto("/webb/admin/exam-catalog/tgat/tgat-c?tab=content");
    const protectedRow = page.getByRole("row").filter({ has: page.getByRole("cell", { name: "มาร์เวล", exact: true }) });
    const deletableRow = page.getByRole("row").filter({ has: page.getByRole("cell", { name: code, exact: true }) });
    await expect(deletableRow.getByRole("button", { name: /^ลบ / })).toBeVisible();
    await expect(protectedRow.getByRole("button", { name: /^ลบ / })).toHaveCount(0);
    const protectedSwitch = (await protectedRow.getByRole("switch").boundingBox())!;
    const deletableSwitch = (await deletableRow.getByRole("switch").boundingBox())!;
    expect(protectedSwitch.x).toBeCloseTo(deletableSwitch.x, 0);
  } finally {
    expect((await request.delete(path, { headers, data: { partId } })).status()).toBe(200);
  }
});

test("Admin Catalog displays a disabled Part status over its published status", async ({ request, page }) => {
  test.skip(!adminEmail || !adminPassword, "Admin test credentials are not configured");
  await loginAdmin(request, page);
  await page.route("**/api/webb/admin/exam-sets/tgat-c/parts?deletion=1", async (route) => {
    const response = await route.fetch();
    const payload = await response.json();
    const disabled = payload.data.find((part: { partId: string }) => part.partId === "5e58bcd7-3665-4e97-9907-da662dc1c809");
    disabled.enabled = false;
    await route.fulfill({ response, json: payload });
  });
  await page.goto("/webb/admin/exam-catalog/tgat/tgat-c?tab=content");
  const row = page.getByRole("row").filter({ has: page.getByRole("cell", { name: "มาร์เวล", exact: true }) });
  await expect(row.getByRole("switch")).toHaveAttribute("aria-checked", "false");
  await expect(row.getByRole("cell", { name: "เผยแพร่", exact: true })).toHaveCount(0);
  await expect(row.getByRole("cell", { name: "ปิดใช้งาน", exact: true })).toBeVisible();
});

test("Part availability persists and gates the linked public offer", async ({ request, page }) => {
  test.skip(process.env.WEBB_E2E_DOOMDAYS_TOGGLE !== "1", "Requires approval to toggle the Doomdays fixture on the local closeout database");
  const databaseUrl = process.env.DATABASE_URL;
  expect(databaseUrl).toBeTruthy();
  const target = new URL(databaseUrl!);
  expect(target.hostname).toBe("localhost");
  expect(target.pathname).toBe(`/${expectedWebbE2eDatabaseName()}`);
  expect(new URL(baseURL).hostname).toMatch(/^(localhost|127\.0\.0\.1)$/);
  await loginAdmin(request, page);

  const setId = "d741da58-d349-415f-a623-8a1f4cf3fd60";
  const partId = "dd451f77-82ae-4bf5-865e-c0f45eccb4fe";
  const path = `/api/webb/admin/exam-sets/${setId}/parts`;
  const controlsResponse = await request.get(`${path}?deletion=1`);
  expect(controlsResponse.status()).toBe(200);
  const controls = (await controlsResponse.json()).data.find((part: { partId: string }) => part.partId === partId);
  expect(controls?.enabled).toBe(true);
  expect(controls.dependentOffers).toHaveLength(1);
  const offerId = controls.dependentOffers[0].id;

  const isInCatalog = async () => {
    const response = await request.get("/api/webb/catalog");
    expect(response.ok()).toBeTruthy();
    const { data } = await response.json();
    return data.some((row: { examSet: { id: string }; offer: { id: string } }) => row.examSet.id === setId && row.offer.id === offerId);
  };
  const isOnDetailsPage = async () => {
    const response = await request.get("/api/webb/home-catalog?family=TGAT");
    expect(response.ok()).toBeTruthy();
    const { data } = await response.json();
    return data[0].sets.find((set: { id: string }) => set.id === setId).parts.some((part: { id: string }) => part.id === partId);
  };
  expect(await isInCatalog()).toBe(true);
  expect(await isOnDetailsPage()).toBe(true);

  const database = new Client({ connectionString: databaseUrl });
  await database.connect();
  const readPartRecord = () => database.query('SELECT value FROM webb_system_settings WHERE "settingKey" = $1', [`exam-part-disabled:v1:${partId}`]);
  const readHistory = () => database.query(`
    SELECT array(SELECT "manifestHash" FROM webb_exam_versions WHERE "examSetId" = $1 ORDER BY id) AS versions,
           array(SELECT id FROM webb_purchases WHERE "examSetId" = $1 ORDER BY id) AS purchases,
           array(SELECT id FROM webb_order_items WHERE "examSetId" = $1 ORDER BY id) AS orders`, [setId]);
  let restore = false;
  try {
    const before = await readHistory();
    expect((await readPartRecord()).rowCount).toBe(0);
    await page.goto(`/webb/admin/exam-catalog/tgat/${setId}?tab=content`);
    const toggle = page.getByRole("switch", { name: /เปิดหรือปิดพาร์ท/ });
    await expect(toggle).toBeChecked();
    await toggle.click();
    const confirmation = page.getByRole("dialog", { name: "ปิดพาร์ทนี้หรือไม่?" });
    await expect(confirmation).toContainText(controls.dependentOffers[0].name);
    restore = true;
    await confirmation.getByRole("button", { name: "ปิดพาร์ท", exact: true }).click();
    await expect(toggle).toHaveAttribute("aria-checked", "false");
    await page.reload();
    await expect(toggle).toHaveAttribute("aria-checked", "false");
    expect((await readPartRecord()).rows).toEqual([{ value: true }]);
    expect(await isInCatalog()).toBe(false);
    expect(await isOnDetailsPage()).toBe(false);
    expect((await readHistory()).rows).toEqual(before.rows);

    await toggle.click();
    await expect(toggle).toBeChecked();
    await expect.poll(async () => (await readPartRecord()).rowCount).toBe(0);
    expect(await isInCatalog()).toBe(true);
    expect(await isOnDetailsPage()).toBe(true);
    restore = false;
  } finally {
    try {
      if (restore) {
        const result = await request.patch(path, {
          headers: { origin: new URL(baseURL).origin }, data: { partId, enabled: true, expectedOfferIds: [] },
        });
        expect(result.status()).toBe(200);
      }
    } finally {
      await database.end();
    }
  }
});

test("Student catalog excludes active Draft or unpublished Product bindings from isolated PostgreSQL", async ({ request }) => {
  const databaseUrl = process.env.DATABASE_URL;
  expect(databaseUrl, "isolated E2E DATABASE_URL is required").toBeTruthy();
  const target = new URL(databaseUrl!);
  expect(target.hostname).toBe("localhost");
  expect(target.port || "5432").toBe("5432");
  expect(target.pathname).toMatch(/e2e|test|closeout/i);
  const client = new Client({ connectionString: databaseUrl });
  await client.connect();

  try {
    await client.query("SET default_transaction_read_only = on");
    const hidden = await client.query<{ product_id: string; code: string; exam_set_id: string }>(
      `SELECT DISTINCT p.id AS product_id, p.code, es.id AS exam_set_id
         FROM webb_offer_sets b
         JOIN webb_offers o ON o.id = b."offerId"
         JOIN webb_products p ON p.id = o."productId"
         JOIN webb_exam_sets es ON es.id = b."examSetId"
         LEFT JOIN webb_exam_versions v ON v.id = b."examVersionId"
         LEFT JOIN webb_exam_families f ON f.id = es."familyId"
         LEFT JOIN webb_subjects s ON s.id = es."subjectId"
         LEFT JOIN webb_subject_groups g ON g.id = s."subjectGroupId"
        WHERE p."isActive" = true AND o.status::text = $1 AND es."isActive" = true
          AND p."isTrial" = false
          AND (p."isPublished" = false OR v.status::text IS DISTINCT FROM $2
            OR (f.visibility IS NOT NULL AND f.visibility::text NOT IN ($3,$4))
            OR (s.visibility IS NOT NULL AND s.visibility::text NOT IN ($3,$4))
            OR (g.visibility IS NOT NULL AND g.visibility::text NOT IN ($3,$4)))`,
      ["ACTIVE", "PUBLISHED", "AVAILABLE", "COMING_SOON"],
    );
    expect(hidden.rows.length, "E2E database must contain persisted active Draft/unpublished bindings").toBeGreaterThan(0);

    const response = await request.get(`${baseURL}/api/webb/catalog`);
    expect(response.status()).toBe(200);
    const envelope = await response.json();
    expect(envelope.ok).toBe(true);
    expect(envelope.data.length).toBeGreaterThan(0);
    const publicBindings = new Set(envelope.data.map((item: { product: { id: string }; examSet: { id: string } }) => `${item.product.id}:${item.examSet.id}`));
    for (const row of hidden.rows) {
      expect(publicBindings.has(`${row.product_id}:${row.exam_set_id}`), `${row.code}/${row.exam_set_id} must not appear in the Student catalog`).toBe(false);
    }

    for (const item of envelope.data as Array<{ product: { id: string }; offer: { id: string }; examSet: { id: string }; examVersion?: { id: string }; visibility: string; readiness: { purchasable: boolean } }>) {
      if (!item.examVersion?.id) {
        expect(item.visibility).toBe("COMING_SOON");
        expect(item.readiness.purchasable).toBe(false);
        continue;
      }
      const persisted = await client.query(
        `SELECT p."isPublished", v.status::text AS version_status
           FROM webb_products p
           JOIN webb_offers o ON o."productId" = p.id
           JOIN webb_offer_sets b ON b."offerId" = o.id
           JOIN webb_exam_versions v ON v.id = b."examVersionId"
          WHERE p.id = $1 AND o.id = $2 AND b."examSetId" = $3 AND v.id = $4`,
        [item.product.id, item.offer.id, item.examSet.id, item.examVersion.id],
      );
      expect(persisted.rows).toHaveLength(1);
      expect(persisted.rows[0]).toMatchObject({ isPublished: true, version_status: "PUBLISHED" });
    }
  } finally {
    await client.end();
  }
});

test("Exam Part Settings route leaves published version snapshots and answer slots unchanged", async ({ request, page }) => {
  test.skip(!adminEmail || !adminPassword, "Admin test credentials are not configured");
  const databaseUrl = process.env.DATABASE_URL;
  expect(databaseUrl, "isolated test DATABASE_URL is required").toBeTruthy();
  await loginAdmin(request, page);
  const catalog = await readAdminCatalog(request);
  const client = new Client({ connectionString: databaseUrl });
  await client.connect();

  try {
    let target: { examSetId: string; partId: string; settings: Record<string, unknown> } | null = null;
    let beforeRows: unknown[] = [];
    for (const set of catalog.examSets) {
      for (const part of set.parts) {
        const settingsUrl = new URL(`${baseURL}/api/webb/admin/exam-part-settings`);
        settingsUrl.searchParams.set("examSetId", set.id);
        settingsUrl.searchParams.set("partId", part.id);
        const settingsResponse = await request.get(settingsUrl.toString());
        if (settingsResponse.status() !== 200) continue;
        const settingsEnvelope = await settingsResponse.json();
        if (!settingsEnvelope.ok || !settingsEnvelope.data) continue;
        const published = await client.query(
          `SELECT v.id, p."metadataSnapshot",
                  COALESCE((SELECT json_agg(json_build_object('id', s.id, 'slotKey', s."slotKey", 'ordinal', s.ordinal, 'responseType', s."responseType") ORDER BY s.ordinal)
                            FROM "webb_exam_answer_slots" s WHERE s."examVersionId" = v.id AND s."partId" = p."partId"), '[]'::json) AS slots
             FROM "webb_exam_versions" v
             JOIN "webb_exam_version_parts" p ON p."examVersionId" = v.id
            WHERE v."examSetId" = $1 AND v.status = 'PUBLISHED' AND p."partId" = $2
            ORDER BY v.id`,
          [set.id, part.id],
        );
        if (published.rows.length === 0) continue;
        target = { examSetId: set.id, partId: part.id, settings: settingsEnvelope.data };
        beforeRows = published.rows;
        break;
      }
      if (target) break;
    }

    expect(target, "isolated DB must contain a persisted Part setting and a Published version").toBeTruthy();
    const response = await request.patch(`${baseURL}/api/webb/admin/exam-part-settings`, {
      headers: { origin: new URL(baseURL).origin },
      data: { examSetId: target!.examSetId, partId: target!.partId, settings: target!.settings },
    });
    expect(response.status()).toBe(200);
    expect((await response.json()).data).toEqual(target!.settings);

    const after = await client.query(
      `SELECT v.id, p."metadataSnapshot",
              COALESCE((SELECT json_agg(json_build_object('id', s.id, 'slotKey', s."slotKey", 'ordinal', s.ordinal, 'responseType', s."responseType") ORDER BY s.ordinal)
                        FROM "webb_exam_answer_slots" s WHERE s."examVersionId" = v.id AND s."partId" = p."partId"), '[]'::json) AS slots
         FROM "webb_exam_versions" v
         JOIN "webb_exam_version_parts" p ON p."examVersionId" = v.id
        WHERE v."examSetId" = $1 AND v.status = 'PUBLISHED' AND p."partId" = $2
        ORDER BY v.id`,
      [target!.examSetId, target!.partId],
    );
    expect(after.rows).toEqual(beforeRows);
  } finally {
    await client.end();
  }
});
