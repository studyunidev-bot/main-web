import { expectedWebbE2eDatabaseName } from "./support/database-target";
import { expect, test } from '@playwright/test';
import { randomUUID } from 'node:crypto';
import * as dotenv from 'dotenv';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { Client } from 'pg';
import { registerFreshStudent } from './support/register-fresh-student';
import { computeExamVersionManifestHash } from '../../src/components/webb/student/exam-version-contract';

dotenv.config({ path: path.resolve(process.cwd(), '.env.e2e.local') });
dotenv.config({ path: path.resolve(process.cwd(), '.env.local') });

const adminUsername = process.env.WEBB_E2E_ADMIN_USERNAME || 'webb-closeout-owner@example.invalid';
const adminPassword = process.env.WEBB_E2E_ADMIN_PASSWORD || '';

async function loginAdmin(request: import('@playwright/test').APIRequestContext, baseURL: string) {
  const csrfRes = await request.get(`${baseURL}/api/auth/csrf`);
  expect(csrfRes.status()).toBe(200);
  const { csrfToken } = await csrfRes.json();
  const loginRes = await request.post(`${baseURL}/api/auth/callback/credentials`, {
    form: { csrfToken, email: adminUsername, password: adminPassword, json: 'true' },
  });
  expect([200, 302]).toContain(loginRes.status());
}

async function cleanupSyntheticExamSet(db: Client, examSetId: string, offerId?: string) {
  await db.query('delete from "webb_trial_results" where "attemptId" in (select id from "webb_trial_attempts" where "examVersionId" in (select id from "webb_exam_versions" where "examSetId" = $1))', [examSetId]);
  await db.query('delete from "webb_trial_attempts" where "examVersionId" in (select id from "webb_exam_versions" where "examSetId" = $1)', [examSetId]);
  await db.query('delete from "webb_exam_version_artifacts" where "examVersionId" in (select id from "webb_exam_versions" where "examSetId" = $1)', [examSetId]);
  await db.query('delete from "webb_exam_answer_slots" where "examVersionId" in (select id from "webb_exam_versions" where "examSetId" = $1)', [examSetId]);
  await db.query('delete from "webb_exam_questions" where "examVersionId" in (select id from "webb_exam_versions" where "examSetId" = $1)', [examSetId]);
  await db.query('update "webb_exam_versions" set "answerKeyRevisionId" = null, "scoringRevisionId" = null where "examSetId" = $1', [examSetId]);
  await db.query('delete from "webb_answer_key_revisions" where "examVersionId" in (select id from "webb_exam_versions" where "examSetId" = $1)', [examSetId]);
  await db.query('delete from "webb_scoring_revisions" where "examVersionId" in (select id from "webb_exam_versions" where "examSetId" = $1)', [examSetId]);
  await db.query('delete from "webb_exam_version_parts" where "examVersionId" in (select id from "webb_exam_versions" where "examSetId" = $1)', [examSetId]);
  await db.query('delete from "webb_offer_sets" where "examSetId" = $1', [examSetId]);
  await db.query('delete from "webb_exam_versions" where "examSetId" = $1', [examSetId]);
  if (offerId) await db.query('delete from "webb_offers" where id = $1', [offerId]);
  await db.query('delete from "webb_exam_parts" where "examSetId" = $1', [examSetId]);
  await db.query('delete from "webb_system_settings" where "settingKey" like $1 or "settingKey" like $2 or "settingKey" like $3 or "settingKey" = $4', [
    `exam-part-settings:${examSetId}:%`,
    `exam-part-draft:${examSetId}:%`,
    `exam-part-draft-pdf:${examSetId}:%`,
    `exam-save-error:${examSetId}`,
  ]);
  await db.query('delete from "webb_exam_sets" where id = $1', [examSetId]);
}

