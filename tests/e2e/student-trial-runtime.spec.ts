import { expectedWebbE2eDatabaseName } from "./support/database-target";
import { test, expect } from '@playwright/test';
import * as dotenv from 'dotenv';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { Client } from 'pg';
import type { APIRequestContext } from '@playwright/test';
import { registerFreshStudent } from './support/register-fresh-student';

dotenv.config({ path: path.resolve(process.cwd(), '.env.e2e.local') });
dotenv.config({ path: path.resolve(process.cwd(), '.env.local') });

const baseURL = process.env.WEBB_E2E_BASE_URL || 'http://localhost:3003';

function isolatedDatabaseUrl() {
  const configured = dotenv.parse(fs.readFileSync(path.resolve(process.cwd(), '.env.e2e.local'), 'utf8')).DATABASE_URL;
  const local = dotenv.parse(fs.readFileSync(path.resolve(process.cwd(), '.env.local'), 'utf8')).DATABASE_URL;
  if (!configured) throw new Error('E2E DATABASE_URL is missing');
  const target = new URL(configured);
  if (configured !== local || target.hostname !== 'localhost' || decodeURIComponent(target.pathname.slice(1)) !== expectedWebbE2eDatabaseName()) {
    throw new Error('Refusing to run Trial E2E against a non-isolated database target');
  }
  return configured;
}

function answerFor(question: Record<string, any>) {
  const content = question.content;
  if (content.schemaVersion === 1) {
    const first = content.choices[0].id;
    return content.responseType === 'multiple' ? [first] : first;
  }
  if (content.response.type === 'single-choice' || content.response.type === 'multiple-choice') {
    const choiceBlock = content.blocks.find((block: Record<string, any>) => block.type === 'choice-set');
    const first = choiceBlock.choices[0].id;
    return content.response.type === 'multiple-choice'
      ? choiceBlock.choices.slice(0, content.response.config.minSelections ?? 1).map((choice: { id: string }) => choice.id)
      : first;
  }
  if (content.response.type === 'numeric') return 0;
  if (content.response.type === 'short-text') return 'E2E';
  return Object.fromEntries(content.response.config.responseIds.map((responseId: string) => [responseId, 'E2E']));
}

async function verifyDatabaseTarget(databaseUrl: string) {
  const client = new Client({ connectionString: databaseUrl });
  await client.connect();
  try {
    const result = await client.query('select current_database() as database, inet_server_port() as port');
    expect(result.rows[0]).toEqual({ database: expectedWebbE2eDatabaseName(), port: 5432 });
    return client;
  } catch (error) {
    await client.end();
    throw error;
  }
}

