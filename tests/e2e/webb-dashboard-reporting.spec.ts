import { expectedWebbE2eDatabaseName } from "./support/database-target";
import { expect, test, type APIRequestContext } from "@playwright/test";
import { parse } from "dotenv";
import { readFileSync } from "node:fs";
import { Client } from "pg";

test.use({ screenshot: "off", trace: "off" });

async function signIn(request: APIRequestContext, baseURL: string) {
  expect(new URL(baseURL).hostname).toMatch(/^(localhost|127\.0\.0\.1)$/);
  const env = parse(readFileSync(".env.e2e.local"));
  const csrf = await request.get("/api/auth/csrf");
  await request.post("/api/auth/callback/credentials", { form: {
    csrfToken: (await csrf.json()).csrfToken,
    email: env.WEBB_E2E_ADMIN_USERNAME || env.WEBB_E2E_ADMIN_EMAIL,
    password: env.WEBB_E2E_ADMIN_PASSWORD,
    json: "true",
  } });
  expect((await request.get("/api/webb/admin/session")).status()).toBe(200);
}

async function withReportingDatabase<T>(read: (db: Client) => Promise<T>) {
  const env = parse(readFileSync(".env.e2e.local"));
  const target = new URL(env.DATABASE_URL);
  expect(target.hostname).toMatch(/^(localhost|127\.0\.0\.1)$/);
  expect(target.pathname).toBe(`/${expectedWebbE2eDatabaseName()}`);
  const db = new Client({ connectionString: env.DATABASE_URL });
  await db.connect();
  try {
    await db.query("BEGIN READ ONLY");
    return await read(db);
  } finally {
    await db.end();
  }
}