test('Trial Save All persists edited content and retries only the name if renaming fails', async ({ baseURL, browser, page }) => {
  test.setTimeout(45_000);
  test.skip(!adminPassword, 'Requires WEBB_E2E_ADMIN_PASSWORD');
  const origin = new URL(baseURL!).origin;
  expect(new URL(origin).hostname).toMatch(/^(localhost|127\.0\.0\.1)$/);
  const database = new URL(process.env.DATABASE_URL!);
  expect(database.hostname).toMatch(/^(localhost|127\.0\.0\.1)$/);
  expect(database.pathname).toBe(`/${expectedWebbE2eDatabaseName()}`);
  const db = new Client({ connectionString: database.href });
  await db.connect();
  let fixture: { productId: string; offerId: string; examSetId: string; parts: { id: string }[] } | undefined;

  try {
    await loginAdmin(page.request, baseURL!);
    const duration = (await (await page.request.get('/api/webb/admin/trial-exams/duration')).json()).data.durationMinutes;
    const trialRows = (await (await page.request.get('/api/webb/exam/trial/catalog')).json()).data;
    const source = trialRows.find((row: { productId: string; set: string }) => row.productId === 'tgat1' && row.set === 'A');
    expect(source).toBeTruthy();
    const adminCatalog = (await (await page.request.get('/api/webb/admin/catalog')).json()).data;
    const product = adminCatalog.products.find((row: { trial?: boolean; offerId: string }) => row.trial && row.offerId === source.offerId);
    expect(product).toBeTruthy();
    const name = `E2E-Save-All-${Date.now()}`;
    const create = await page.request.post('/api/webb/admin/trial-exams', {
      headers: { origin }, data: { productId: product.id, sourceSetId: source.setId, name },
    });
    expect(create.status()).toBe(201);
    const created = (await create.json()).data as NonNullable<typeof fixture>;
    fixture = created;
    const partId = created.parts[0].id;
    const savePath = `/api/webb/admin/exam-sets/${created.examSetId}/content-save`;
    const initial = (await (await page.request.get(savePath)).json()).data;
    const seed = await page.request.post(savePath, { headers: { origin }, multipart: {
      partId, expectedActiveVersionId: initial.activeVersionId,
      settings: JSON.stringify({
        questionCount: 1, questionStart: 1, durationMinutes: 15, choiceCount: 4, scoreMaximum: 100,
        responseMode: 'single', answers: [{ value: '2', score: 1, type: 'single' }],
      }),
    } });
    expect(seed.status(), await seed.text()).toBe(200);

    await page.goto('/webb/admin/trial-exams');
    await page.getByPlaceholder('ค้นหาชุดข้อสอบหรือสินค้า').fill(name);
    await page.getByRole('row').filter({ hasText: name }).getByRole('button', { name: /^แก้ไข / }).click();
    const renamed = `${name} แก้ไข`;
    const nameField = page.getByRole('textbox', { name: 'ชื่อชุดทดลอง', exact: true });
    await nameField.fill(renamed);
    await page.getByRole('spinbutton', { name: 'คะแนนเต็ม', exact: true }).fill('80');
    await page.getByRole('combobox', { name: 'รูปแบบตอบข้อ 1', exact: true }).click();
    await page.getByRole('option', { name: 'เลือกหลายคำตอบ', exact: true }).click();
    await page.getByRole('textbox', { name: 'เฉลยข้อ 1', exact: true }).fill('2,3');
    await page.getByRole('button', { name: 'จัดการหมวด', exact: true }).click();
    const categoryDialog = page.getByRole('dialog', { name: 'จัดการหมวดคะแนน', exact: true });
    await categoryDialog.getByRole('checkbox', { name: 'คิดคะแนนตามคะแนนเต็มของหมวด' }).check();
    await categoryDialog.getByRole('button', { name: 'เพิ่มหมวด', exact: true }).click();
    await categoryDialog.getByRole('textbox', { name: 'ชื่อหมวดคะแนน 1', exact: true }).fill('การตีความ');
    await categoryDialog.getByRole('spinbutton', { name: 'คะแนนเต็มหมวด 1', exact: true }).fill('80');
    await categoryDialog.getByRole('spinbutton', { name: 'จากข้อ', exact: true }).fill('1');
    const endQuestion = categoryDialog.getByRole('spinbutton', { name: 'ถึงข้อ', exact: true });
    await endQuestion.fill('2');
    await categoryDialog.getByRole('combobox', { name: 'หมวดคะแนนสำหรับช่วงข้อ', exact: true }).click();
    await page.getByRole('option', { name: 'การตีความ', exact: true }).click();
    const assignCategory = categoryDialog.getByRole('button', { name: 'กำหนดหมวด', exact: true });
    await assignCategory.click();
    await expect(categoryDialog.getByRole('alert')).toHaveText('ระบุช่วงเลขข้อที่มีเฉลยในพาร์ทนี้');
    await endQuestion.fill('1');
    await assignCategory.click();
    await expect(categoryDialog.getByText('1 ข้อ', { exact: true })).toBeVisible();
    await categoryDialog.getByRole('button', { name: 'ใช้รายการหมวด', exact: true }).click();
    await page.getByLabel('เลือกไฟล์ PDF ข้อสอบ', { exact: true }).setInputFiles('public/exams/tgat/tgat1-set-04.pdf');
    const hideLabels = page.getByRole('checkbox', { name: 'ซ่อนป้าย “หลายคำตอบ” รายข้อในกระดาษคำตอบ PDF' });
    await expect(hideLabels).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'บันทึกเฉลย', exact: true })).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'บันทึก PDF', exact: true })).toHaveCount(0);
    const renameUrl = `${baseURL}/api/webb/admin/trial-exams/${created.offerId}`;
    await page.route(renameUrl, (route) => route.fulfill({
      status: 503, json: { ok: false, error: 'บันทึกชื่อชุดทดลองไม่สำเร็จ กรุณาลองใหม่' },
    }), { times: 1 });
    let contentWrites = 0;
    page.on('request', (request) => {
      if (request.method() === 'POST' && new URL(request.url()).pathname === savePath) contentWrites += 1;
    });
    const saved = page.waitForResponse((response) => response.request().method() === 'POST' && new URL(response.url()).pathname === savePath);
    const saveButton = page.getByRole('button', { name: 'บันทึกทั้งหมด', exact: true });
    await saveButton.click();
    const response = await saved;
    expect(response.status(), await response.text()).toBe(200);
    expect((await response.json()).data.state).toBe('published');
    await expect(page.getByText(/บันทึกเนื้อหาข้อสอบแล้ว.*บันทึกชื่อชุดทดลองไม่สำเร็จ/)).toBeVisible();
    await expect(nameField).toHaveValue(renamed);
    const savedName = page.waitForResponse((response) => response.request().method() === 'PATCH' && response.url() === renameUrl);
    await saveButton.click();
    expect((await savedName).ok()).toBeTruthy();
    await page.reload();
    await expect(nameField).toHaveValue(renamed);
    expect(contentWrites).toBe(1);
    await expect(page.getByRole('spinbutton', { name: 'คะแนนเต็ม', exact: true })).toHaveValue('80');
    await expect(page.getByRole('link', { name: 'เปิดดู PDF', exact: true })).toBeVisible();
    await expect(hideLabels).toHaveCount(0);
    const readback = await page.request.get(`/api/webb/admin/exam-part-settings?${new URLSearchParams({ examSetId: created.examSetId, partId })}`);
    const settings = (await readback.json()).data;
    expect(settings).toMatchObject({ questionCount: 1, scoreMaximum: 80, categoryScoring: true,
      categories: [{ name: 'การตีความ', maxScore: 80 }], answers: [{ value: '2,3', score: 1, type: 'multiple' }] });
    expect(settings.answers[0].categoryId).toBe(settings.categories[0].id);
    const capturePreviewOpen = () => page.waitForResponse((entry) => entry.url().endsWith('/api/webb/admin/preview-rounds') && entry.request().method() === 'POST');
    const firstOpen = capturePreviewOpen();
    await page.getByRole('button', { name: 'Preview ข้อสอบ', exact: true }).click();
    const firstEntry = (await firstOpen).request().postDataJSON();
    const preview = page.getByRole('dialog', { name: /Preview ข้อสอบ/ });
    await expect(preview.locator('.wb-pdf-viewer canvas').first()).toBeVisible({ timeout: 20_000 });
    await expect(preview.locator('.wb-answer-row[data-response-type="multiple"]')).toHaveCount(1);
    await expect(preview.locator('.wb-answer-row').getByText('หลายคำตอบ', { exact: true })).toHaveCount(0);
    const previewChoices = preview.locator('#wb-answer-row-1').getByRole('button');
    await expect(previewChoices).toHaveCount(4);
    for (const choice of await previewChoices.all()) await choice.click();
    await expect(preview.locator('#wb-answer-row-1 [aria-pressed="true"]')).toHaveCount(4);
    const savedPreview = page.waitForResponse((entry) => entry.url().endsWith('/api/webb/admin/preview-rounds') &&
      entry.request().method() === 'PATCH' && entry.request().postDataJSON().answers?.['0']?.join(',') === '1,2,3');
    await previewChoices.first().click();
    await expect(preview.locator('#wb-answer-row-1 [aria-pressed="true"]')).toHaveCount(3);
    const previewRound = (await (await savedPreview).json()).data;
    expect(previewRound.answers).toEqual({ 0: ['1', '2', '3'] });
    const anonymous = await browser.newContext({ baseURL });
    try {
      expect((await anonymous.request.patch('/api/webb/admin/preview-rounds', {
        headers: { origin }, data: { roundId: previewRound.id, action: 'check' },
      })).status()).toBe(401);
    } finally {
      await anonymous.close();
    }
    const adminSecondDevice = await browser.newContext({ baseURL, storageState: await page.context().storageState() });
    try {
      const secondPage = await adminSecondDevice.newPage();
      await secondPage.goto(page.url());
      const reopened = secondPage.waitForResponse((entry) => entry.url().endsWith('/api/webb/admin/preview-rounds') && entry.request().method() === 'POST');
      await secondPage.getByRole('button', { name: 'Preview ข้อสอบ', exact: true }).click();
      const openResponse = await reopened;
      const freshPreview = (await openResponse.json()).data;
      expect(freshPreview.id).not.toBe(previewRound.id);
      expect(freshPreview.answers).toEqual({});
      expect(freshPreview.durationSeconds).toBe(duration * 60);
      expect(Date.parse(freshPreview.deadlineAt) - Date.parse(freshPreview.startedAt)).toBe(freshPreview.durationSeconds * 1000);
      const freshRow = secondPage.getByRole('dialog', { name: /Preview ข้อสอบ/ }).locator('#wb-answer-row-1');
      await expect(freshRow).toBeVisible();
      await expect(freshRow.locator('[aria-pressed="true"]')).toHaveCount(0);
      const replay = await secondPage.request.post('/api/webb/admin/preview-rounds', {
        headers: { origin }, data: openResponse.request().postDataJSON(),
      });
      expect((await replay.json()).data).toMatchObject({ id: freshPreview.id, deadlineAt: freshPreview.deadlineAt });
      const lateReplay = await page.request.post('/api/webb/admin/preview-rounds', { headers: { origin }, data: firstEntry });
      expect((await lateReplay.json()).data).toMatchObject({ id: previewRound.id, status: 'superseded', answers: previewRound.answers });
      const oldSave = await page.request.patch('/api/webb/admin/preview-rounds', {
        headers: { origin }, data: { action: 'save', roundId: previewRound.id, revision: previewRound.revision, answers: { 0: '0' } },
      });
      expect(oldSave.status()).toBe(409);
      const freshStatus = await secondPage.request.patch('/api/webb/admin/preview-rounds', {
        headers: { origin }, data: { action: 'check', roundId: freshPreview.id },
      });
      expect((await freshStatus.json()).data).toMatchObject({ id: freshPreview.id, status: 'in_progress', answers: {} });
    } finally {
      await adminSecondDevice.close();
    }
    await page.reload();
    await page.getByRole('button', { name: 'Preview ข้อสอบ', exact: true }).click();
    await expect(preview.locator('#wb-answer-row-1')).toBeVisible();
    await expect(preview.locator('#wb-answer-row-1 [aria-pressed="true"]')).toHaveCount(0);
    await preview.getByRole('button', { name: 'กลับหน้ารายการ', exact: true }).click();
    let finishPdfLoad = () => {};
    const pdfLoading = new Promise<void>((resolve) => { finishPdfLoad = resolve; });
    await page.route('**/api/webb/exam/artifacts?*', async (route) => {
      await pdfLoading;
      await route.fulfill({ status: 404 });
    }, { times: 1 });
    const beforeExpiredOpen = capturePreviewOpen();
    await page.getByRole('button', { name: 'Preview ข้อสอบ', exact: true }).click();
    const previousPreview = (await (await beforeExpiredOpen).json()).data;
    await expect(preview.locator('#wb-answer-row-1')).toBeVisible();
    await expect(preview.locator('#wb-answer-row-1 [aria-pressed="true"]')).toHaveCount(0);
    try {
      await expect(preview.getByText('กำลังโหลดเอกสาร…', { exact: true }).first()).toBeVisible();
    } finally {
      finishPdfLoad();
    }
    await expect(preview.getByRole('alert').filter({ hasText: 'เปิดเอกสารไม่สำเร็จ' })).toBeVisible();
    await preview.getByRole('button', { name: 'กลับหน้ารายการ', exact: true }).click();
    await db.query(`update webb_preview_rounds set "startedAt" = now() - interval '5 minutes', "deadlineAt" = now() - interval '1 second' where id = $1`, [previousPreview.id]);
    const afterExpiredOpen = capturePreviewOpen();
    await page.getByRole('button', { name: 'Preview ข้อสอบ', exact: true }).click();
    const afterExpired = (await (await afterExpiredOpen).json()).data;
    expect(afterExpired.id).not.toBe(previousPreview.id);
    expect(afterExpired.status).toBe('in_progress');
    expect(Date.parse(afterExpired.deadlineAt) - Date.parse(afterExpired.startedAt)).toBe(afterExpired.durationSeconds * 1000);
    await expect(preview.locator('#wb-answer-row-1')).toBeVisible();
    await expect(preview.locator('#wb-answer-row-1 [aria-pressed="true"]')).toHaveCount(0);
    await preview.getByRole('button', { name: 'กลับหน้ารายการ', exact: true }).click();
    expect((await db.query('select count(*)::int as count from webb_trial_attempts where "examVersionId" = $1', [previewRound.examVersionId])).rows[0].count).toBe(0);
    expect((await page.request.patch(`/api/webb/admin/trial-exams/${created.offerId}/status`, {
      headers: { origin }, data: { status: 'ACTIVE' },
    })).ok()).toBeTruthy();

    const guest = await browser.newPage({ baseURL });
    try {
      const { data: offerings } = await (await guest.request.get('/api/webb/exam/trial/catalog')).json();
      const updated = offerings.find((offering: { offerId: string }) => offering.offerId === created.offerId);
      expect(updated).toMatchObject({ set: name, title: renamed, scoreMaximum: 80 });
      const params = new URLSearchParams({ product: source.productId, set: name, type: 'trial', back: 'home' });
      await guest.goto(`/webb/rules?${params}`);
      await expect(guest.getByRole('heading', { name: updated.displayTitle || renamed, exact: true })).toBeVisible();
      await expect(guest.locator('.wb-rules-facts')).toContainText('80 คะแนน');
      await guest.getByRole('button', { name: 'เริ่มทำข้อสอบ', exact: true }).click();
      await guest.getByRole('button', { name: /รับทราบเริ่มทำข้อสอบ/ }).click();
      await expect(guest.locator('.wb-pdf-viewer canvas').first()).toBeVisible({ timeout: 20_000 });
      await expect(guest.locator('.wb-answer-row[data-response-type="multiple"]')).toHaveCount(1);
      await expect(guest.locator('.wb-answer-row').getByText('หลายคำตอบ', { exact: true })).toHaveCount(0);
      const guestChoices = guest.locator('#wb-answer-row-1').getByRole('button');
      await expect(guestChoices).toHaveCount(4);
      const savedChoices = guest.waitForResponse((response) => {
        const request = response.request();
        return request.method() === 'PATCH' && /\/api\/webb\/exam\/trial\/attempts\/[^/]+$/.test(new URL(response.url()).pathname) &&
          Object.values(request.postDataJSON().answers).some((value) => Array.isArray(value) && value.length === 4);
      });
      for (const choice of await guestChoices.all()) await choice.click();
      await expect(guest.locator('#wb-answer-row-1 [aria-pressed="true"]')).toHaveCount(4);
      expect((await savedChoices).ok()).toBeTruthy();
      const guestExamUrl = guest.url();
      await guest.goBack({ waitUntil: 'domcontentloaded' });
      await expect(guest).toHaveURL(/\/webb\/rules/);
      const reopenedTrial = guest.waitForResponse((entry) => entry.url().endsWith('/api/webb/exam/trial/attempts') && entry.request().method() === 'POST');
      await guest.goto(guestExamUrl);
      const reopenedResponse = await reopenedTrial;
      const newTrial = (await reopenedResponse.json()).data;
      const oldTrialId = new URL(guestExamUrl).searchParams.get('trialAttempt');
      expect(newTrial.attempt.id).not.toBe(oldTrialId);
      expect(newTrial.answers).toEqual({});
      expect(newTrial.attempt.durationSeconds).toBe(duration * 60);
      expect(Date.parse(newTrial.attempt.deadlineAt) - Date.parse(newTrial.attempt.startedAt)).toBe(newTrial.attempt.durationSeconds * 1000);
      await expect(guest.locator('#wb-answer-row-1')).toBeVisible();
      await expect(guest.locator('#wb-answer-row-1 [aria-pressed="true"]')).toHaveCount(0);
      const oldTrial = await db.query('select status, "answersJson" from webb_trial_attempts where id = $1', [oldTrialId]);
      expect(oldTrial.rows[0].status).toBe('superseded');
      expect(Object.values(oldTrial.rows[0].answersJson)).toEqual([['1', '2', '3', '4']]);
      const replay = await guest.request.post('/api/webb/exam/trial/attempts', {
        headers: { origin }, data: reopenedResponse.request().postDataJSON(),
      });
      expect((await replay.json()).data.attempt).toMatchObject({ id: newTrial.attempt.id, deadlineAt: newTrial.attempt.deadlineAt });
      await guest.context().setOffline(true);
      await guest.context().setOffline(false);
      expect(new URL(guest.url()).searchParams.get('trialAttempt')).toBe(newTrial.attempt.id);
      await guest.getByRole('button', { name: 'ส่งคำตอบ', exact: true }).click();
      await guest.getByRole('button', { name: 'ยืนยันส่งคำตอบ', exact: true }).click();
      await guest.waitForURL(`${baseURL}/webb`);

      await guest.goto(`/webb/exam?${params}`);
      await expect(guest).toHaveURL(/trialAttempt=/);
      const expiredId = new URL(guest.url()).searchParams.get('trialAttempt');
      await guest.goto('/webb');
      await db.query(`update webb_trial_attempts set "deadlineAt" = now() - interval '1 second' where id = $1`, [expiredId]);
      await guest.goto(`/webb/exam?${params}`);
      await expect(guest).toHaveURL(/trialAttempt=/);
      expect(new URL(guest.url()).searchParams.get('trialAttempt')).not.toBe(expiredId);
      await expect(guest.locator('#wb-answer-row-1')).toBeVisible();
      await expect(guest.locator('#wb-answer-row-1 [aria-pressed="true"]')).toHaveCount(0);
      expect((await db.query('select status from webb_trial_attempts where id = $1', [expiredId])).rows[0].status).toBe('superseded');
    } finally {
      await guest.context().close();
    }
  } finally {
    try {
      if (fixture) await cleanupSyntheticExamSet(db, fixture.examSetId, fixture.offerId);
    } finally {
      await db.end();
    }
  }
});

