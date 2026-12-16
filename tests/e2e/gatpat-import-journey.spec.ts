import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { expect, test } from "@playwright/test";
import { parse } from "dotenv";
import { Client } from "pg";
import { expectedWebbE2eDatabaseName } from "./support/database-target";
import { signInGatpatStaff } from "./support/gatpat-staff";

test("staff imports two applications, processes a forfeit and checks in one applicant once", async ({ page, request: staff, baseURL }) => {
  test.skip(process.env.GATPATA_E2E_IMPORT_JOURNEY !== "1", "Requires a disposable import database, file storage and scanner staff account");
  test.setTimeout(90_000);
  const env = parse(readFileSync(".env.e2e.local"));
  const local = parse(readFileSync(".env.local"));
  const target = new URL(env.DATABASE_URL);
  expect(new URL(baseURL!).hostname).toMatch(/^(localhost|127\.0\.0\.1)$/);
  expect(baseURL).toBe(env.WEBB_E2E_BASE_URL);
  expect(target.hostname).toMatch(/^(localhost|127\.0\.0\.1)$/);
  expect(env.DATABASE_URL).toBe(local.DATABASE_URL);
  expect(process.env.WEBB_E2E_DATABASE_NAME).toBeTruthy();
  expect(target.pathname).toMatch(/^\/webb_e2e_[a-z0-9_]+$/);
  expect(target.pathname).toBe(`/${expectedWebbE2eDatabaseName()}`);

  const db = new Client({ connectionString: target.href });
  await db.connect();
  try {
    await signInGatpatStaff(staff);
    const venue = await db.query(`SELECT l.code FROM "ExamLocation" l JOIN "Site" s ON s.id = l."siteId"
      WHERE s.key = 'gatpat-a' AND l.active AND l.code ~ '^[0-9]+$' ORDER BY l.code LIMIT 1`);
    expect(venue.rowCount, "Requires an active GAT/PAT venue with a numeric code").toBe(1);
    const id = "QA-" + randomUUID().slice(0, 8).toUpperCase();
    const csv = [
      "ลำดับ,nationalId,ชื่อ,นามสกุล,สนามสอบที่,รอบการสอบ,จังหวัด,tgat",
      `1,${id},ทดสอบ,สละสิทธิ์,${venue.rows[0].code},รอบบ่าย กระดาษ,กรุงเทพมหานคร,44`,
      `2,${id}B,ทดสอบ,เช็คอิน,${venue.rows[0].code},รอบบ่าย กระดาษ,กรุงเทพมหานคร,45`,
    ].join("\n");
    const preview = await staff.post("/api/gatpat/admin/imports/preview", { multipart: {
      academicYear: String(new Date().getFullYear() + 543),
      simulated: { name: "uat.csv", mimeType: "text/csv", buffer: Buffer.from(csv) },
    } });
    expect(preview.status()).toBe(201);
    expect((await db.query('SELECT id FROM "Student" WHERE "nationalId" = ANY($1)', [[id, id + "B"]])).rowCount).toBe(0);
    const apply = await staff.post("/api/gatpat/admin/imports/apply", { data: { previewId: (await preview.json()).previewId } });
    expect(apply.status()).toBe(200);
    const rows = await db.query(`SELECT e.id, e."examRound", e."examLocationId", e.barcode FROM "Enrollment" e
      JOIN "Student" s ON s.id = e."studentId" WHERE s."nationalId" = ANY($1) ORDER BY s."nationalId"`, [[id, id + "B"]]);
    expect(rows.rowCount).toBe(2);
    const [applicant, scannerApplicant] = rows.rows;

    await page.goto("/gatpat/student/search");
    await page.getByLabel("ตรวจสอบข้อมูลการสมัคร").fill(id);
    const lookup = page.waitForResponse((r) => new URL(r.url()).pathname === "/api/gatpat/portal/search" && r.request().method() === "POST");
    await page.getByRole("button", { name: "ค้นหา", exact: true }).click();
    expect((await (await lookup).json()).applications[0].id).toBe(applicant.id);
    const applicationApi = `/api/gatpat/portal/applications/${applicant.id}`;
    await page.goto(`/gatpat/student/applications/${applicant.id}`);
    await page.reload();
    expect((await (await page.request.get(applicationApi)).json()).application.id).toBe(applicant.id);

    const submit = await page.request.patch(applicationApi + "/forfeit", { data: {
      reason: "ทดสอบการสละสิทธิ์", fullName: "ทดสอบ ระบบ", address: "ที่อยู่สำหรับทดสอบ", phone: "0800000000",
    } });
    expect(submit.status()).toBe(201);
    const decision = await db.query('SELECT id FROM "ForfeitRequest" WHERE "enrollmentId"=$1', [applicant.id]);
    expect(decision.rowCount).toBe(1);
    const complete = await staff.patch(`/api/gatpat/admin/forfeit-requests/${decision.rows[0].id}`, { data: { status: "COMPLETED" } });
    expect(complete.status()).toBe(200);
    expect((await (await page.request.get(applicationApi)).json()).application.status).toBe("CANCELLED");

    const session = await staff.post("/api/gatpat/admin/checkin/sessions", { data: {
      name: `UAT ${id}`, examRound: scannerApplicant.examRound, examLocationId: scannerApplicant.examLocationId,
    } });
    expect(session.status()).toBe(201);
    const data = { barcode: scannerApplicant.barcode, sessionId: (await session.json()).id };
    expect((await staff.post("/api/gatpat/admin/checkin/scan", { data })).status()).toBe(201);
    const repeat = await staff.post("/api/gatpat/admin/checkin/scan", { data });
    expect(repeat.status()).toBe(409);
    expect((await repeat.json()).duplicate).toBe(true);
    expect((await db.query('SELECT id FROM "CheckIn" WHERE "enrollmentId"=$1', [scannerApplicant.id])).rowCount).toBe(1);
  } finally {
    await db.end();
  }
});
