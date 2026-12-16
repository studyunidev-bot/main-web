import { expectedWebbE2eDatabaseName } from "./support/database-target";
import { expect, test } from '@playwright/test';
import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { parse } from 'dotenv';
import { Client } from 'pg';
import { hash } from 'bcryptjs';
import { registerFreshStudent } from './support/register-fresh-student';

const env = parse(readFileSync('.env.e2e.local'));

test('A-Level weighted scoring preserves linked answers and matches the live report', async ({ page, request, playwright, baseURL }) => {
  test.setTimeout(90_000);
  const origin = new URL(baseURL!).origin;
  const url = new URL(env.DATABASE_URL);
  expect(new URL(origin).hostname).toMatch(/^(127\.0\.0\.1|localhost)$/);
  expect(url.hostname).toMatch(/^(127\.0\.0\.1|localhost)$/);
  expect(url.pathname).toBe(`/${expectedWebbE2eDatabaseName()}`);
  expect(url.href).toBe(new URL(parse(readFileSync('.env.local')).DATABASE_URL).href);
  const db = new Client({ connectionString: url.href });
  await db.connect();
  const admin = await playwright.request.newContext({ baseURL });
  const headers = { origin };
  let setId = '';
  let familyId = '';
  let offerId = '';
  let productId = '';
  let studentEmail = '';
  let orderId = '';
  let versionId = '';
  const viewerUserId = randomUUID();
  const viewerRoleId = randomUUID();
  const rankingStudentIds = Array.from({ length: 9 }, () => randomUUID());
  try {
    const csrf = await admin.get('/api/auth/csrf');
    const login = await admin.post('/api/auth/callback/credentials', { form: {
      csrfToken: (await csrf.json()).csrfToken, email: env.WEBB_E2E_ADMIN_USERNAME || 'webb-closeout-owner@example.invalid',
      password: env.WEBB_E2E_ADMIN_PASSWORD, json: 'true',
    } });
    expect(login.ok()).toBeTruthy();
    const key = randomUUID().slice(0, 8);
    const name = `E2E A-Level Weighted ${key}`;
    const family = await admin.post('/api/webb/admin/taxonomy', { headers, data: { entity: 'family', data: {
      code: `ALEVEL-E2E-${key}`, name, visibility: 'AVAILABLE',
    } } });
    expect(family.status(), await family.text()).toBe(201);
    familyId = (await family.json()).data.id;
    const created = await admin.post('/api/webb/admin/exam-sets', { headers, data: { familyId, name, durationMinutes: 15 } });
    expect(created.status(), await created.text()).toBe(201);
    setId = (await created.json()).data.id;
    const setPath = `/api/webb/admin/exam-sets/${setId}`;
    const packageSave = await admin.patch(setPath, { headers, data: { package: { offerId: null, name, price: 50, payPrice: 50 } } });
    expect(packageSave.ok(), await packageSave.text()).toBeTruthy();
    const set = (await (await admin.get(setPath, { headers })).json()).data;
    ({ id: offerId, productId } = set.offers[0].offer);
    const createdPart = await admin.post(`${setPath}/parts`, { headers, data: { productId, code: 'WEIGHTED', title: 'การคิดวิเคราะห์' } });
    expect(createdPart.status(), await createdPart.text()).toBe(201);
    const partId = (await createdPart.json()).data.id as string;
    const settings = {
      questionCount: 4, questionStart: 11, durationMinutes: 15, choiceCount: 4, scoreMaximum: 80, responseMode: 'single',
      categoryScoring: true, hideMultipleAnswerLabels: false,
      categories: [{ id: 'reasoning', name: 'การให้เหตุผล', position: 1, maxScore: 30 }, { id: 'application', name: 'การประยุกต์', position: 2, maxScore: 50 }],
      answers: [
        { value: '1/2', score: 2, type: 'single', categoryId: 'reasoning', scoring: { mode: 'linked', pairedOrdinal: 2, acceptedPairs: [{ q1: '1', q2: '2', score: 2 }, { q1: '2', q2: '2', score: 1 }] } },
        { value: '2', score: 1, type: 'single', categoryId: 'reasoning', scoring: { mode: 'single' } },
        { value: '2,3', score: 4, type: 'multiple', categoryId: 'application' },
        { value: '1,2', score: 1, type: 'multiple', categoryId: 'application', scoring: { mode: 'multiple' } },
      ],
    };
    const save = await admin.post(`${setPath}/content-save`, { headers, multipart: {
      partId, expectedActiveVersionId: '', settings: JSON.stringify(settings),
      pdf: { name: 'test-exam.pdf', mimeType: 'application/pdf', buffer: readFileSync('public/exams/tgat/tgat1-set-04.pdf') },
    } });
    expect(save.ok(), await save.text()).toBeTruthy();
    const savedContent = (await save.json()).data;
    const { state } = savedContent;
    versionId = savedContent.versionId;
    expect(state, JSON.stringify(savedContent)).toBe('published');
    const reloaded = await admin.get(`/api/webb/admin/exam-part-settings?${new URLSearchParams({ examSetId: setId, partId })}`, { headers });
    expect((await reloaded.json()).data).toMatchObject(settings);
    expect((await admin.patch(`/api/webb/admin/offers/${offerId}/status`, { headers, data: { status: 'ACTIVE' } })).ok()).toBeTruthy();

    studentEmail = (await registerFreshStudent(request, origin)).email;
    const order = await request.post('/api/webb/orders', { headers: { ...headers, 'idempotency-key': randomUUID() }, data: { items: [{ offerId, examSetId: setId }] } });
    expect(order.status(), await order.text()).toBe(201);
    const createdOrder = (await order.json()).data;
    orderId = createdOrder.id;
    expect(createdOrder.day).toBe(new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Bangkok' }).format(new Date(createdOrder.createdAt)));
    expect((await request.post(`/api/webb/orders/${orderId}/pay`, { headers, data: { outcome: 'success' } })).ok()).toBeTruthy();
    const entitlements = (await (await request.get('/api/webb/exam/entitlements')).json()).data;
    const purchaseId = entitlements.find((purchase: { examVersionId: string }) => purchase.examVersionId === versionId).id as string;
    await page.context().addCookies((await request.storageState()).cookies);
    await page.goto(`${origin}/webb/rules?type=purchased&purchaseId=${encodeURIComponent(purchaseId)}`);
    await page.getByRole('button', { name: 'เริ่มทำข้อสอบ' }).click();
    await page.getByRole('button', { name: /รับทราบเริ่มทำข้อสอบ|รับทราบ ทำข้อสอบต่อ/ }).click();
    await expect(page.locator('.wb-pdf-viewer canvas').first()).toBeVisible({ timeout: 20_000 });
    const plainMultipleRow = page.locator('#wb-answer-row-13');
    await expect(plainMultipleRow).toHaveAttribute('data-response-type', 'multiple');
    const choices = plainMultipleRow.getByRole('button');
    await expect(choices).toHaveCount(4);
    for (const choice of await choices.all()) await choice.click();
    const selectedChoices = plainMultipleRow.locator('[aria-pressed="true"]');
    await expect(selectedChoices).toHaveCount(4);
    const multipleRow = page.locator('#wb-answer-row-14');
    await expect(multipleRow).toHaveAttribute('data-response-type', 'multiple');
    await expect(multipleRow.getByText('หลายคำตอบ')).toHaveCount(0);
    await page.getByRole('button', { name: 'ข้อ 11 ตัวเลือก 2' }).click();
    await page.getByRole('button', { name: 'ข้อ 12 ตัวเลือก 2' }).click();
    await page.getByRole('button', { name: 'ข้อ 14 ตัวเลือก 1' }).click();
    const attemptId = new URL(page.url()).searchParams.get('attempt');
    expect(attemptId).toBeTruthy();
    const attemptPath = `/api/webb/exam/attempts/${attemptId}`;
    const readAnswers = async () => (await db.query<{ answersJson: Record<string, unknown> }>(
      'select "answersJson" from webb_attempts where id = $1', [attemptId],
    )).rows[0].answersJson;
    const slotKey = `${partId}:slot-3`;
    const lastSave = page.waitForResponse((response) => {
      const request = response.request();
      return request.method() === 'PATCH' && new URL(response.url()).pathname === attemptPath &&
        request.postDataJSON().answers[`${partId}:slot-4`]?.length === 2;
    });
    await page.getByRole('button', { name: 'ข้อ 14 ตัวเลือก 2' }).click();
    await expect(multipleRow.locator('[aria-pressed="true"]')).toHaveCount(2);
    const lastSaveResponse = await lastSave;
    expect(lastSaveResponse.ok(), await lastSaveResponse.text()).toBeTruthy();
    const { updatedAt } = (await lastSaveResponse.json()).data;
    const { [slotKey]: selected, ...remainingAnswers } = await readAnswers();
    expect(selected).toEqual(['1', '2', '3', '4']);
    const partKey = `part:${partId}:2`;
    const savedPartAnswer = await page.request.patch(attemptPath, { headers, data: {
      expectedUpdatedAt: updatedAt,
      answers: { ...remainingAnswers, [partKey]: selected },
    } });
    expect(savedPartAnswer.ok(), await savedPartAnswer.text()).toBeTruthy();
    expect((await readAnswers())[partKey]).toEqual(['1', '2', '3', '4']);
    await page.getByRole('button', { name: 'ส่งคำตอบ', exact: true }).click();
    const sent = page.waitForResponse((response) => /\/api\/webb\/exam\/attempts\/[^/]+\/submit$/.test(response.url()));
    await page.getByRole('button', { name: 'ยืนยันส่งคำตอบ', exact: true }).click();
    const submitted = await sent;
    expect(submitted.status()).toBe(200);
    const results = await request.get('/api/webb/student/results');
    expect(results.ok(), await results.text()).toBeTruthy();
    const result = (await results.json()).data[0];
    expect(result).toMatchObject({ examVersionId: versionId, totalScore: 25, maxScore: 80, parts: [{
      categoryScoring: true, score: 25, maxScore: 80,
      categories: [{ categoryId: 'reasoning', score: 15, maxScore: 30, questionCount: 2 }, { categoryId: 'application', score: 10, maxScore: 50, questionCount: 2 }],
      questions: [{ earned: 0.5, maximum: 1 }, { earned: 0.5, maximum: 1 }, { earned: 0, maximum: 4 }, { earned: 1, maximum: 1 }],
    }] });
    const adminResults = await admin.get('/api/webb/admin/results', { params: { examVersionId: versionId } });
    expect(adminResults.status()).toBe(200);
    const adminReport = await adminResults.json();
    expect(adminReport.report).toMatchObject({
      count: 1, submittedCount: 1, averageScorePercent: 31.25, highestScorePercent: 31.25,
    });
    const { rows: [storedDate] } = await db.query(
      `SELECT to_char("createdAt" + interval '7 hours', 'YYYY-MM-DD') AS "createdDay" FROM webb_exam_results WHERE id = $1`, [result.id],
    );
    const updateSubmission = (timestamp: string | null) => db.query(
      'UPDATE webb_attempts SET "submittedAt" = $2 WHERE id = (SELECT "attemptId" FROM webb_exam_results WHERE id = $1)', [result.id, timestamp],
    );
    const dayReport = async (day: string) => {
      const response = await admin.get('/api/webb/admin/results', { params: { examVersionId: versionId, from: day, to: day } });
      expect(response.status()).toBe(200);
      return (await response.json()).report;
    };
    try {
      await updateSubmission('2025-09-01T17:00:00.000Z');
      expect((await dayReport('2025-09-02')).count).toBe(1);
      expect((await dayReport('2025-09-01')).count).toBe(0);
      await updateSubmission(null);
      expect((await dayReport(storedDate.createdDay)).submittedCount).toBe(1);
    } finally {
      await updateSubmission(adminReport.data[0].submittedAt);
    }
    await page.waitForURL((url) => url.pathname === '/webb/student' && url.searchParams.get('result') === result.id);
    await page.getByRole('button', { name: 'ดูคะแนนสอบ' }).click();
    const printGroup = page.locator('.wb-report-detail-sheet .wb-subresults-card').filter({ hasText: 'การให้เหตุผล' }).first();
    await expect(printGroup).toContainText('2 ข้อ · 30 คะแนน');
    await expect(printGroup).toContainText('15.0/30.0');
    await expect(printGroup).toContainText('คะแนนดิบ');
    const printColumns = page.locator('.wb-report-detail-sheet .wb-subresults-grid.is-2-skills').first();
    await expect(printColumns.locator('.wb-subresults-card')).toHaveCount(2);
    await page.emulateMedia({ media: 'print' });
    await expect(printColumns).toHaveCSS('grid-template-columns', /^\d+(\.\d+)?px \d+(\.\d+)?px$/);
    const pdf = await page.pdf({ preferCSSPageSize: true });
    expect(pdf.subarray(0, 5).toString()).toBe('%PDF-');
    await page.emulateMedia({ media: 'screen' });

    const regradePath = '/api/webb/admin/results/regrade';
    const offered = await admin.get(`${regradePath}?${new URLSearchParams({ examVersionId: versionId })}`);
    expect(offered.ok(), await offered.text()).toBeTruthy();
    expect((await offered.json()).data.blockers).toContainEqual({ message: 'ยังมีข้อเสนอขายที่ผูกกับ Version นี้' });
    const closeOffer = await admin.patch(`/api/webb/admin/offers/${offerId}/status`, { headers, data: { status: 'INACTIVE' } });
    expect(closeOffer.ok(), await closeOffer.text()).toBeTruthy();

    const intent = { action: 'preview', examVersionId: versionId, reason: 'ทดสอบปรับคะแนนย้อนหลัง', categoryWeights: { [partId]: { reasoning: 50, application: 30 } } };
    expect((await admin.post(regradePath, { headers: { origin: 'https://example.invalid' }, data: intent })).status()).toBe(403);
    expect((await request.post(regradePath, { headers, data: intent })).status()).toBe(401);
    const viewerPassword = randomUUID();
    const viewerEmail = `${viewerUserId}@example.invalid`;
    await db.query('insert into "User" (id,email,password) values ($1,$2,$3)', [viewerUserId, viewerEmail, await hash(viewerPassword, 10)]);
    await db.query('insert into webb_admin_roles (id,key,name,permissions,"updatedAt") values ($1,$2,$3,$4,now())',
      [viewerRoleId, `result-read-${key}`, 'Results view only', { results: { view: true } }]);
    await db.query('insert into webb_admin_memberships (id,"userId","roleId","updatedAt") values ($1,$2,$3,now())',
      [randomUUID(), viewerUserId, viewerRoleId]);
    const viewer = await playwright.request.newContext({ baseURL });
    try {
      const csrf = await viewer.get('/api/auth/csrf');
      await viewer.post('/api/auth/callback/credentials', { form: {
        csrfToken: (await csrf.json()).csrfToken, email: viewerEmail, password: viewerPassword, json: 'true',
      } });
      expect((await viewer.get('/api/webb/admin/results')).status()).toBe(200);
      expect((await viewer.post(regradePath, { headers, data: intent })).status()).toBe(403);
    } finally {
      await viewer.dispose();
    }

    const assertionsBefore = await db.query(
      'select a."answersJson", a."examVersionId", a."manifestHash", p."requiredPartIds", r."isPublished" from webb_exam_results r join webb_attempts a on a.id = r."attemptId" join webb_purchases p on p.id = r."purchaseId" where r.id = $1',
      [result.id],
    );
    const rankingAnswers = { [`part:${partId}:2`]: ['2', '3'], [`part:${partId}:3`]: ['1', '2'] };
    const rankingParts = [{ ...result.parts[0], score: 50,
      categories: result.parts[0].categories.map((category: { categoryId: string; maxScore: number }) =>
        ({ ...category, score: category.categoryId === 'application' ? category.maxScore : 0 })),
      questions: result.parts[0].questions.map((question: { maximum: number }, index: number) =>
        ({ ...question, earned: index < 2 ? 0 : question.maximum, correct: index >= 2 })),
    }];
    await db.query(`with students as (
        insert into webb_student_profiles (id, "firstName", "lastName", email, "updatedAt")
        select id, 'E2E', 'Ranking', id || '@example.invalid', now() from unnest($1::text[]) as ids(id) returning id
      ), orders as (
        insert into webb_orders (id, "orderRef", "studentId", status, "baseAmount", "chargedAmount", day, "updatedAt")
        select gen_random_uuid()::text, 'E2E-RANK-' || id, id, 'PAID'::webb_order_status, 50, 50, '2026-11-22', now() from students returning id, "studentId"
      ), purchases as (
        insert into webb_purchases
        select (jsonb_populate_record(null::webb_purchases, to_jsonb(p) ||
          jsonb_build_object('id', gen_random_uuid(), 'orderId', o.id, 'studentId', o."studentId"))).*
        from webb_purchases p cross join orders o where p.id = $2 returning id
      ), attempts as (
        insert into webb_attempts
        select (jsonb_populate_record(null::webb_attempts, to_jsonb(a) || jsonb_build_object(
          'id', gen_random_uuid(), 'attemptRef', 'E2E-RANK-' || p.id, 'purchaseId', p.id, 'answersJson', $4::jsonb))).*
        from webb_attempts a cross join purchases p where a.id = (select "attemptId" from webb_exam_results where id = $3)
        returning id, "purchaseId"
      )
      insert into webb_exam_results
      select (jsonb_populate_record(null::webb_exam_results, to_jsonb(r) || jsonb_build_object(
        'id', gen_random_uuid(), 'purchaseId', a."purchaseId", 'attemptId', a.id, 'totalScore', 50, 'partsJson', $5::jsonb))).*
      from webb_exam_results r cross join attempts a where r.id = $3`,
    [rankingStudentIds, purchaseId, result.id, JSON.stringify(rankingAnswers), JSON.stringify(rankingParts)]);
    const preview = await admin.post(regradePath, { headers, data: intent });
    expect(preview.ok(), await preview.text()).toBeTruthy();
    const previewed = (await preview.json()).data;
    expect(previewed.blockers).toEqual([]);
    expect(previewed.updated).toBe(10);
    expect(previewed.rows.find((row: { resultId: string }) => row.resultId === result.id)).toMatchObject({
      resultId: result.id,
      before: { totalScore: 25, maxScore: 80, rankPosition: 10, rankTotal: 10 },
      after: { totalScore: 31, maxScore: 80, rankPosition: 1, rankTotal: 10 },
    });
    expect((await (await request.get('/api/webb/student/results')).json()).data[0].totalScore).toBe(25);
    const apply = { ...intent, action: 'apply', previewHash: previewed.previewHash, operationId: randomUUID() };
    await db.query('update webb_attempts set "answersJson" = null where id = (select "attemptId" from webb_exam_results where id = $1)', [result.id]);
    const unverified = await admin.post(regradePath, { headers, data: intent });
    expect((await unverified.json()).data).toMatchObject({ previewHash: null, blockers: [{ resultId: result.id }] });
    await db.query('update webb_attempts set "answersJson" = $2 where id = (select "attemptId" from webb_exam_results where id = $1)',
      [result.id, assertionsBefore.rows[0].answersJson]);
    await db.query('update webb_purchases set "examStatus" = $2, "attemptsLimit" = 2 where id = $1', [purchaseId, 'available']);
    expect((await admin.post(regradePath, { headers, data: apply })).status()).toBe(409);
    await db.query('update webb_purchases set "examStatus" = $2, "attemptsLimit" = 1 where id = $1', [purchaseId, 'submitted']);
    await db.query('update webb_attempts set status = $2 where id = (select "attemptId" from webb_exam_results where id = $1)', [result.id, 'in_progress']);
    expect((await admin.post(regradePath, { headers, data: apply })).status()).toBe(409);
    await db.query('update webb_attempts set status = $2 where id = (select "attemptId" from webb_exam_results where id = $1)', [result.id, 'submitted']);
    await db.query('update webb_exam_results set "isPublished" = false where id = $1', [result.id]);
    expect((await admin.post(regradePath, { headers, data: apply })).status()).toBe(409);
    await db.query('update webb_exam_results set "isPublished" = true where id = $1', [result.id]);

    const applied = await admin.post(regradePath, { headers, data: apply });
    expect(applied.ok(), await applied.text()).toBeTruthy();
    expect((await applied.json()).data).toMatchObject({ id: apply.operationId, updated: 10, replayed: false });
    const replay = await admin.post(regradePath, { headers, data: apply });
    expect((await replay.json()).data).toMatchObject({ id: apply.operationId, replayed: true, updated: 10 });
    expect((await (await request.get('/api/webb/student/results')).json()).data[0]).toMatchObject({ totalScore: 31, rankPosition: 1, rankTotal: 10 });
    const reopened = await admin.patch(`/api/webb/admin/offers/${offerId}/status`, { headers, data: { status: 'ACTIVE' } });
    expect(reopened.status()).toBe(409);
    await db.query('update webb_purchases set "examStatus" = $2, "attemptsLimit" = 2 where id = $1', [purchaseId, 'available']);
    const blockedRetake = await request.post('/api/webb/exam/attempts', { headers, data: { purchaseId } });
    expect(blockedRetake.status()).toBe(409);
    expect((await blockedRetake.json()).error).toContain('มีการปรับคะแนนย้อนหลัง');
    await db.query('update webb_purchases set "examStatus" = $2, "attemptsLimit" = 1 where id = $1', [purchaseId, 'submitted']);

    await page.context().addCookies((await admin.storageState()).cookies);
    await page.goto(`${origin}/webb/admin/results`);
    const search = page.getByRole('textbox', { name: 'ค้นหาผู้เข้าสอบหรือรหัสผลสอบ' });
    const filtered = page.waitForResponse((response) => {
      const url = new URL(response.url());
      return url.pathname === '/api/webb/admin/results' && url.searchParams.get('q') === result.id;
    });
    await search.fill(result.id);
    const filteredResponse = await filtered;
    expect(filteredResponse.ok(), await filteredResponse.text()).toBeTruthy();
    const weightedRow = page.getByRole('row').filter({ hasText: result.id });
    await expect(weightedRow).toContainText('31.0/80');
    await weightedRow.getByRole('button', { name: /ดูรายงาน/ }).click();
    const resultDetails = page.getByRole('dialog', { name: new RegExp(name) });
    await expect(resultDetails.getByText('31.0 / 80', { exact: true })).toBeVisible();
    await resultDetails.getByRole('button', { name: 'ปิดรายงานผลสอบ' }).click();
    await page.getByRole('button', { name: 'คำนวณคะแนนย้อนหลัง', exact: true }).click();
    const dialog = page.getByRole('dialog', { name: 'คำนวณคะแนนสอบย้อนหลัง' });
    await expect(dialog).toBeVisible();
    await expect(dialog.getByText(new RegExp(`^${name} · Revision`))).toBeVisible();
    await dialog.getByRole('combobox', { name: 'เลือก Version ข้อสอบที่ชำระเงิน' }).fill(name);
    await page.getByRole('option', { name: new RegExp(name) }).click();
    const reason = dialog.getByRole('textbox', { name: 'เหตุผล' });
    await expect(reason).toBeEnabled();
    await reason.fill('ย้อนคืนคะแนนจากการทดสอบ');
    await dialog.getByRole('button', { name: 'ดูผลจำลองการย้อนคืนล่าสุด' }).click();
    const comparison = dialog.getByRole('row').filter({ hasText: '31 / 80' });
    await expect(comparison).toContainText('25 / 80');
    const undone = page.waitForResponse((response) => response.url().endsWith(regradePath) && response.request().method() === 'POST');
    await dialog.getByRole('button', { name: 'ยืนยันย้อนคืนคะแนน' }).click();
    const undoResponse = await undone;
    expect(undoResponse.ok()).toBeTruthy();
    await expect(dialog.getByRole('status').filter({ hasText: 'บันทึกคะแนนแล้ว' })).toContainText('บันทึกคะแนนแล้ว 10 รายการ');
    expect((await (await request.get('/api/webb/student/results')).json()).data[0].totalScore).toBe(25);
    const undoReplay = await admin.post(regradePath, { headers, data: undoResponse.request().postDataJSON() });
    expect((await undoReplay.json()).data).toMatchObject({ replayed: true, updated: 10 });
    expect((await admin.patch(`/api/webb/admin/offers/${offerId}/status`, { headers, data: { status: 'ACTIVE' } })).status()).toBe(200);
    const assertionsAfter = await db.query(
      'select a."answersJson", a."examVersionId", a."manifestHash", p."requiredPartIds", r."isPublished" from webb_exam_results r join webb_attempts a on a.id = r."attemptId" join webb_purchases p on p.id = r."purchaseId" where r.id = $1',
      [result.id],
    );
    expect(assertionsAfter.rows).toEqual(assertionsBefore.rows);
    const history = await db.query(`select g."undoesId", r.before, r.after
      from webb_result_regrades g join webb_result_score_revisions r on r."regradeId" = g.id
      where g."examVersionId" = $1 and r."resultId" = $2 order by g."createdAt"`, [versionId, result.id]);
    expect(history.rows.map(({ undoesId, before, after }) => [undoesId, before.totalScore, after.totalScore]))
      .toEqual([[null, 25, 31], [apply.operationId, 31, 25]]);
  } finally {
    try {
      await db.query('delete from webb_admin_memberships where "userId" = $1', [viewerUserId]);
      await db.query('delete from webb_admin_roles where id = $1', [viewerRoleId]);
      await db.query('delete from "User" where id = $1', [viewerUserId]);
      if (versionId) {
        await db.query('delete from webb_audit_logs where target like $1 and action = any($2)',
          [`${versionId} · %`, ['คำนวณคะแนนสอบย้อนหลัง WebB', 'ย้อนคืนคะแนนสอบย้อนหลัง WebB']]);
        await db.query('delete from webb_result_score_revisions where "regradeId" in (select id from webb_result_regrades where "examVersionId" = $1)', [versionId]);
        await db.query('delete from webb_result_regrades where "examVersionId" = $1 and "undoesId" is not null', [versionId]);
        await db.query('delete from webb_result_regrades where "examVersionId" = $1', [versionId]);
      }
      await db.query('delete from webb_exam_results where "purchaseId" in (select id from webb_purchases where "studentId" = any($1))', [rankingStudentIds]);
      await db.query('delete from webb_attempts where "purchaseId" in (select id from webb_purchases where "studentId" = any($1))', [rankingStudentIds]);
      await db.query('delete from webb_purchases where "studentId" = any($1)', [rankingStudentIds]);
      await db.query('delete from webb_orders where "studentId" = any($1)', [rankingStudentIds]);
      await db.query('delete from webb_student_profiles where id = any($1)', [rankingStudentIds]);
      if (orderId) {
        await db.query('delete from webb_exam_results where "purchaseId" in (select id from webb_purchases where "orderId" = $1)', [orderId]);
        await db.query('delete from webb_attempts where "purchaseId" in (select id from webb_purchases where "orderId" = $1)', [orderId]);
        await db.query('delete from webb_purchases where "orderId" = $1', [orderId]);
        await db.query('delete from webb_order_items where "orderId" = $1', [orderId]);
        await db.query('delete from webb_orders where id = $1', [orderId]);
      }
      if (studentEmail) {
        await db.query('delete from webb_student_accounts where "studentId" in (select id from webb_student_profiles where email = $1)', [studentEmail]);
        await db.query('delete from webb_student_profiles where email = $1', [studentEmail]);
      }
      // Published content is immutable. Keep the fixture history and remove it from sale.
      if (setId) await db.query('update webb_exam_sets set "isActive" = false where id = $1', [setId]);
      if (offerId) await db.query('update webb_offers set status = $2 where id = $1', [offerId, 'INACTIVE']);
      if (productId) await db.query('update webb_products set "isOnSale" = false where id = $1', [productId]);
      if (familyId) await db.query('update webb_exam_families set visibility = $2 where id = $1', [familyId, 'HIDDEN']);
    } finally {
      await admin.dispose();
      await db.end();
    }
  }
});