test.describe('Student Trial Runtime PostgreSQL lifecycle', () => {
test('persists answers, reconnects, submits once, enforces ownership and expiry', async ({ request, playwright, page }) => {
    const databaseUrl = isolatedDatabaseUrl();
    const db = await verifyDatabaseTarget(databaseUrl);
    let secondStudent: APIRequestContext | undefined;
    let adminContext: APIRequestContext | undefined;
    try {
    await registerFreshStudent(request, baseURL);

    const startResponse = await request.post(`${baseURL}/api/webb/exam/trial/attempts`, {
      headers: { origin: new URL(baseURL).origin },
      data: { product: 'tgat1', set: 'A' },
    });
    const startBody = await startResponse.json();
    expect(startResponse.status(), JSON.stringify(startBody)).toBe(201);
    const started = startBody.data;
    const attemptId = started.attempt.id as string;
    expect(started.attempt.status).toBe('in_progress');
    const trialCatalog = await (await request.get(`${baseURL}/api/webb/exam/trial/catalog`)).json();
    const targetOffering = trialCatalog.data.find((row: any) => row.productId === 'tgat1' && row.set === 'A');
    expect(targetOffering).toBeTruthy();
    expect(targetOffering.questionCount).toBe(started.exam.questions.length);
    expect(Boolean(targetOffering.parts[0]?.examPdfUrl)).toBe(started.exam.parts[0]?.contentMode === 'pdf');
    expect(Date.parse(started.attempt.deadlineAt) - Date.parse(started.attempt.startedAt)).toBe(started.attempt.durationSeconds * 1000);
    expect(started.exam.questions.length).toBeGreaterThan(0);

    const adminApi = await playwright.request.newContext({ baseURL });
    adminContext = adminApi;
    const csrfResponse = await adminApi.get(`${baseURL}/api/auth/csrf`);
    expect(csrfResponse.status()).toBe(200);
    const { csrfToken } = await csrfResponse.json();
    const adminLogin = await adminApi.post(`${baseURL}/api/auth/callback/credentials`, {
      form: {
        csrfToken,
        email: process.env.WEBB_E2E_ADMIN_USERNAME || process.env.WEBB_E2E_ADMIN_EMAIL || 'webb-closeout-owner@example.invalid',
        password: process.env.WEBB_E2E_ADMIN_PASSWORD || 'WebbCloseout2026!',
        json: 'true',
      },
    });
    expect([200, 302]).toContain(adminLogin.status());
    const binding = await db.query(
      'select os."examSetId", o."productId" from "webb_offer_sets" os join "webb_offers" o on o.id = os."offerId" join "webb_products" p on p.id = o."productId" join "webb_exam_sets" es on es.id = os."examSetId" where p.code = $1 and es.name = $2 limit 1',
      ['tgat1', 'A'],
    );
    expect(binding.rowCount).toBe(1);
    const adminVersionsResponse = await adminApi.get(
      `${baseURL}/api/webb/admin/exam-versions?examSetId=${encodeURIComponent(binding.rows[0].examSetId)}&productId=${encodeURIComponent(binding.rows[0].productId)}`,
    );
    expect(adminVersionsResponse.status()).toBe(200);
    const adminVersions = (await adminVersionsResponse.json()).data;
    const adminVersion = adminVersions.find((row: any) => row.manifest?.examVersionId === started.exam.versionId);
    expect(adminVersion).toBeTruthy();
    expect(adminVersion.manifest.parts.map(({ partId, title, ordinal, contentMode }: any) => ({ partId, title, ordinal, contentMode })))
      .toEqual(started.exam.parts.map(({ partId, title, ordinal, contentMode }: any) => ({ partId, title, ordinal, contentMode })));
    const adminQuestionsResponse = await adminApi.get(
      `${baseURL}/api/webb/admin/exam-versions/${encodeURIComponent(started.exam.versionId)}/questions`,
    );
    expect(adminQuestionsResponse.status()).toBe(200);
    const adminQuestions = (await adminQuestionsResponse.json()).data;
    const pdfPartIds = new Set(started.exam.parts.filter((part: any) => part.contentMode === 'pdf').map((part: any) => part.partId));
    const structuredQuestions = started.exam.questions.filter((question: any) => !pdfPartIds.has(question.partId));
    expect(adminQuestions).toEqual(structuredQuestions.map((question: any) => ({
      id: question.id, partId: question.partId, ordinal: question.ordinal, content: question.content,
    })));
    for (const partId of pdfPartIds) {
      const part = targetOffering.parts.find((row: any) => row.id === partId);
      const slots = started.exam.questions.filter((question: any) => question.partId === partId);
      expect(part.examPdfUrl).toBeTruthy();
      expect(adminVersion.manifest.artifacts.some((artifact: any) => artifact.partId === partId)).toBe(true);
      expect(slots.map((question: any) => question.ordinal)).toEqual(
        Array.from({ length: part.questionCount }, (_, index) => part.questionStart + index),
      );
    }
    expect(started.exam.durationSeconds).toBe(started.attempt.durationSeconds);

    const answer = answerFor(started.exam.questions[0]);
    const answers = { [started.exam.questions[0].id]: answer };
    const save = await request.patch(`${baseURL}/api/webb/exam/trial/attempts/${attemptId}`, {
      headers: { origin: new URL(baseURL).origin },
      data: { expectedUpdatedAt: started.attempt.updatedAt, answers },
    });
    expect(save.status(), await save.text()).toBe(200);

    const reconnect = await request.get(`${baseURL}/api/webb/exam/trial/attempts/${attemptId}`);
    expect(reconnect.status()).toBe(200);
    const loaded = (await reconnect.json()).data;
    expect(loaded.answers).toEqual(answers);
    expect(loaded.attempt.id).toBe(attemptId);

    const attemptRow = await db.query('select "studentId", "status", "answersJson", "examVersionId" from "webb_trial_attempts" where "id" = $1', [attemptId]);
    expect(attemptRow.rowCount).toBe(1);
    expect(attemptRow.rows[0].status).toBe('in_progress');
    expect(attemptRow.rows[0].answersJson).toEqual(answers);
    expect(attemptRow.rows[0].examVersionId).toBe(started.exam.versionId);

    secondStudent = await playwright.request.newContext({ baseURL });
    await registerFreshStudent(secondStudent, baseURL);
    expect((await secondStudent.get(`${baseURL}/api/webb/exam/trial/attempts/${attemptId}`)).status()).toBe(404);
    expect((await secondStudent.patch(`${baseURL}/api/webb/exam/trial/attempts/${attemptId}`, {
      headers: { origin: new URL(baseURL).origin }, data: { expectedUpdatedAt: loaded.attempt.updatedAt, answers },
    })).status()).toBe(404);
    expect((await secondStudent.post(`${baseURL}/api/webb/exam/trial/attempts/${attemptId}/submit`, {
      headers: { origin: new URL(baseURL).origin }, data: { answers },
    })).status()).toBe(404);

    const submit = await request.post(`${baseURL}/api/webb/exam/trial/attempts/${attemptId}/submit`, {
      headers: { origin: new URL(baseURL).origin }, data: { answers },
    });
    expect(submit.status()).toBe(200);
    const submitted = await submit.json();
    expect(submitted.data).toMatchObject({ submitted: true });
    expect(submitted.replayed).toBe(false);
    const replay = await request.post(`${baseURL}/api/webb/exam/trial/attempts/${attemptId}/submit`, {
      headers: { origin: new URL(baseURL).origin }, data: { answers },
    });
    expect(replay.status()).toBe(200);
    const replayBody = await replay.json();
    expect(replayBody.data).toMatchObject({ submitted: true });
    expect(replayBody.replayed).toBe(true);
    expect((await request.patch(`${baseURL}/api/webb/exam/trial/attempts/${attemptId}`, {
      headers: { origin: new URL(baseURL).origin }, data: { expectedUpdatedAt: loaded.attempt.updatedAt, answers: {} },
    })).status()).toBe(409);

    const history = await request.get(`${baseURL}/api/webb/student/results`);
    expect(history.status()).toBe(200);
    expect((await history.json()).data).toEqual([]);
    expect((await db.query('select count(*)::int count from "webb_purchases" where "studentId" = $1', [attemptRow.rows[0].studentId])).rows[0].count).toBe(0);
    const resultRow = await db.query('select count(*)::int count from "webb_trial_results" where "attemptId" = $1', [attemptId]);
    expect(resultRow.rows[0].count).toBe(0);
    const finalAttempt = await db.query('select "status", "submittedAt", "answersJson", "activeKey" from "webb_trial_attempts" where "id" = $1', [attemptId]);
    expect(finalAttempt.rows[0].status).toBe('submitted');
    expect(finalAttempt.rows[0].submittedAt).toBeTruthy();
    expect(finalAttempt.rows[0].answersJson).toEqual(answers);
    expect(finalAttempt.rows[0].activeKey).toBeNull();

    const expiredStart = await request.post(`${baseURL}/api/webb/exam/trial/attempts`, {
      headers: { origin: new URL(baseURL).origin }, data: { product: 'tgat1', set: 'A', restartFrom: attemptId },
    });
    expect(expiredStart.status()).toBe(201);
    const expiredAttempt = (await expiredStart.json()).data;
    await db.query('update "webb_trial_attempts" set "deadlineAt" = now() - interval \'1 second\' where "id" = $1', [expiredAttempt.attempt.id]);
    const expiredRead = await request.get(`${baseURL}/api/webb/exam/trial/attempts/${expiredAttempt.attempt.id}`);
    expect(expiredRead.status()).toBe(200);
    expect((await expiredRead.json()).data.attempt.status).toBe('expired');
    const expiredRow = await db.query('select "status", "expiredAt", "answersJson" from "webb_trial_attempts" where "id" = $1', [expiredAttempt.attempt.id]);
    expect(expiredRow.rows[0].status).toBe('expired');
    expect(expiredRow.rows[0].expiredAt).toBeTruthy();
    expect(expiredRow.rows[0].answersJson).toEqual({});

    await page.context().addCookies((await request.storageState()).cookies);
    const uiStart = page.waitForResponse((response) => response.url().endsWith('/api/webb/exam/trial/attempts') && response.request().method() === 'POST');
    await page.goto(`${baseURL}/webb/exam?product=tgat1&set=A&type=trial`, { waitUntil: 'domcontentloaded' });
    const uiStartResponse = await uiStart;
    expect(uiStartResponse.status()).toBe(201);
    const uiAttempt = (await uiStartResponse.json()).data.attempt;
    await expect(page.getByText('กระดาษคำตอบ')).toBeVisible();
    const timerText = (await page.locator('.wb-answer-clock').innerText()).trim();
    expect(timerText).toMatch(/^\d{2}:\d{2}:\d{2}$/);
    const timerSeconds = timerText.split(':').map(Number).reduce((total, part) => total * 60 + part, 0);
    expect(timerSeconds).toBeGreaterThan(0);
    expect(timerSeconds).toBeLessThanOrEqual(started.attempt.durationSeconds);
    const sessionProfile = (await (await request.get(`${baseURL}/api/webb/auth/student/session`)).json()).student;
    await expect(page.locator('.wb-answer-header-person > div > span')).toHaveText(sessionProfile.displayName);
    await expect(page.getByText('สมชาย ศิริกุล', { exact: true })).toHaveCount(0);
    const firstUiQuestion = started.exam.questions[0];
    const isPdfExam = targetOffering.parts.some((part: any) => Boolean(part.examPdfUrl));
    if (isPdfExam) {
      await expect(page.locator('.wb-pdf-viewer canvas').first()).toBeVisible();
    } else {
      const persistedQuestion = await db.query('select "content" from "webb_exam_questions" where "id" = $1 and "examVersionId" = $2', [firstUiQuestion.id, started.exam.versionId]);
      expect(persistedQuestion.rowCount).toBe(1);
      expect(persistedQuestion.rows[0].content).toEqual(firstUiQuestion.content);
      const prompt = String(firstUiQuestion.content.prompt || '').trim();
      expect(prompt.length).toBeGreaterThan(0);
      await expect(page.getByText(prompt, { exact: true })).toBeVisible();
    }
    for (const [index, question] of started.exam.questions.entries()) {
      const content = question.content;
      const choices = content.schemaVersion === 1
        ? content.choices
        : content.blocks.find((block: Record<string, any>) => block.type === 'choice-set')?.choices || [];
      const questionNumber = isPdfExam ? index + 1 : question.ordinal;
      if (choices.length) {
        const answerButton = page.getByRole('button', { name: `ข้อ ${questionNumber} ตัวเลือก 1` });
        await expect(answerButton).toBeVisible();
        await answerButton.click();
      } else {
        await page.locator(`#wb-answer-row-${questionNumber} input`).first().fill('0');
      }
    }
    await expect.poll(async () => {
      const response = await request.get(`${baseURL}/api/webb/exam/trial/attempts/${uiAttempt.id}`);
      const body = await response.json();
      return Object.keys(body.data?.answers || {}).length;
    }).toBe(started.exam.questions.length);
    const uiSaved = await request.get(`${baseURL}/api/webb/exam/trial/attempts/${uiAttempt.id}`);
    const uiSavedBody = await uiSaved.json();
    for (const question of uiSavedBody.data.exam.questions) {
      expect(uiSavedBody.data.answers[question.id]).toBeTruthy();
    }

    const reopened = page.waitForResponse((response) => response.url().endsWith('/api/webb/exam/trial/attempts') && response.request().method() === 'POST');
    await page.reload({ waitUntil: 'domcontentloaded' });
    await expect(page.getByText('กระดาษคำตอบ')).toBeVisible();
    const reopenedResponse = await reopened;
    expect(reopenedResponse.status()).toBe(201);
    const uiReloadedBody = (await reopenedResponse.json()).data;
    expect(uiReloadedBody.attempt.id).not.toBe(uiAttempt.id);
    expect(uiReloadedBody.answers).toEqual({});
    const oldAttempt = await db.query('select "status", "answersJson" from "webb_trial_attempts" where id = $1', [uiAttempt.id]);
    expect(oldAttempt.rows).toEqual([{ status: 'superseded', answersJson: uiSavedBody.data.answers }]);
    const staleWrite = await request.patch(`${baseURL}/api/webb/exam/trial/attempts/${uiAttempt.id}`, {
      headers: { origin: baseURL }, data: { expectedUpdatedAt: uiSavedBody.data.attempt.updatedAt, answers: {} },
    });
    expect(staleWrite.status()).toBe(409);
    await page.getByRole('button', { name: 'ส่งคำตอบ' }).click();
    await page.getByRole('button', { name: 'ยืนยันส่งคำตอบ' }).click();
    await expect(page).toHaveURL(`${baseURL}/webb/student?view=exam`);
    const submittedFromUi = await db.query('select "status", "answersJson" from "webb_trial_attempts" where id = $1', [uiReloadedBody.attempt.id]);
    expect(submittedFromUi.rows).toEqual([{ status: 'submitted', answersJson: {} }]);

    const unauthenticated = await playwright.request.newContext({ baseURL });
    const otherGuest = await playwright.request.newContext({ baseURL });
    try {
      const startGuest = (context: APIRequestContext) => context.post(`${baseURL}/api/webb/exam/trial/attempts`, {
        headers: { origin: new URL(baseURL).origin }, data: { product: 'tgat1', set: 'A' },
      });
      const guestStart = await startGuest(unauthenticated);
      expect(guestStart.status()).toBe(201);
      const guestId = (await guestStart.json()).data.attempt.id;
      expect((await unauthenticated.get(`${baseURL}/api/webb/exam/trial/attempts/${guestId}`)).status()).toBe(200);
      expect((await startGuest(otherGuest)).status()).toBe(201);
      expect((await otherGuest.get(`${baseURL}/api/webb/exam/trial/attempts/${guestId}`)).status()).toBe(404);
      const guestRow = await db.query('select "studentId", "guestSessionHash" is not null as "hasGuestOwner" from "webb_trial_attempts" where id = $1', [guestId]);
      expect(guestRow.rows).toEqual([{ studentId: null, hasGuestOwner: true }]);
    } finally {
      await unauthenticated.dispose();
      await otherGuest.dispose();
    }
    } finally {
      await secondStudent?.dispose();
      await adminContext?.dispose();
      await db.end();
    }
  });
});
