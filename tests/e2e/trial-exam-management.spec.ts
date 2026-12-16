import { randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import { Client } from "pg";
import { expect, test, type APIRequestContext, type Locator, type Page } from "@playwright/test";
import { expectedWebbE2eDatabaseName } from "./support/database-target";

test.skip(!process.env.WEBB_E2E_TRIAL_CRUD || !process.env.WEBB_E2E_ADMIN_USERNAME ||
  !process.env.WEBB_E2E_ADMIN_PASSWORD, "Requires an isolated WebB trial CRUD test database and Admin credentials");

const pagePath = "/webb/admin/trial-exams";
const trialApi = "/api/webb/admin/trial-exams";
const attemptApi = "/api/webb/exam/trial/attempts";
const guestCatalog = "/api/webb/exam/trial/catalog";
const pdfPath = "public/exams/tgat/tgat1-set-04.pdf";

type CreatedTrial = {
  productId: string; examSetId: string; offerId: string; name: string;
  parts: { id: string; code: string; title: string }[];
};

async function login(request: APIRequestContext, origin: string, email: string) {
  const csrf = await request.get("/api/auth/csrf");
  const { csrfToken } = await csrf.json();
  await request.post("/api/auth/callback/credentials", {
    form: { csrfToken, email, password: process.env.WEBB_E2E_ADMIN_PASSWORD!, callbackUrl: `${origin}${pagePath}`, json: "true" },
  });
  const result = await request.get("/api/webb/admin/session");
  expect(result.status(), await result.text()).toBe(200);
}

async function fillPdfPart(page: Page, editor: Locator) {
  await editor.getByRole("spinbutton", { name: "จำนวนข้อ", exact: true }).fill("1");
  await page.getByRole("button", { name: "เพิ่มเฉลยรายข้อ", exact: true }).click();
  await page.getByRole("combobox", { name: "เฉลยข้อ 1", exact: true }).click();
  await page.getByRole("option", { name: "2", exact: true }).click();
  await page.getByLabel("เลือกไฟล์ PDF ข้อสอบ", { exact: true }).setInputFiles(pdfPath);
}

test("manage trial sets from an empty catalog without losing attempts", async ({ baseURL, browser, page }) => {
  test.setTimeout(120_000);
  const origin = new URL(baseURL!).origin;
  expect(new URL(origin).hostname).toMatch(/^(localhost|127\.0\.0\.1)$/);
  const connectionString = process.env.DATABASE_URL!;
  const database = new URL(connectionString);
  expect(database.hostname).toMatch(/^(localhost|127\.0\.0\.1)$/);
  expect(database.pathname).toBe(`/${expectedWebbE2eDatabaseName()}`);
  const db = new Client({ connectionString });
  await db.connect();
  const guest = await browser.newContext();
  const anotherGuest = await browser.newContext();
  const reader = await browser.newContext();
  const headers = { origin };
  const name = `E2E Trial ${randomUUID().slice(0, 8)}`;
  let createdOfferId: string | undefined;
  let restoredProducts: Array<{ id: string; isActive: boolean }> = [];

  try {
    await login(page.request, origin, process.env.WEBB_E2E_ADMIN_USERNAME!);
    const taxonomy = await (await page.request.get("/api/webb/admin/taxonomy")).json();
    const family = taxonomy.data.find((row: { visibility: string }) => row.visibility === "AVAILABLE");
    expect(family).toBeTruthy();
    // This scenario exercises a genuinely empty trial catalog in a disposable database.
    // Restore its prior catalog before the published-trial scenarios run.
    expect(database.pathname).toMatch(/^\/webb_e2e_[a-z0-9_]+$/);
    restoredProducts = (await db.query(`
      WITH previous AS MATERIALIZED (SELECT id, "isActive" FROM webb_products WHERE "isTrial" FOR UPDATE)
      UPDATE webb_products p SET "isTrial" = false, "isActive" = false FROM previous
      WHERE p.id = previous.id RETURNING previous.id, previous."isActive"
    `)).rows;
    const trialCount = await db.query('select count(*)::int as total from webb_products where "isTrial"');
    expect(trialCount.rows[0].total).toBe(0);
    await page.goto(pagePath);
    await expect(page.getByText("ยังไม่มีชุดทดลองในรายการ")).toBeVisible();
    await expect(page.getByRole("button", { name: /^(รายการชุดทดลอง|คลังชุดทดลอง)$/ })).toHaveCount(0);
    const disposable = await page.request.post(trialApi, { headers, data: {
      requestId: randomUUID(), name: `${name}Discard`,
      source: { kind: "family", id: family.id, parts: [{ code: "ONE", title: "พาร์ทเดียว" }] },
    } });
    expect(disposable.status(), await disposable.text()).toBe(201);
    const onlyDraft = (await disposable.json()).data as CreatedTrial;
    expect((await page.request.delete(`${trialApi}/${onlyDraft.offerId}`, { headers, data: { examSetId: onlyDraft.examSetId } })).status()).toBe(200);
    expect((await db.query('select id from webb_products where id = $1', [onlyDraft.productId])).rowCount).toBe(0);
    const payload = {
      requestId: randomUUID(),
      name,
      source: { kind: "family", id: family.id, parts: [
        { code: "READ", title: "พาร์ทอ่าน" },
        { code: "WRITE", title: "พาร์ทเขียน" },
      ] },
    };
    const response = await page.request.post(trialApi, { headers, data: payload });
    expect(response.status(), await response.text()).toBe(201);
    const created = (await response.json()).data as CreatedTrial;
    createdOfferId = created.offerId;
    await page.reload();
    await page.getByRole("button", { name: `แก้ไข ${name}`, exact: true }).click();
    const editor = page.getByRole("form", { name: "คลังข้อสอบและเฉลยคำตอบ" });
    await expect(editor.getByRole("button", { name: "บันทึกทั้งหมด", exact: true })).toBeEnabled();
    await fillPdfPart(page, editor);
    const saveFirstPart = page.waitForResponse((response) => response.url().endsWith("/content-save") && response.request().method() === "POST", { timeout: 15_000 });
    await editor.getByRole("button", { name: "บันทึกทั้งหมด", exact: true }).click();
    const initialSave = await saveFirstPart;
    expect(initialSave.status(), await initialSave.text()).toBe(200);
    expect((await initialSave.json()).data.state).toBe("draft");
    expect(created.parts.map(({ code }) => code)).toEqual(["READ", "WRITE"]);
    await expect(editor.getByRole("textbox", { name: "ชื่อชุดทดลอง", exact: true })).toHaveValue(name);
    await expect(editor.getByRole("spinbutton", { name: "จำนวนข้อ", exact: true })).toBeVisible();
    await expect(editor.getByRole("button", { name: "บันทึกทั้งหมด", exact: true })).toBeVisible();

    const duplicate = await page.request.post(trialApi, { headers, data: payload });
    expect(duplicate.status(), await duplicate.text()).toBe(200);
    expect((await duplicate.json()).data.examSetId).toBe(created.examSetId);
    const changed = await page.request.post(trialApi, { headers, data: { ...payload, name: "ชื่ออื่น" } });
    expect(changed.status()).toBe(409);
    const lifecycleUrl = `${trialApi}/${created.offerId}`;
    const setReference = { examSetId: created.examSetId };
    const status = (value: string) => page.request.patch(`${lifecycleUrl}/status`, { headers, data: { status: value, ...setReference } });
    const remove = () => page.request.delete(lifecycleUrl, { headers, data: setReference });
    expect((await status("ACTIVE")).status()).toBe(422);
    expect((await guest.request.post(trialApi, { headers, data: payload })).status()).toBe(401);
    if (process.env.WEBB_E2E_TRIAL_READER) {
      await login(reader.request, origin, process.env.WEBB_E2E_TRIAL_READER);
      expect((await reader.request.delete(lifecycleUrl, { headers, data: setReference })).status()).toBe(403);
    }

    await page.goto(pagePath);
    await page.getByRole("button", { name: `แก้ไข ${name}`, exact: true }).click();
    const nameField = editor.getByRole("textbox", { name: "ชื่อชุดทดลอง", exact: true });
    await expect(nameField).toHaveValue(name);
    const renamed = `${name} แก้ไข`;
    await nameField.fill(renamed);
    const saveName = page.waitForResponse((item) => item.url().endsWith(lifecycleUrl) && item.request().method() === "PATCH");
    await page.getByRole("button", { name: "บันทึกทั้งหมด", exact: true }).click();
    expect((await saveName).status()).toBe(200);
    await page.reload();
    await expect(nameField).toHaveValue(renamed);

    const savePath = `/api/webb/admin/exam-sets/${created.examSetId}/content-save`;
    const pdf = await readFile(pdfPath);
    for (const part of created.parts.slice(1)) {
      const initial = await page.request.get(`${savePath}?${new URLSearchParams({ partId: part.id })}`);
      const { activeVersionId } = (await initial.json()).data;
      const saved = await page.request.post(savePath, { headers, multipart: {
        partId: part.id, expectedActiveVersionId: activeVersionId,
        settings: JSON.stringify({
          questionCount: 1, questionStart: 1, durationMinutes: 15, choiceCount: 4,
          scoreMaximum: 100, responseMode: "single", answers: [{ value: "2", score: 1, type: "single" }],
        }),
        pdf: { name: "tgat1-set-04.pdf", mimeType: "application/pdf", buffer: pdf },
      } });
      expect(saved.status(), await saved.text()).toBe(200);
    }

    await page.goto(pagePath);
    const row = page.getByRole("row").filter({ hasText: renamed });
    const enabledBeforePreview = await status("ACTIVE");
    expect(enabledBeforePreview.status(), await enabledBeforePreview.text()).toBe(200);
    expect((await remove()).status()).toBe(409);
    expect((await status("INACTIVE")).status()).toBe(200);
    const beforePreview = await db.query("select count(*)::int as total from webb_trial_attempts");
    await row.getByRole("button", { name: `Preview ${renamed}` }).click();
    const preview = page.getByRole("dialog", { name: /Preview ข้อสอบ/ });
    await expect(preview.locator("canvas").first()).toBeVisible({ timeout: 25_000 });
    const afterPreview = await db.query("select count(*)::int as total from webb_trial_attempts");
    expect(afterPreview.rows).toEqual(beforePreview.rows);
    await preview.getByRole("button", { name: "กลับหน้ารายการ", exact: true }).click();

    const active = await status("ACTIVE");
    expect(active.status(), await active.text()).toBe(200);
    const publicRows = async () => (await (await guest.request.get(guestCatalog)).json()).data;
    const publicRow = (await publicRows()).find((item: { offerId: string }) => item.offerId === created.offerId);
    expect(publicRow.parts.map(({ title }: { title: string }) => title)).toEqual(["พาร์ทอ่าน", "พาร์ทเขียน"]);
    const attemptInput = { product: publicRow.productId, set: publicRow.set };
    const [started, concurrentDelete] = await Promise.all([
      guest.request.post(attemptApi, { headers, data: attemptInput }),
      remove(),
    ]);
    expect(concurrentDelete.status()).toBe(409);
    expect(started.status(), await started.text()).toBe(201);
    const { attempt, exam } = (await started.json()).data;
    expect((await remove()).status()).toBe(409);

    await page.reload();
    await page.getByRole("button", { name: `ลบ ${renamed}`, exact: true }).click();
    await expect(page.getByText(/ชุดนี้มีประวัติการสอบ/)).toBeVisible();
    const trialSwitch = row.getByRole("switch", { name: `เปิดใช้งานหน้าบ้าน ${renamed}` });
    await expect(trialSwitch).toBeChecked();
    const deactivated = page.waitForResponse((item) => item.url().endsWith(`${lifecycleUrl}/status`) && item.request().method() === "PATCH");
    await trialSwitch.click();
    expect((await deactivated).status()).toBe(200);
    await expect(trialSwitch).not.toBeChecked();
    await expect(row).toBeVisible();
    expect((await publicRows()).some((item: { offerId: string }) => item.offerId === created.offerId)).toBe(false);
    expect((await anotherGuest.request.post(attemptApi, { headers, data: attemptInput })).status()).toBe(404);
    expect((await guest.request.get(`${attemptApi}/${attempt.id}`)).status()).toBe(200);
    const resumedRoom = await guest.newPage();
    await resumedRoom.goto(`/webb/exam?${new URLSearchParams({ ...attemptInput, type: "trial", trialAttempt: attempt.id })}`);
    await expect(resumedRoom.locator("canvas").first()).toBeVisible({ timeout: 25_000 });
    expect(new URL(resumedRoom.url()).searchParams.get("trialAttempt")).toBe(attempt.id);
    await resumedRoom.close();
    const submitted = await guest.request.post(`${attemptApi}/${attempt.id}/submit`, {
      headers, data: { answers: { [exam.questions[0].id]: "2" } },
    });
    expect(submitted.status(), await submitted.text()).toBe(200);
    const draft = await page.request.post(trialApi, { headers, data: {
      requestId: randomUUID(), name: `${name} แบบร่าง`, source: { kind: "template", setId: created.examSetId },
    } });
    expect(draft.status(), await draft.text()).toBe(201);
    const copy = (await draft.json()).data as CreatedTrial;
    expect(copy.parts.map(({ title }) => title)).toEqual(["พาร์ทอ่าน", "พาร์ทเขียน"]);
    expect((await page.request.delete("/api/webb/admin/catalog", { headers, data: {
      productId: copy.productId, offerId: copy.offerId, examSetId: copy.examSetId,
    } })).status()).toBe(409);
    await page.reload();
    const deleteDraft = page.waitForResponse((item) => item.url().endsWith(`${trialApi}/${copy.offerId}`) && item.request().method() === "DELETE");
    await page.getByRole("button", { name: `ลบ ${copy.name}`, exact: true }).click();
    await page.getByRole("button", { name: "ลบถาวร", exact: true }).click();
    const removed = await deleteDraft;
    expect(removed.status(), await removed.text()).toBe(200);
    const replay = await page.request.delete(`${trialApi}/${copy.offerId}`, { headers, data: { examSetId: copy.examSetId } });
    expect(replay.status()).toBe(200);
    const sets = await db.query("select id from webb_exam_sets where id = $1", [copy.examSetId]);
    const attempts = await db.query('select "examVersionId" from webb_trial_attempts where id = $1', [attempt.id]);
    expect(sets.rowCount).toBe(0);
    expect(attempts.rows[0].examVersionId).toBe(exam.versionId);

    const draftVersion = await page.request.post("/api/webb/admin/exam-versions", { headers, data: {
      examSetId: created.examSetId, productId: created.productId, versionLabel: "Mixed trial",
      parts: created.parts.map((part, index) => ({
        partId: part.id, partCode: part.code, title: part.title, ordinal: index + 1,
        contentMode: index === 0 ? "pdf" : "structured",
      })),
    } });
    expect(draftVersion.status(), await draftVersion.text()).toBe(201);
    const { examVersionId } = (await draftVersion.json()).data.manifest;
    const storedQuestion = await page.request.put(`/api/webb/admin/exam-versions/${examVersionId}/questions`, { headers, data: {
      questions: [{
        id: randomUUID(), partId: created.parts[1].id, ordinal: 1,
        content: { schemaVersion: 1, prompt: "โจทย์ Structured จาก Version", responseType: "single",
          choices: [{ id: "c1", text: "ตัวเลือก ก" }, { id: "c2", text: "ตัวเลือก ข" }] },
      }],
    } });
    expect(storedQuestion.status(), await storedQuestion.text()).toBe(200);
    const upload = await page.request.post("/api/webb/admin/exam-artifacts", { headers, multipart: {
      examVersionId, partId: created.parts[0].id,
      file: { name: "tgat1-set-04.pdf", mimeType: "application/pdf", buffer: pdf },
    } });
    expect(upload.status(), await upload.text()).toBe(201);
    await page.reload();
    await page.getByRole("button", { name: `Preview ${renamed}`, exact: true }).click();
    await expect(preview.locator("canvas").first()).toBeVisible();
    await preview.getByRole("button", { name: "ถัดไป", exact: true }).click();
    await expect(preview.getByText("โจทย์ Structured จาก Version")).toBeInViewport();
    await preview.getByRole("button", { name: "ข้อ 1 ตัวเลือก 2", exact: true }).click();
    await expect(preview.getByRole("button", { name: "ข้อ 1 ตัวเลือก 2", exact: true })).toHaveAttribute("aria-pressed", "true");
    await preview.getByRole("button", { name: "ย้อนกลับ", exact: true }).click();
    await expect(preview.locator("canvas").first()).toBeInViewport();

    const mixedActive = await status("ACTIVE");
    expect(mixedActive.status(), await mixedActive.text()).toBe(200);
    const mobile = await anotherGuest.newPage();
    await mobile.setViewportSize({ width: 402, height: 860 });
    await mobile.goto(`/webb/exam?${new URLSearchParams({ ...attemptInput, type: "trial" })}`);
    await expect(mobile.locator("canvas").first()).toBeVisible({ timeout: 25_000 });
    await mobile.getByRole("button", { name: "ถัดไป", exact: true }).click();
    await expect(mobile.getByText("โจทย์ Structured จาก Version")).toBeInViewport();
    const choice = mobile.getByRole("button", { name: "ข้อ 1 ตัวเลือก 2", exact: true });
    await choice.click();
    await expect(choice).toHaveAttribute("aria-pressed", "true");
  } finally {
    try {
      if (createdOfferId) await db.query("UPDATE webb_offers SET status = 'INACTIVE' WHERE id = $1", [createdOfferId]);
      await db.query(`UPDATE webb_products p SET "isTrial" = true, "isActive" = prior."isActive"
        FROM jsonb_to_recordset($1::jsonb) AS prior(id text, "isActive" boolean) WHERE p.id = prior.id`,
      [JSON.stringify(restoredProducts)]);
    } finally {
      await Promise.all([guest.close(), anotherGuest.close(), reader.close(), db.end()]);
    }
  }
});

test("create and open a standalone trial without taxonomy or a template", async ({ baseURL, browser, page }) => {
  test.setTimeout(60_000);
  const origin = new URL(baseURL!).origin;
  expect(new URL(origin).hostname).toMatch(/^(localhost|127\.0\.0\.1)$/);
  const connectionString = process.env.DATABASE_URL!;
  const database = new URL(connectionString);
  expect(database.hostname).toMatch(/^(localhost|127\.0\.0\.1)$/);
  expect(database.pathname).toBe(`/${expectedWebbE2eDatabaseName()}`);
  const db = new Client({ connectionString });
  await db.connect();
  const guest = await browser.newContext();
  const headers = { origin };
  let createdOfferId: string | undefined;
  const name = `E2E Standalone Trial ${randomUUID().slice(0, 8)}`;
  const taxonomyRequests: string[] = [];
  page.on("request", (request) => {
    if (new URL(request.url()).pathname === "/api/webb/admin/taxonomy") taxonomyRequests.push(request.url());
  });

  try {
    await login(page.request, origin, process.env.WEBB_E2E_ADMIN_USERNAME!);
    await page.goto(pagePath, { waitUntil: "domcontentloaded" });
    const add = page.getByRole("button", { name: "เพิ่มชุดทดลอง", exact: true });
    const editor = page.getByRole("form", { name: "คลังข้อสอบและเฉลยคำตอบ" });
    const nameField = editor.getByLabel("ชื่อชุดทดลอง", { exact: true });
    const save = editor.getByRole("button", { name: "บันทึกทั้งหมด", exact: true });
    await add.click();
    await nameField.fill("ยกเลิกชุดทดลอง");
    await editor.getByRole("button", { name: "กลับรายการ", exact: true }).click();
    await expect(add).toBeVisible();
    await add.click();
    await expect(nameField).toHaveValue("");
    await expect(save).toBeDisabled();
    await expect(editor.getByText(/หมวดและพาร์ท|กำหนดพาร์ทเอง|ใช้ชุดต้นแบบ|หมวดหรือวิชา|รหัสพาร์ท|ชื่อพาร์ท|เพิ่มพาร์ท/)).toHaveCount(0);
    await expect(page.getByLabel("เลือกไฟล์ PDF ข้อสอบ", { exact: true })).toBeEnabled();
    await nameField.fill(name);
    await fillPdfPart(page, editor);

    const create = page.waitForResponse((response) => response.url().endsWith(trialApi) && response.request().method() === "POST");
    const savePdf = page.waitForResponse((response) => response.url().endsWith("/content-save") && response.request().method() === "POST");
    await save.click();
    const creation = await create;
    expect(creation.status(), await creation.text()).toBe(201);
    const payload = creation.request().postDataJSON();
    expect(payload).toEqual({ name, requestId: expect.any(String) });
    const created = (await creation.json()).data as CreatedTrial;
    createdOfferId = created.offerId;
    expect(created.parts).toHaveLength(1);
    const saved = await savePdf;
    expect(saved.status(), await saved.text()).toBe(200);
    await expect(nameField).toHaveValue(name);
    await expect(editor.getByRole("spinbutton", { name: "จำนวนข้อ", exact: true })).toHaveValue("1");
    expect(taxonomyRequests).toEqual([]);

    const placement = await db.query('select "familyId", "subjectId" from webb_exam_sets where id = $1', [created.examSetId]);
    expect(placement.rows).toEqual([{ familyId: null, subjectId: null }]);
    const offers = await db.query('select id from webb_offers where "productId" = $1', [created.productId]);
    expect(offers.rows).toEqual([{ id: created.offerId }]);
    const replay = await page.request.post(trialApi, { headers, data: payload });
    expect(replay.status(), await replay.text()).toBe(200);
    expect((await replay.json()).data.examSetId).toBe(created.examSetId);
    expect((await page.request.post(trialApi, { headers, data: { requestId: randomUUID(), name } })).status()).toBe(409);

    const active = await page.request.patch(`${trialApi}/${created.offerId}/status`, {
      headers, data: { status: "ACTIVE", examSetId: created.examSetId },
    });
    expect(active.status(), await active.text()).toBe(200);
    const listed = await guest.request.get(guestCatalog);
    expect(listed.status(), await listed.text()).toBe(200);
    const trial = (await listed.json()).data.find((item: { offerId: string }) => item.offerId === created.offerId);
    expect(trial.questionCount).toBe(1);
    expect(trial.parts.map(({ id }: { id: string }) => id)).toEqual([created.parts[0].id]);
    const started = await guest.request.post(attemptApi, { headers, data: { product: trial.productId, set: trial.set } });
    expect(started.status(), await started.text()).toBe(201);
  } finally {
    try {
      if (createdOfferId) await db.query("UPDATE webb_offers SET status = 'INACTIVE' WHERE id = $1", [createdOfferId]);
    } finally {
      await Promise.all([guest.close(), db.end()]);
    }
  }
});