test('publishing a new trial Version preserves an active round and applies to the next round', async ({ playwright, baseURL, browser }) => {
  test.setTimeout(90_000);
  test.skip(!adminPassword, 'Requires WEBB_E2E_ADMIN_PASSWORD');
  const origin = new URL(baseURL!).origin;
  expect(new URL(origin).hostname).toMatch(/^(localhost|127\.0\.0\.1)$/);
  const database = new URL(process.env.DATABASE_URL!);
  expect(database.hostname).toMatch(/^(localhost|127\.0\.0\.1)$/);
  expect(database.pathname).toBe(`/${expectedWebbE2eDatabaseName()}`);
  const db = new Client({ connectionString: database.href });
  await db.connect();

  const adminCtx = await playwright.request.newContext({ baseURL });
  const guestACtx = await playwright.request.newContext({ baseURL });
  const guestBCtx = await playwright.request.newContext({ baseURL });
  let createdSetId = '';
  let createdOfferId = '';

  try {
    await loginAdmin(adminCtx, baseURL!);
    const catalogRes = await adminCtx.get(`${baseURL}/api/webb/admin/catalog`);
    expect(catalogRes.status()).toBe(200);
    const catalogData = (await catalogRes.json()).data as {
      products: Array<{ id: string; trial?: boolean; examSetId?: string }>;
      examSets: Array<{ id: string; parts?: Array<{ id: string }> }>;
    };
    const trialProduct = catalogData.products.find((p) => p.trial);
    expect(trialProduct).toBeTruthy();
    const sourceSet = catalogData.examSets.find((s) => s.id === trialProduct!.examSetId && (s.parts?.length ?? 0) > 0);
    expect(sourceSet).toBeTruthy();

    const uniqueName = `E2E-Trial-${Date.now()}`;
    const createRes = await adminCtx.post(`${baseURL}/api/webb/admin/trial-exams`, {
      headers: { origin },
      data: { productId: trialProduct!.id, sourceSetId: sourceSet!.id, name: uniqueName },
    });
    expect(createRes.status()).toBe(201);
    const created = (await createRes.json()).data as {
      productId: string;
      offerId: string;
      examSetId: string;
      name: string;
      parts: Array<{ id: string; code: string; title: string }>;
    };
    createdSetId = created.examSetId;
    createdOfferId = created.offerId;
    const part = created.parts[0];

    // 1) Save incomplete answers + NO PDF while offer status is still DRAFT
    const initialContentGet = await adminCtx.get(`${baseURL}/api/webb/admin/exam-sets/${createdSetId}/content-save`);
    expect(initialContentGet.status()).toBe(200);
    const v1Id = ((await initialContentGet.json()).data.activeVersionId) as string;
    expect(v1Id).toBeTruthy();

    const initial = (await db.query('select "manifest", "contentHash" from "webb_exam_versions" where id = $1', [v1Id])).rows[0];
    const legacyManifest = { ...initial.manifest };
    delete legacyManifest.contentHash;
    delete legacyManifest.contentHashVersion;
    delete legacyManifest.activationMode;
    legacyManifest.manifestHash = await computeExamVersionManifestHash(legacyManifest);
    await db.query('update "webb_exam_versions" set manifest = $2, "manifestHash" = $3 where id = $1', [v1Id, legacyManifest, legacyManifest.manifestHash]);

    const noPdfForm = new FormData();
    noPdfForm.set('partId', part.id);
    noPdfForm.set('expectedActiveVersionId', v1Id);
    noPdfForm.set('settings', JSON.stringify({
      questionCount: 5,
      questionStart: 1,
      durationMinutes: 15,
      choiceCount: 4,
      scoreMaximum: 100,
      responseMode: 'single',
      answers: [{ value: '1', score: 1, type: 'single' }], // incomplete: 1 of 5
    }));
    const saveNoPdfRes = await adminCtx.post(`${baseURL}/api/webb/admin/exam-sets/${createdSetId}/content-save`, {
      headers: { origin },
      multipart: {
        partId: part.id,
        expectedActiveVersionId: v1Id,
        settings: JSON.stringify({
          questionCount: 5,
          questionStart: 1,
          durationMinutes: 15,
          choiceCount: 4,
          scoreMaximum: 100,
          responseMode: 'single',
          answers: [{ value: '1', score: 1, type: 'single' }],
        }),
      },
    });
    expect(saveNoPdfRes.status(), await saveNoPdfRes.text()).toBe(200);
    const saveNoPdfBody = await saveNoPdfRes.json();
    expect(saveNoPdfBody.ok).toBe(true);
    expect(saveNoPdfBody.data.state).toBe('published');
    const v2Id = saveNoPdfBody.data.versionId as string;
    const legacy = (await db.query('select "manifest", "contentHash" from "webb_exam_versions" where id = $1', [v1Id])).rows[0];
    expect(legacy).toEqual({ manifest: legacyManifest, contentHash: initial.contentHash });
    const latest = (await db.query('select "manifest", "contentHash" from "webb_exam_versions" where id = $1', [v2Id])).rows[0];
    expect(latest.manifest.contentHashVersion).toBe(2);
    expect(latest.manifest.contentHash).toBe(latest.contentHash);

    // Activate offer on storefront
    const activateRes = await adminCtx.patch(`${baseURL}/api/webb/admin/trial-exams/${createdOfferId}/status`, {
      headers: { origin },
      data: { status: 'ACTIVE' },
    });
    expect(activateRes.status()).toBe(200);

    // Catalog should show questionCount: 0 and examPdfUrl: "" (no fabricated questions)
    const trialCatalogNoPdf = await (await guestACtx.get(`${baseURL}/api/webb/exam/trial/catalog`)).json();
    const offeringNoPdf = trialCatalogNoPdf.data.find((o: any) => o.set === uniqueName);
    expect(offeringNoPdf).toBeTruthy();
    expect(offeringNoPdf.questionCount).toBe(0);
    expect(offeringNoPdf.examPdfUrl).toBe('');

    // Guest browser opens the no-PDF trial set -> clear empty state, zero fake questions, can submit
    const noPdfBrowserCtx = await browser.newContext();
    try {
      const page = await noPdfBrowserCtx.newPage();
      await page.goto(`${baseURL}/webb/rules?product=tgat1&set=${encodeURIComponent(uniqueName)}&type=trial&back=home`);
      await expect(page.getByText('ชุดทดลองนี้ยังไม่มีไฟล์ข้อสอบ PDF หรือคำถามที่บันทึกไว้')).toBeVisible();
      const examType = page.locator('.wb-rules-facts article').filter({ hasText: 'ประเภทข้อสอบ' }).locator('b');
      await expect(examType).toHaveText('ปรนัย 4 ตัวเลือก');
      await page.getByRole('button', { name: 'เริ่มทำข้อสอบ' }).click();
      await page.getByRole('button', { name: /รับทราบเริ่มทำข้อสอบ|รับทราบ ทำข้อสอบต่อ/ }).click();
      await page.waitForURL('**/webb/exam**');
      await expect(page.getByText('รายการนี้ยังไม่มี PDF หรือคำถามที่บันทึกไว้')).toBeVisible();
      await expect(page.getByText('รายการนี้ยังไม่มีคำถามหรือไฟล์ข้อสอบที่บันทึกไว้')).toBeVisible();
      await page.getByRole('button', { name: 'ส่งคำตอบ' }).click();
      await page.getByRole('button', { name: 'ยืนยันส่งคำตอบ' }).click();
      await page.waitForURL(`${baseURL}/webb`);
    } finally {
      await noPdfBrowserCtx.close();
    }

    // 2) Create a Structured Draft Version (v3) with 1 authored question
    const createStructuredRes = await adminCtx.post(`${baseURL}/api/webb/admin/exam-versions`, {
      headers: { origin },
      data: {
        productId: trialProduct!.id,
        examSetId: createdSetId,
        versionLabel: 'Structured Rev',
        parts: [{ partId: part.id, partCode: part.code, title: part.title, ordinal: 1, contentMode: 'structured' }],
      },
    });
    expect(createStructuredRes.status()).toBe(201);
    const v3Id = ((await createStructuredRes.json()).data.manifest.examVersionId) as string;
    const structuredQuestionId = randomUUID();
    const putQuestionsRes = await adminCtx.put(`${baseURL}/api/webb/admin/exam-versions/${v3Id}/questions`, {
      headers: { origin },
      data: {
        questions: [{
          id: structuredQuestionId,
          partId: part.id,
          ordinal: 1,
          content: {
            schemaVersion: 1,
            prompt: 'คำถาม Structured ทดสอบ',
            responseType: 'single',
            choices: [
              { id: 'c1', text: 'ตัวเลือก ก' },
              { id: 'c2', text: 'ตัวเลือก ข' },
            ],
          },
        }],
      },
    });
    expect(putQuestionsRes.status(), await putQuestionsRes.text()).toBe(200);

    // Guest A starts attempt on Structured v3 and saves an answer
    const guestAStartRes = await guestACtx.post(`${baseURL}/api/webb/exam/trial/attempts`, {
      headers: { origin },
      data: { product: 'tgat1', set: uniqueName },
    });
    expect(guestAStartRes.status()).toBe(201);
    const guestAStart = (await guestAStartRes.json()).data;
    expect(guestAStart.exam.versionId).toBe(v3Id);
    expect(guestAStart.exam.questions).toHaveLength(1);
    expect(guestAStart.exam.questions[0].content.prompt).toBe('คำถาม Structured ทดสอบ');
    const structuredBrowser = await browser.newContext({ baseURL });
    try {
      const page = await structuredBrowser.newPage();
      const query = new URLSearchParams({ product: 'tgat1', set: uniqueName, type: 'trial' });
      await page.goto(`/webb/exam?${query}`, { waitUntil: 'domcontentloaded' });
      const question = page.locator('.wb-pdf-question');
      await expect(question).toHaveCount(1);
      await expect(question).toContainText(guestAStart.exam.questions[0].content.prompt);
      await expect(page.locator('.wb-pdf-viewer canvas')).toHaveCount(0);
    } finally { await structuredBrowser.close(); }

    const guestAPatchRes = await guestACtx.patch(`${baseURL}/api/webb/exam/trial/attempts/${guestAStart.attempt.id}`, {
      headers: { origin },
      data: { expectedUpdatedAt: guestAStart.attempt.updatedAt, answers: { [structuredQuestionId]: 'c1' } },
    });
    expect(guestAPatchRes.status()).toBe(200);

    const unchanged = await guestACtx.post(`${baseURL}/api/webb/exam/trial/attempts`, {
      headers: { origin }, data: { product: 'tgat1', set: uniqueName },
    });
    expect(unchanged.status()).toBe(200);
    expect((await unchanged.json()).data).toMatchObject({
      attempt: { id: guestAStart.attempt.id, deadlineAt: guestAStart.attempt.deadlineAt },
      exam: { versionId: v3Id }, answers: { [structuredQuestionId]: 'c1' },
    });

    // 3) Admin saves PDF on top of latest Structured version (v3) -> creates new Version v4 with PDF!
    const pdfBytes = fs.readFileSync(path.resolve(process.cwd(), 'public/exams/tgat/tgat1-set-04.pdf'));
    const savePdfAfterStructuredRes = await adminCtx.post(`${baseURL}/api/webb/admin/exam-sets/${createdSetId}/content-save`, {
      headers: { origin },
      multipart: {
        partId: part.id,
        expectedActiveVersionId: v3Id,
        settings: JSON.stringify({
          questionCount: 4,
          questionStart: 1,
          durationMinutes: 15,
          choiceCount: 6,
          scoreMaximum: 100,
          responseMode: 'single',
          answers: [
            { value: '2/3', score: 2, type: 'single', scoring: {
              mode: 'linked', pairedOrdinal: 2,
              acceptedPairs: [{ q1: '2', q2: '3', score: 2 }, { q1: '5', q2: '4', score: 2 }],
            } },
            { value: '3', score: 1, type: 'single', scoring: { mode: 'single' } },
            { value: '1,6', score: 1, type: 'multiple', scoring: { mode: 'multiple' } },
            { value: '6', score: 1, type: 'single', scoring: { mode: 'weighted', weightedScores: { 3: 0.5, 6: 1 } } },
          ],
        }),
        pdf: { name: 'tgat1-sample.pdf', mimeType: 'application/pdf', buffer: pdfBytes },
      },
    });
    expect(savePdfAfterStructuredRes.status()).toBe(200);
    const savePdfBody = await savePdfAfterStructuredRes.json();
    expect(savePdfBody.ok).toBe(true);
    expect(savePdfBody.data.state).toBe('published');
    const v4Id = savePdfBody.data.versionId as string;
    expect(v4Id).not.toBe(v3Id);

    const staleWrite = await adminCtx.post(`${baseURL}/api/webb/admin/exam-sets/${createdSetId}/content-save`, {
      headers: { origin },
      multipart: {
        partId: part.id,
        expectedActiveVersionId: v3Id,
        settings: JSON.stringify({
          questionCount: 1, questionStart: 1, durationMinutes: 20, choiceCount: 4, scoreMaximum: 1,
          responseMode: 'single', answers: [],
        }),
      },
    });
    expect(staleWrite.status()).toBe(409);
    expect((await db.query('select value from webb_system_settings where "settingKey" = $1',
      [`exam-part-draft:${createdSetId}:${part.id}`])).rowCount).toBe(0);
    const currentSettings = await adminCtx.get(`${baseURL}/api/webb/admin/exam-part-settings?${new URLSearchParams({
      examSetId: createdSetId, partId: part.id,
    })}`);
    const savedSettings = (await currentSettings.json()).data;
    expect(savedSettings.questionCount).toBe(4);
    expect(savedSettings.choiceCount).toBe(6);
    expect(savedSettings.answers[0].scoring.acceptedPairs).toEqual([
      { q1: '2', q2: '3', score: 2 }, { q1: '5', q2: '4', score: 2 },
    ]);

    const newPart = await adminCtx.post(`${baseURL}/api/webb/admin/exam-sets/${createdSetId}/parts`, {
      headers: { origin },
      data: { productId: trialProduct!.id, code: 'unreferenced', title: 'พาร์ทใหม่ที่ยังไม่มีประวัติ' },
    });
    expect(newPart.status()).toBe(201);
    const newPartId = (await newPart.json()).data.id;
    const deletePart = (partId: string) => adminCtx.delete(`${baseURL}/api/webb/admin/exam-sets/${createdSetId}/parts`, {
      headers: { origin }, data: { partId },
    });
    expect((await deletePart(newPartId)).status()).toBe(200);
    expect((await deletePart(part.id)).status()).toBe(409);

    // Verify Guest A's existing in-progress attempt STILL has v3 Structured snapshot!
    const guestAReloadRes = await guestACtx.get(`${baseURL}/api/webb/exam/trial/attempts/${guestAStart.attempt.id}`);
    expect(guestAReloadRes.status()).toBe(200);
    const guestAReload = (await guestAReloadRes.json()).data;
    expect(guestAReload.exam.versionId).toBe(v3Id);
    expect(guestAReload.exam.questions).toHaveLength(1);
    expect(guestAReload.answers[structuredQuestionId]).toBe('c1');
    const v4Artifact = (await db.query(`select "artifactId" from webb_exam_version_artifacts
      where "examVersionId" = $1`, [v4Id])).rows[0];
    expect((await guestACtx.get(`${baseURL}/api/webb/exam/trial/artifacts?${new URLSearchParams({
      examVersionId: v4Id, artifactId: v4Artifact.artifactId,
    })}`)).status()).toBe(404);

    let guestANewAttemptId: string;
    {
      const guestABrowser = await browser.newContext();
      try {
        await guestABrowser.addCookies((await guestACtx.storageState()).cookies);
        const pageA = await guestABrowser.newPage();
        const startPath = `${baseURL}/api/webb/exam/trial/attempts`;
        const response = pageA.waitForResponse((entry) => entry.url() === startPath && entry.request().method() === 'POST');
        await pageA.goto(`${baseURL}/webb/exam?product=tgat1&set=${encodeURIComponent(uniqueName)}&type=trial`);
        const browserOpen = await response;
        expect(browserOpen.status()).toBe(201);
        const sameGuest = (await browserOpen.json()).data;
        guestANewAttemptId = sameGuest.attempt.id;
        expect(guestANewAttemptId).not.toBe(guestAStart.attempt.id);
        expect(sameGuest.exam.versionId).toBe(v4Id);
        expect(sameGuest.answers).toEqual({});
        await expect(pageA.locator('.wb-pdf-viewer canvas').first()).toBeVisible({ timeout: 20_000 });
        await expect(pageA.getByRole('button', { name: 'ข้อ 4 ตัวเลือก 6' })).toBeVisible();
        await expect(pageA.getByText('คำถาม Structured ทดสอบ')).toHaveCount(0);

        const oldAttempt = await db.query(`select status, "activeKey", "answersJson", "submittedAt"
          from webb_trial_attempts where id = $1`, [guestAStart.attempt.id]);
        expect(oldAttempt.rows).toEqual([{ status: 'superseded', activeKey: null, answersJson: { [structuredQuestionId]: 'c1' }, submittedAt: null }]);

        const selected = pageA.getByRole('button', { name: 'ข้อ 1 ตัวเลือก 2' });
        const saved = pageA.waitForResponse((entry) => entry.url().endsWith(`/trial/attempts/${guestANewAttemptId}`) && entry.request().method() === 'PATCH');
        await selected.click();
        expect((await saved).status()).toBe(200);
        const reentry = pageA.waitForResponse((entry) => entry.url() === startPath && entry.request().method() === 'POST');
        await pageA.reload();
        const refreshed = await reentry;
        expect(refreshed.status()).toBe(201);
        const fresh = (await refreshed.json()).data;
        expect(fresh.attempt.id).not.toBe(guestANewAttemptId);
        expect(fresh.answers).toEqual({});
        await expect(selected).toHaveAttribute('aria-pressed', 'false');
      } finally {
        await guestABrowser.close();
      }

      // Verify Guest B gets latest v4 PDF, answers, saves, submits, and is REJECTED from Guest A's attempt
      const guestBBrowser = await browser.newContext();
      const pageB = await guestBBrowser.newPage();
      await pageB.goto(`${baseURL}/webb/rules?product=tgat1&set=${encodeURIComponent(uniqueName)}&type=trial&back=home`);
      await expect(pageB.getByRole('button', { name: 'เริ่มทำข้อสอบ' })).toBeEnabled();
      await pageB.getByRole('button', { name: 'เริ่มทำข้อสอบ' }).click();
      await pageB.getByRole('button', { name: /รับทราบเริ่มทำข้อสอบ|รับทราบ ทำข้อสอบต่อ/ }).click();
      await pageB.waitForURL('**/webb/exam**');
      await expect(pageB.locator('.wb-pdf-viewer canvas').first()).toBeVisible({ timeout: 20_000 });
      await expect(pageB.getByRole('button', { name: 'ข้อ 4 ตัวเลือก 1' })).toBeVisible();
      await expect(pageB.getByRole('button', { name: 'ข้อ 5 ตัวเลือก 1' })).toHaveCount(0);
      await pageB.getByRole('button', { name: 'ข้อ 1 ตัวเลือก 2' }).click();
      await expect(pageB.locator('.wb-answer-panel-header em')).toHaveText('1');
      const lastChoice = pageB.getByRole('button', { name: 'ข้อ 3 ตัวเลือก 6' });
      const firstChoice = pageB.getByRole('button', { name: 'ข้อ 3 ตัวเลือก 1' });
      await firstChoice.click();
      await lastChoice.click();
      await expect(firstChoice).toHaveAttribute('aria-pressed', 'true');
      await expect(lastChoice).toHaveAttribute('aria-pressed', 'true');
      await pageB.getByRole('button', { name: 'ส่งคำตอบ' }).click();
      await pageB.getByRole('button', { name: 'ยืนยันส่งคำตอบ' }).click();
      await pageB.waitForURL(`${baseURL}/webb`);
      await guestBBrowser.close();
    }

    // Verify Guest B (another guest session) is rejected from reading/patching/submitting Guest A's attempt & PDF
    const guestBAttemptStart = await guestBCtx.post(`${baseURL}/api/webb/exam/trial/attempts`, {
      headers: { origin },
      data: { product: 'tgat1', set: uniqueName },
    });
    expect(guestBAttemptStart.status()).toBe(201);
    const guestBAttempt = (await guestBAttemptStart.json()).data;
    expect(guestBAttempt.exam.versionId).toBe(v4Id);

    expect((await guestBCtx.get(`${baseURL}/api/webb/exam/trial/attempts/${guestAStart.attempt.id}`)).status()).toBe(404);
    expect((await guestBCtx.patch(`${baseURL}/api/webb/exam/trial/attempts/${guestAStart.attempt.id}`, {
      headers: { origin },
      data: { expectedUpdatedAt: guestAStart.attempt.updatedAt, answers: {} },
    })).status()).toBe(404);
    expect((await guestBCtx.post(`${baseURL}/api/webb/exam/trial/attempts/${guestAStart.attempt.id}/submit`, {
      headers: { origin },
      data: { answers: {} },
    })).status()).toBe(404);
    expect((await guestBCtx.get(`${baseURL}/api/webb/exam/trial/attempts/${guestANewAttemptId}`)).status()).toBe(404);

    const adminBrowserContext = await browser.newContext();
    try {
      await adminBrowserContext.addCookies((await adminCtx.storageState()).cookies);
      const page = await adminBrowserContext.newPage();
      const openTrialEditor = async () => {
        await page.goto(`${baseURL}/webb/admin/trial-exams`, { waitUntil: 'domcontentloaded' });
        await page.getByPlaceholder('ค้นหาชุดข้อสอบหรือสินค้า').fill(uniqueName);
        await page.getByRole('row').filter({ hasText: uniqueName })
          .getByRole('button', { name: /^แก้ไข / }).click();
      };
      await openTrialEditor();
      const previewPath = '/api/webb/admin/preview-rounds';
      const previewStart = await adminCtx.post(previewPath, {
        headers: { origin }, data: { examSetId: createdSetId, kind: 'trial', versionId: v4Id },
      });
      expect(previewStart.ok(), await previewStart.text()).toBeTruthy();
      const priorPreview = (await previewStart.json()).data;
      expect(priorPreview.examVersionId).toBe(v4Id);
      const pairChoices = page.getByRole('combobox', { name: 'คำตอบข้อ 1', exact: true });
      await expect(pairChoices).toHaveCount(2, { timeout: 20_000 });
      await pairChoices.nth(1).click();
      await page.getByRole('option', { name: 'ตัวเลือก 6', exact: true }).click();
      await expect(pairChoices).toHaveCount(2);
      const save = page.waitForResponse((response) =>
        response.request().method() === 'POST' && response.url().endsWith(`/exam-sets/${createdSetId}/content-save`));
      await page.getByRole('button', { name: 'บันทึกทั้งหมด', exact: true }).click();
      const published = await save;
      expect(published.status()).toBe(200);
      const v5Id = (await published.json()).data.versionId;
      expect(v5Id).not.toBe(v4Id);
      const samePreview = await adminCtx.post(previewPath, {
        headers: { origin }, data: { examSetId: createdSetId, kind: 'trial', versionId: v5Id },
      });
      expect((await samePreview.json()).data).toMatchObject({
        id: priorPreview.id, examVersionId: v4Id, deadlineAt: priorPreview.deadlineAt,
      });
      const submitPreview = await adminCtx.patch(previewPath, {
        headers: { origin }, data: { action: 'submit', roundId: priorPreview.id, revision: priorPreview.revision, answers: {} },
      });
      expect((await submitPreview.json()).data.status).toBe('submitted');
      const freshPreview = await adminCtx.post(previewPath, {
        headers: { origin }, data: { examSetId: createdSetId, kind: 'trial', versionId: v4Id, restartFrom: priorPreview.id, entryId: randomUUID() },
      });
      expect((await freshPreview.json()).data).toMatchObject({ status: 'in_progress', examVersionId: v5Id, answers: {} });
      const settingsAfterEdit = (await (await adminCtx.get(`${baseURL}/api/webb/admin/exam-part-settings?${new URLSearchParams({
        examSetId: createdSetId, partId: part.id,
      })}`)).json()).data;
      expect(settingsAfterEdit.answers[0].scoring.acceptedPairs).toEqual([
        { q1: '2', q2: '3', score: 2 }, { q1: '6', q2: '4', score: 2 },
      ]);
      await openTrialEditor();
      await expect(pairChoices).toHaveCount(2);
    } finally {
      await adminBrowserContext.close();
    }
  } finally {
    if (createdSetId) await cleanupSyntheticExamSet(db, createdSetId, createdOfferId);
    await db.end();
    await adminCtx.dispose();
    await guestACtx.dispose();
    await guestBCtx.dispose();
  }
});