test("Dashboard date text stays clear of the reset button on desktop and mobile", async ({ page, baseURL }) => {
  await signIn(page.request, baseURL!);
  await page.clock.setFixedTime(new Date("2026-12-22T05:00:00Z"));
  await page.goto("/webb/admin/dashboard");
  const endDate = page.getByRole("textbox", { name: "สิ้นสุด", exact: true });
  const clearEndDate = page.getByRole("button", { name: "ล้างสิ้นสุด", exact: true });
  await expect(endDate).toHaveValue("22 ธ.ค. 2026");
  await page.evaluate(() => document.fonts.ready);

  for (const width of [1440, 390]) {
    await page.setViewportSize({ width, height: 900 });
    const geometry = await endDate.evaluate((input: HTMLInputElement) => {
      const rect = input.getBoundingClientRect();
      const style = getComputedStyle(input);
      const context = document.createElement("canvas").getContext("2d")!;
      context.font = `${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
      const textLeft = rect.left + parseFloat(style.borderLeftWidth) + parseFloat(style.paddingLeft);
      const textRight = textLeft + context.measureText(input.value).width;
      const inputContentRight = rect.right - parseFloat(style.borderRightWidth) - parseFloat(style.paddingRight);
      const clear = input.parentElement!.querySelector(".wb-flatpickr-clear")!.getBoundingClientRect();
      const calendar = input.parentElement!.querySelector(".wb-flatpickr-icon")!.getBoundingClientRect();
      return { textRight, inputContentRight, clearLeft: clear.left, clearRight: clear.right, calendarLeft: calendar.left };
    });
    expect(geometry.textRight, `date text at ${width}px`).toBeLessThanOrEqual(geometry.clearLeft);
    expect(geometry.textRight, `unclipped text at ${width}px`).toBeLessThanOrEqual(geometry.inputContentRight);
    expect(geometry.clearRight, `separate controls at ${width}px`).toBeLessThan(geometry.calendarLeft);
  }

  const report = (to: string | null) => page.waitForResponse((response) => {
    const url = new URL(response.url());
    return url.pathname === "/api/webb/admin/dashboard"
      && url.searchParams.get("from") === "2026-12-01"
      && url.searchParams.get("to") === to;
  });
  const cleared = report(null);
  await clearEndDate.click();
  expect((await cleared).ok()).toBeTruthy();
  await expect(endDate).toHaveValue("");

  const selected = report("2026-12-22");
  await endDate.click();
  await page.locator('.wb-flatpickr-calendar.open [aria-label="22 ธันวาคม 2026"]').click();
  expect((await selected).ok()).toBeTruthy();
  await expect(endDate).toHaveValue("22 ธ.ค. 2026");

  const comparisonStart = page.getByRole("textbox", { name: "เริ่มต้นเปรียบเทียบ", exact: true });
  const comparisonEnd = page.getByRole("textbox", { name: "สิ้นสุดเปรียบเทียบ", exact: true });
  await comparisonStart.click();
  await page.locator('.wb-flatpickr-calendar.open [aria-label="20 ธันวาคม 2026"]').click();
  const compared = page.waitForResponse((response) => {
    const url = new URL(response.url());
    return url.pathname === "/api/webb/admin/dashboard"
      && url.searchParams.get("compareFrom") === "2026-12-20"
      && url.searchParams.get("compareTo") === "2026-12-21";
  });
  await comparisonEnd.click();
  await page.locator('.wb-flatpickr-calendar.open [aria-label="21 ธันวาคม 2026"]').click();
  expect((await compared).ok()).toBeTruthy();
  await expect(comparisonEnd).toHaveValue("21 ธ.ค. 2026");
});

test("Dashboard and Results count current submissions and Dashboard counts the live retry queue", async ({ request, baseURL }) => {
  await signIn(request, baseURL!);
  const expected = await withReportingDatabase(async (db) => {
    const { rows: [row] } = await db.query(`
      SELECT
        (SELECT COUNT(*)::int FROM webb_student_requests WHERE type = 'RETRY' AND status = 'PENDING') AS pending,
        (SELECT COUNT(DISTINCT r."purchaseId")::int FROM webb_exam_results r
          JOIN webb_attempts a ON a.id = r."attemptId"
          JOIN webb_purchases p ON p.id = r."purchaseId"
          JOIN webb_orders o ON o.id = p."orderId"
          WHERE a.status = 'submitted' AND o.status = 'PAID'
          AND NOT EXISTS (SELECT 1 FROM webb_purchase_revocations v WHERE v."purchaseId" = p.id)) AS results
    `);
    return row;
  });
  const [dashboard, results] = await Promise.all([
    request.get("/api/webb/admin/dashboard"), request.get("/api/webb/admin/results?limit=1"),
  ]);
  expect(dashboard.ok()).toBeTruthy();
  expect(results.ok()).toBeTruthy();
  expect((await dashboard.json()).data).toMatchObject({ pendingTickets: expected.pending, results: expected.results });
  expect(await results.json()).toMatchObject({ pagination: { total: expected.results }, report: { count: expected.results } });
});

test("TGAT set A overview shows full totals and clearing results filters keeps the active package", async ({ page, baseURL }) => {
  await signIn(page.request, baseURL!);
  const expected = await withReportingDatabase(async (db) => {
    const { rows: [totals] } = await db.query(`
      SELECT
        (SELECT COUNT(*)::int FROM webb_attempts a JOIN webb_purchases p ON p.id = a."purchaseId" WHERE p."examSetId" = 'tgat-a') AS attempts,
        (SELECT COUNT(*)::int FROM webb_student_requests s JOIN webb_purchases p ON p.id = s."purchaseId"
          WHERE p."examSetId" = 'tgat-a' AND s.type = 'RETRY' AND s.status = 'PENDING') AS pending
    `);
    return totals;
  });
  const counts = await Promise.all(["current", "history"].map(async (scope) => {
    const response = await page.request.get(`/api/webb/admin/results?examSetId=tgat-a&scope=${scope}&limit=1`);
    expect(response.ok()).toBeTruthy();
    return (await response.json()).pagination.total as number;
  }));

  await page.goto("/webb/admin/exam-catalog/tgat/tgat-a");
  const nav = page.getByRole("navigation", { name: /^เมนูจัดการ TGAT(?: .+)? ชุด A$/ });
  const card = (title: string) => page.locator("article").filter({ has: page.getByText(title, { exact: true }) });
  await expect(card("การเข้าสอบ").locator("p").nth(1)).toHaveText(String(expected.attempts));
  await expect(card("ผลสอบ")).toContainText(`${counts[0]} ผลปัจจุบัน · ${counts[1]} ผลในประวัติ`);
  const accessTab = nav.getByRole("button", { name: "สิทธิ์และคำร้อง", exact: true });
  if (expected.pending > 0) await expect(accessTab.getByText(String(expected.pending), { exact: true })).toBeVisible();

  const initial = page.waitForResponse((response) => {
    const url = new URL(response.url());
    return url.pathname === "/api/webb/admin/results" && url.searchParams.has("productId");
  });
  await nav.getByRole("button", { name: "ผลสอบและ Ranking", exact: true }).click();
  const before = new URL((await initial).url()).searchParams;
  const search = page.getByRole("textbox", { name: "ค้นหาผู้เข้าสอบหรือรหัสผลสอบ" });
  const filtered = page.waitForResponse((response) => {
    const url = new URL(response.url());
    return url.pathname === "/api/webb/admin/results" && url.searchParams.get("q") === "e2e-result-filter-empty";
  });
  await search.fill("e2e-result-filter-empty");
  expect((await filtered).ok()).toBeTruthy();
  await expect(page.getByRole("button", { name: /^ดูรายงาน / })).toHaveCount(0);
  const reset = page.waitForResponse((response) => {
    const url = new URL(response.url());
    return url.pathname === "/api/webb/admin/results" && url.searchParams.has("productId") && !url.searchParams.has("q");
  });
  await page.getByRole("button", { name: "ล้างตัวกรอง", exact: true }).click();
  const after = await reset;
  const params = new URL(after.url()).searchParams;
  expect(params.get("productId")).toBe(before.get("productId"));
  expect(params.get("examSetId")).toBe("tgat-a");
  expect(params.get("page")).toBe("1");
  await expect(page.getByRole("button", { name: /^ดูรายงาน / }).first()).toBeVisible();

  const pageTwo = page.waitForResponse((response) => {
    const url = new URL(response.url());
    return url.pathname === "/api/webb/admin/results" && url.searchParams.get("page") === "2";
  });
  await page.getByRole("button", { name: "ไปหน้าถัดไป", exact: true }).click();
  expect((await pageTwo).ok()).toBeTruthy();
  await expect(page.getByRole("button", { name: "ไปหน้าก่อนหน้า", exact: true })).toBeEnabled();
  const pageOne = page.waitForResponse((response) => {
    const url = new URL(response.url());
    return url.pathname === "/api/webb/admin/results" && url.searchParams.get("page") === "1";
  });
  await page.getByRole("button", { name: "ล้างตัวกรอง", exact: true }).click();
  expect(new URL((await pageOne).url()).searchParams.get("productId")).toBe(before.get("productId"));
});

test("Dashboard counts backdated orders on their stored business day", async ({ request, baseURL }) => {
  await signIn(request, baseURL!);
  const days = await withReportingDatabase(async (db) => {
    const result = await db.query<{ day: string }>(`
      SELECT day FROM webb_orders
      WHERE day <> (("createdAt" AT TIME ZONE 'UTC' AT TIME ZONE 'Asia/Bangkok')::date)::text
      GROUP BY day ORDER BY COUNT(*) DESC, day LIMIT 2
    `);
    expect(result.rows).toHaveLength(2);
    return Promise.all(result.rows.map(async ({ day }) => {
      const totals = await db.query(`
        WITH reportable AS (
          SELECT * FROM webb_orders WHERE day = $1 AND "paymentMethod" <> 'Payment Simulator (Demo)'
        )
        SELECT COUNT(*)::int AS orders,
          COALESCE(SUM("chargedAmount") FILTER (WHERE status = 'PAID'), 0)::float8 AS gmv,
          (SELECT COUNT(*)::int FROM webb_order_items i JOIN reportable o ON o.id = i."orderId"
            WHERE o.status = 'PAID') AS units,
          (SELECT COUNT(DISTINCT (i."productId", i."setId"))::int FROM webb_order_items i
            JOIN reportable o ON o.id = i."orderId" WHERE o.status = 'PAID') AS sku,
          (SELECT COUNT(*)::int FROM webb_orders WHERE day = $1) AS "ledgerCount"
        FROM reportable
      `, [day]);
      const statuses = await db.query(`
        SELECT status::text, COUNT(*)::int AS count, SUM("chargedAmount")::float8 AS "chargedAmount",
          SUM("baseAmount")::float8 AS "baseAmount" FROM webb_orders WHERE day = $1 AND "paymentMethod" <> 'Payment Simulator (Demo)'
        GROUP BY status ORDER BY status::text
      `, [day]);
      const { ledgerCount, ...metrics } = totals.rows[0];
      return { day, metrics, ledgerCount, statuses: statuses.rows };
    }));
  });
  const [current, comparison] = days;
  const query = new URLSearchParams({ from: current.day, to: current.day, compareFrom: comparison.day, compareTo: comparison.day });
  const response = await request.get(`/api/webb/admin/dashboard?${query}`);
  expect(response.status()).toBe(200);
  const { data } = await response.json();
  expect(data.report.current.metrics).toEqual(current.metrics);
  expect(data.report.current.buckets).toEqual(current.statuses.length ? [{ day: current.day, ...current.metrics }] : []);
  expect(data.report.comparison.metrics).toEqual(comparison.metrics);
  expect(data.report.comparison.buckets).toEqual(comparison.statuses.length ? [{ day: comparison.day, ...comparison.metrics }] : []);
  expect(data.trend.buckets).toEqual(current.statuses.map((row) => ({ day: current.day, ...row })));
  expect(data.period.breakdowns.ordersByStatus.sort((a: { status: string }, b: { status: string }) => a.status.localeCompare(b.status))).toEqual(current.statuses);
  const orders = await request.get(`/api/webb/admin/orders?from=${current.day}&to=${current.day}&limit=1`);
  expect(orders.status()).toBe(200);
  expect((await orders.json()).pagination.total).toBe(current.ledgerCount);
  const csv = await request.get(`/api/webb/admin/orders/export?from=${current.day}&to=${current.day}`);
  expect(csv.status()).toBe(200);
  expect((await csv.text()).trim().split("\r\n").length).toBe(current.ledgerCount + 1);
});

test("Dashboard applicants finds and exports profiles outside the initial 500", async ({ page, baseURL, request }) => {
  expect((await request.get("/api/webb/admin/students?scope=dashboard&format=csv")).status()).toBe(401);
  await signIn(page.request, baseURL!);
  const { total, oldestId, legacyName } = await withReportingDatabase(async (db) => {
    const total = await db.query<{ total: number }>("SELECT COUNT(*)::int AS total FROM webb_student_profiles");
    const oldest = await db.query<{ id: string }>('SELECT id FROM webb_student_profiles ORDER BY "createdAt", id LIMIT 1');
    const legacyName = await db.query<{ id: string; name: string }>(`
      SELECT id, trim(concat("firstName", ' ', "lastName")) AS name FROM webb_student_profiles
      WHERE NULLIF("displayName", '') IS NULL AND "firstName" <> '' AND "lastName" <> ''
      ORDER BY id LIMIT 1
    `);
    return { total: total.rows[0].total, oldestId: oldest.rows[0].id, legacyName: legacyName.rows[0] };
  });
  expect(total).toBeGreaterThan(500);
  await page.goto("/webb/admin/dashboard");
  await page.getByRole("button", { name: "ตัวกรอง", exact: true }).click();
  await page.getByRole("button", { name: "ผู้สมัคร", exact: true }).click();
  const table = page.getByRole("region", { name: "ตารางรายการผู้สมัคร" });
  await expect(table.getByText(`1–10 จาก ${total.toLocaleString("th-TH")}`, { exact: true })).toBeVisible();
  await table.getByRole("button", { name: "ไปหน้าสุดท้าย" }).click();
  await expect.poll(async () => (await table.getByRole("row").last().locator("td").first().textContent()) === oldestId).toBe(true);

  const search = table.getByRole("textbox", { name: "ค้นหาผู้สมัคร ชื่อ หรือเลขบัตรประชาชน" });
  await search.fill(oldestId);
  await expect(table.getByText("1–1 จาก 1", { exact: true })).toBeVisible();
  await expect(table.getByRole("row")).toHaveCount(2);
  let downloaded = page.waitForEvent("download");
  await table.getByRole("button", { name: "ดาวน์โหลด CSV", exact: true }).click();
  let csv = readFileSync((await (await downloaded).path())!, "utf8");
  expect(csv.includes(`"${oldestId}",`)).toBe(true);
  expect(csv.trim().split("\r\n").length).toBe(2);

  await search.clear();
  await expect(table.getByText(`1–10 จาก ${total.toLocaleString("th-TH")}`, { exact: true })).toBeVisible();
  downloaded = page.waitForEvent("download");
  await table.getByRole("button", { name: "ดาวน์โหลด CSV", exact: true }).click();
  csv = readFileSync((await (await downloaded).path())!, "utf8");
  expect(csv.includes(`"${oldestId}",`)).toBe(true);
  expect(csv.trim().split("\r\n").length).toBe(total + 1);

  const nameSearch = new URLSearchParams({ scope: "dashboard", q: legacyName.name });
  const nameMatches = await page.request.get(`/api/webb/admin/students?${nameSearch}`);
  expect(nameMatches.status()).toBe(200);
  expect((await nameMatches.json()).data.some((student: { id: string }) => student.id === legacyName.id)).toBe(true);
});