test('real exam PDF scrolling, slow load, upward threshold, and zero duplicate fetches', async ({ playwright, baseURL }) => {
  const origin = new URL(baseURL!).origin;
  const studentCtx = await playwright.request.newContext({ baseURL });
  const anonCtx = await playwright.request.newContext({ baseURL });
  const browser = await playwright.chromium.launch();

  try {
    await registerFreshStudent(studentCtx, baseURL!);
    const catalogRes = await studentCtx.get(`${baseURL}/api/webb/catalog`);
    const catalog = (await catalogRes.json()).data as Array<{
      product: { code: string };
      offer: { id: string; requiredParts?: string[]; quote?: string };
      examSet: { id: string };
      readiness: { purchasable: boolean };
    }>;
    const multiPartOffer = catalog.find((c) => c.readiness.purchasable && c.product.code === 'tgat-a-package');
    test.skip(!multiPartOffer, 'Requires purchasable multi-part tgat-a-package');

    const orderRes = await studentCtx.post(`${baseURL}/api/webb/orders`, {
      headers: { origin, 'idempotency-key': `pdf-real-${Date.now()}` },
      data: { items: [{ offerId: multiPartOffer!.offer.id, examSetId: multiPartOffer!.examSet.id, quote: multiPartOffer!.offer.quote }] },
    });
    expect(orderRes.status(), await orderRes.text()).toBe(201);
    const order = (await orderRes.json()).data;
    const payRes = await studentCtx.post(`${baseURL}/api/webb/orders/${order.id}/pay`, {
      headers: { origin },
      data: { outcome: 'success' },
    });
    expect(payRes.status()).toBe(200);

    const entitlements = (await (await studentCtx.get(`${baseURL}/api/webb/exam/entitlements`)).json()).data as Array<{ id: string; offerId?: string; offer?: { id: string } }>;
    const purchase = entitlements.find((e) => e.offerId === multiPartOffer!.offer.id || e.offer?.id === multiPartOffer!.offer.id) ?? entitlements[0];
    expect(purchase).toBeTruthy();

    const browserCtx = await browser.newContext();
    await browserCtx.addCookies((await studentCtx.storageState()).cookies);
    const page = await browserCtx.newPage();

    const pdfRequests: string[] = [];
    let delaySecondArtifact = true;
    await page.route('**/api/webb/student/exam-artifacts/*', async (route) => {
      const url = new URL(route.request().url());
      pdfRequests.push(url.pathname);
      if (delaySecondArtifact && pdfRequests.length === 2) {
        delaySecondArtifact = false;
        await new Promise((resolve) => setTimeout(resolve, 1200));
      }
      await route.continue();
    });

    await page.goto(`${baseURL}/webb/rules?product=tgat-a-package&set=A&purchaseId=${encodeURIComponent(purchase!.id)}&type=purchased`);
    await page.getByRole('button', { name: 'เริ่มทำข้อสอบ' }).click();
    await page.getByRole('button', { name: /รับทราบเริ่มทำข้อสอบ|รับทราบ ทำข้อสอบต่อ/ }).click();
    await page.waitForURL('**/webb/exam**');
    await expect(page.locator('[data-exam-section-index="0"] canvas').first()).toBeVisible({ timeout: 25_000 });

    // Anonymous request must still be rejected with 401
    expect((await anonCtx.get(`${baseURL}${pdfRequests[0]}`)).status()).toBe(401);

    // Click Next to Part 2 (slow PDF load!) -> stays on Part 2 and doesn't loop or jump back
    const sequence = page.locator('[data-testid="exam-document-sequence"]');
    await page.getByRole('button', { name: 'ถัดไป', exact: true }).click();
    await expect(page.locator('[data-exam-section-index="1"] canvas').first()).toBeVisible({ timeout: 25_000 });
    await expect(page.locator('.wb-answer-panel')).toContainText('TGAT2');

    // Slight upward scroll inside Part 2 does NOT switch back to Part 1
    await sequence.hover();
    await page.mouse.wheel(0, -100);
    await page.waitForTimeout(500);
    await expect(page.locator('.wb-answer-panel')).toContainText('TGAT2');

    // Scroll down to Part 3, then back up to Part 2 & Part 1 -> no duplicate downloads and no jump to top when scrolling up into Part 1 bottom
    await page.getByRole('button', { name: 'ถัดไป', exact: true }).click();
    await expect(page.locator('[data-exam-section-index="2"] canvas').first()).toBeVisible({ timeout: 25_000 });
    await expect(page.locator('.wb-answer-panel')).toContainText('TGAT3');

    await page.getByRole('button', { name: 'ย้อนกลับ', exact: true }).click();
    await expect(page.locator('[data-exam-section-index="1"] canvas').first()).toBeVisible({ timeout: 25_000 });
    await page.getByRole('button', { name: 'ย้อนกลับ', exact: true }).click();
    await expect(page.locator('[data-exam-section-index="0"] canvas').first()).toBeVisible({ timeout: 25_000 });

    // Scroll to bottom of Part 1, scroll into Part 2, then scroll up into bottom of Part 1 -> should stay near bottom of Part 1 (not jump to scrollTop = 0)
    await sequence.hover();
    await page.mouse.wheel(0, 10);
    await sequence.evaluate((c) => {
      const s0 = c.querySelector<HTMLElement>('[data-exam-section-index="0"]')!;
      c.scrollTop = s0.offsetHeight - 50;
    });
    await page.waitForTimeout(300);
    await sequence.evaluate((c) => {
      const s1 = c.querySelector<HTMLElement>('[data-exam-section-index="1"]')!;
      c.scrollTop += s1.getBoundingClientRect().top - c.getBoundingClientRect().top + 10;
    });
    await expect(page.locator('.wb-answer-panel')).toContainText('TGAT2');
    await sequence.evaluate((c) => {
      const s0 = c.querySelector<HTMLElement>('[data-exam-section-index="0"]')!;
      c.scrollTop += s0.getBoundingClientRect().bottom - c.getBoundingClientRect().bottom - 120;
    });
    await expect(page.locator('.wb-answer-panel')).toContainText('TGAT1');
    await expect(page.locator('[data-exam-section-index="0"] canvas').first()).toBeVisible({ timeout: 20_000 });
    await page.waitForTimeout(400);
    const scrollAfterBackUp = await sequence.evaluate((c) => c.scrollTop);
    expect(scrollAfterBackUp).toBeGreaterThan(500);

    // Every PDF artifact URL was requested at most once
    const counts = new Map<string, number>();
    for (const p of pdfRequests) counts.set(p, (counts.get(p) || 0) + 1);
    expect([...counts.values()].every((count) => count === 1)).toBeTruthy();

    await browserCtx.close();
  } finally {
    await browser.close();
    await studentCtx.dispose();
    await anonCtx.dispose();
  }
});

test('admin preview PDF scrolling, slow load, upward threshold, and zero duplicate fetches', async ({ playwright, baseURL }) => {
  test.skip(!adminPassword, 'Requires WEBB_E2E_ADMIN_PASSWORD');
  const adminCtx = await playwright.request.newContext({ baseURL });
  const anonCtx = await playwright.request.newContext({ baseURL });
  const browser = await playwright.chromium.launch();
  const origin = new URL(baseURL!).origin;
  let draftPartId = "";

  try {
    await loginAdmin(adminCtx, baseURL!);
    const current = await adminCtx.get(`${baseURL}/api/webb/admin/catalog?examSetId=tgat-a`);
    expect(current.status()).toBe(200);
    const catalog = (await current.json()).data;
    const set = catalog.examSets.find((entry: any) => entry.id === 'tgat-a' && entry.primaryOffer?.state === 'selected');
    const primary = catalog.products.find((entry: any) => entry.offerId === set?.primaryOffer.offerId);
    expect(primary).toBeTruthy();
    const draftPart = await adminCtx.post(`${baseURL}/api/webb/admin/exam-sets/tgat-a/parts`, {
      headers: { origin },
      data: { productId: primary.id, code: `preview-unqueued-${randomUUID()}`, title: 'พาร์ทใหม่ที่ยังไม่ได้ปรับใช้' },
    });
    expect(draftPart.status(), await draftPart.text()).toBe(201);
    draftPartId = (await draftPart.json()).data.id;
    const browserCtx = await browser.newContext();
    await browserCtx.addCookies((await adminCtx.storageState()).cookies);
    const page = await browserCtx.newPage();

    const pdfRequests: string[] = [];
    let delaySecondArtifact = true;
    await page.route('**/api/webb/exam/artifacts*', async (route) => {
      const url = new URL(route.request().url());
      const key = `${url.pathname}${url.search}`;
      pdfRequests.push(key);
      if (delaySecondArtifact && pdfRequests.length === 2) {
        delaySecondArtifact = false;
        await new Promise((resolve) => setTimeout(resolve, 1200));
      }
      await route.continue();
    });

    await page.goto(`${baseURL}/webb/admin/exam-catalog/tgat/tgat-a?tab=content`, { waitUntil: 'domcontentloaded' });
    const previewBtn = page.getByRole('button', { name: 'Preview ข้อสอบชุด A' });
    await expect(previewBtn).toBeVisible({ timeout: 45_000 });
    const opened = page.waitForResponse((entry) => entry.url().endsWith('/api/webb/admin/preview-rounds') && entry.request().method() === 'POST');
    await previewBtn.click();
    const round = (await (await opened).json()).data;
    if (round.status !== 'in_progress') await page.getByRole('button', { name: 'เริ่ม Preview ใหม่' }).click();

    await expect(page.locator('[data-exam-section-index="0"] canvas').first()).toBeVisible({ timeout: 25_000 });
    expect((await anonCtx.get(`${baseURL}${pdfRequests[0]}`)).status()).toBe(401);

    const sequence = page.locator('[data-testid="exam-document-sequence"]');
    await page.getByRole('button', { name: 'ถัดไป', exact: true }).click();
    await expect(page.locator('[data-exam-section-index="1"] canvas').first()).toBeVisible({ timeout: 25_000 });
    await expect(page.locator('.wb-answer-panel')).toContainText('TGAT2');

    // Slight upward scroll stays on TGAT2
    await sequence.hover();
    await page.mouse.wheel(0, -100);
    await page.waitForTimeout(500);
    await expect(page.locator('.wb-answer-panel')).toContainText('TGAT2');

    // Forward to TGAT3 and back to TGAT1
    await page.getByRole('button', { name: 'ถัดไป', exact: true }).click();
    await expect(page.locator('[data-exam-section-index="2"] canvas').first()).toBeVisible({ timeout: 25_000 });
    await page.getByRole('button', { name: 'ย้อนกลับ', exact: true }).click();
    await expect(page.locator('[data-exam-section-index="1"] canvas').first()).toBeVisible({ timeout: 25_000 });
    await page.getByRole('button', { name: 'ย้อนกลับ', exact: true }).click();
    await expect(page.locator('[data-exam-section-index="0"] canvas').first()).toBeVisible({ timeout: 25_000 });

    const counts = new Map<string, number>();
    for (const p of pdfRequests) counts.set(p, (counts.get(p) || 0) + 1);
    expect([...counts.values()].every((count) => count === 1)).toBeTruthy();

    await page.getByRole('button', { name: 'ทดสอบหมดเวลา', exact: true }).click();
    await expect(page.getByLabel('รายงานผลสอบ Preview')).toBeVisible({ timeout: 10_000 });

    await browserCtx.close();
  } finally {
    if (draftPartId) {
      const deleted = await adminCtx.delete(`${baseURL}/api/webb/admin/exam-sets/tgat-a/parts`, {
        headers: { origin }, data: { partId: draftPartId },
      });
      expect(deleted.status(), await deleted.text()).toBe(200);
    }
    await browser.close();
    await adminCtx.dispose();
    await anonCtx.dispose();
  }
});

