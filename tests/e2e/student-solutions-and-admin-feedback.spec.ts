import { expectedWebbE2eDatabaseName } from "./support/database-target";
import { test, expect } from '@playwright/test';
import * as dotenv from 'dotenv';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { createHash, randomUUID } from 'node:crypto';
import { Client } from 'pg';
import { hashWebbSolutionContent } from '../../src/server/webb/solutions-contract';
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
    throw new Error('Refusing to run Student/Admin UI E2E against a non-isolated database target');
  }
  return configured;
}

async function verifyDatabaseTarget(databaseUrl: string) {
  const client = new Client({ connectionString: databaseUrl });
  await client.connect();
  const result = await client.query('select current_database() as database, inet_server_port() as port');
  expect(result.rows[0]).toEqual({ database: expectedWebbE2eDatabaseName(), port: 5432 });
  return client;
}

async function loginAdmin(request: import('@playwright/test').APIRequestContext) {
  const csrfResponse = await request.get(`${baseURL}/api/auth/csrf`);
  const { csrfToken } = await csrfResponse.json();
  return request.post(`${baseURL}/api/auth/callback/credentials`, {
    form: {
      csrfToken,
      email: process.env.WEBB_E2E_ADMIN_USERNAME || 'webb-closeout-owner@example.invalid',
      password: process.env.WEBB_E2E_ADMIN_PASSWORD || '0joI1L8tlre_z9cP6X7DdFgcZpEzb7O7',
      json: 'true',
    },
  });
}

test('Student Solutions API failure is rendered as Error, not an empty or paused state', async ({ request, page }) => {
  const db = await verifyDatabaseTarget(isolatedDatabaseUrl());
  try {
    await registerFreshStudent(request, baseURL);
    await page.context().addCookies((await request.storageState()).cookies);
    await page.route(/\/api\/webb\/exam\/entitlements(?:\?|$)/, (route) => route.fulfill({
      status: 503,
      contentType: 'application/json',
      body: JSON.stringify({ ok: false, error: 'test unavailable' }),
    }));

    const outage = page.waitForResponse((response) => new URL(response.url()).pathname === '/api/webb/exam/entitlements');
    await page.goto(`${baseURL}/webb/solutions`, { waitUntil: 'domcontentloaded' });
    expect((await outage).status()).toBe(503);
    await expect(page.locator('.wb-solutions-view [role="alert"]')).toContainText('test unavailable', { timeout: 15_000 });
    await expect(page.getByText('เฉลยจะแสดงหลังจากส่งข้อสอบในรายการที่ซื้อแล้ว')).toHaveCount(0);
    await expect(page.getByText('ผู้ดูแลพักการเผยแพร่เฉลยไว้ชั่วคราว')).toHaveCount(0);
  } finally {
    await db.end();
  }
});

test('Student solutions follow the current round and enable only media for their own row', async ({ request, page, playwright }) => {
  test.setTimeout(90_000);
  const origin = new URL(baseURL).origin;
  expect(new URL(origin).hostname).toMatch(/^(localhost|127\.0\.0\.1)$/);
  const db = await verifyDatabaseTarget(isolatedDatabaseUrl());
  const admin = await playwright.request.newContext({ baseURL });
  const solutionIds: string[] = [];
  const mediaPaths: string[] = [];
  try {
    await registerFreshStudent(request, baseURL);
    const catalog = await (await request.get(`${baseURL}/api/webb/catalog`)).json();
    const offers = catalog.data.filter((item: any) => item.readiness?.purchasable && item.examVersion?.id);
    const main = offers.find((item: any) => item.examSet.id === 'tgat-a');
    const other = offers.find((item: any) => item.examSet.id !== main?.examSet.id);
    expect(main).toBeTruthy();
    expect(other).toBeTruthy();
    const completed = new Map<string, { purchaseId: string; orderId: string; attemptId: string; attemptRef: string }>();
    for (const offer of [main, other]) {
      const checkout = await request.post(`${baseURL}/api/webb/orders`, {
        headers: { origin, 'idempotency-key': randomUUID() },
        data: { items: [{ offerId: offer.offer.id, examSetId: offer.examSet.id, quote: offer.offer.quote }] },
      });
      expect(checkout.status()).toBe(201);
      const { data: order } = await checkout.json();
      expect((await request.post(`${baseURL}/api/webb/orders/${order.id}/pay`, {
        headers: { origin }, data: { outcome: 'success' },
      })).status()).toBe(200);
      const { data: purchases } = await (await request.get(`${baseURL}/api/webb/exam/entitlements`)).json();
      const purchase = purchases.find((row: any) => row.orderId === order.id);
      const listUrl = `${baseURL}/api/webb/student/solutions?purchaseId=${purchase.id}`;
      expect((await request.get(listUrl)).status()).toBe(404);
      const start = await request.post(`${baseURL}/api/webb/exam/attempts`, { headers: { origin }, data: { purchaseId: purchase.id } });
      expect(start.status()).toBe(201);
      const { data: { attempt } } = await start.json();
      expect((await request.get(listUrl)).status()).toBe(404);
      expect((await request.post(`${baseURL}/api/webb/exam/attempts/${attempt.id}/submit`, {
        headers: { origin }, data: { answers: {} },
      })).status()).toBe(200);
      completed.set(offer.examSet.id, { purchaseId: purchase.id, orderId: order.id, attemptId: attempt.id, attemptRef: attempt.attemptRef });
    }
    const first = completed.get(main.examSet.id)!;
    const second = completed.get(other.examSet.id)!;

    const pdf = Buffer.concat([fs.readFileSync('public/solutions/tgat/tgat1-set-04.pdf'), Buffer.from(`\n% ${randomUUID()}\n`)]);
    const pdfSha = createHash('sha256').update(pdf).digest('hex');
    const localSettings = dotenv.parse(fs.readFileSync('.env.local', 'utf8'));
    const storage = localSettings.WEBB_DEVELOPMENT_SOLUTION_ARTIFACTS_DIR || path.resolve('.local/webb-solution-artifacts');
    fs.mkdirSync(storage, { recursive: true });
    const targetPath = path.join(storage, `${pdfSha}.pdf`);
    fs.writeFileSync(targetPath, pdf, { flag: 'wx' });
    mediaPaths.push(targetPath);
    const video = Buffer.concat([Buffer.from([0x1a, 0x45, 0xdf, 0xa3]), Buffer.from(randomUUID())]);
    const videoSha = createHash('sha256').update(video).digest('hex');
    const videoStorage = process.env.WEBB_SOLUTION_VIDEO_DIR || path.resolve('.local/webb-solution-videos');
    fs.mkdirSync(videoStorage, { recursive: true });
    const videoPath = path.join(videoStorage, `${videoSha}.webm`);
    fs.writeFileSync(videoPath, video, { flag: 'wx' });
    mediaPaths.push(videoPath);
    const missingSha = createHash('sha256').update(randomUUID()).digest('hex');
    const videoUrl = 'https://example.com/selected-solution.mp4';
    const { rows: [{ manifestHash }] } = await db.query('select "manifestHash" from webb_exam_versions where id = $1', [main.examVersion.id]);
    async function addSolution(content: Record<string, unknown>, status = 'RELEASED') {
      const id = randomUUID();
      await db.query(`insert into webb_exam_solutions
        (id, "examVersionId", "manifestHash", "scopeKey", content, "contentHash", status, "createdById", "releasedAt", "updatedAt")
        values ($1, $2, $3, $1::text, $4::jsonb, $5, $6, 'e2e', now(), now())`,
      [id, main.examVersion.id, manifestHash, JSON.stringify(content), hashWebbSolutionContent(content), status]);
      solutionIds.push(id);
      return id;
    }
    const pdfId = await addSolution({ name: 'ทดสอบเฉลย PDF อย่างเดียว', kind: 'PDF', pdfSha256: pdfSha, pdfObjectId: pdfSha });
    const videoId = await addSolution({ name: 'ทดสอบเฉลยวิดีโออย่างเดียว', kind: 'Video', videoUrl });
    const storedVideoId = await addSolution({ name: 'ทดสอบวิดีโอในระบบ', kind: 'Video', videoSha256: videoSha, videoObjectId: videoSha, videoMimeType: 'video/webm' });
    const pdfEndpoint = `${baseURL}/api/webb/student/solutions/${pdfId}/pdf?download=1`;
    const videoEndpoint = `${baseURL}/api/webb/student/solutions/${storedVideoId}/video`;
    await addSolution({ name: 'ทดสอบรายการยังไม่มีไฟล์', kind: 'PDF' });
    await addSolution({
      name: 'ทดสอบรหัสไฟล์ที่ไม่มีในที่เก็บ', kind: 'Video',
      pdfSha256: missingSha, pdfObjectId: missingSha, videoSha256: missingSha, videoObjectId: missingSha, videoMimeType: 'video/mp4',
    });
    await addSolution({
      name: 'ทดสอบลิงก์วิดีโอจากเฉลยรายการอื่น', kind: 'Video',
      videoUrl: `https://demo.thaibusinessmate.com/api/webb/student/solutions/${videoId}/video`,
    });
    await addSolution({ name: 'ทดสอบฉบับร่างที่ยังไม่เผยแพร่', kind: 'Video', videoUrl }, 'DRAFT');

    await page.context().addCookies((await request.storageState()).cookies);
    await page.route(videoUrl, (route) => route.abort());
    await page.goto(`${baseURL}/webb/student?view=solutions`);
    const pdfRow = page.getByRole('row').filter({ hasText: 'ทดสอบเฉลย PDF อย่างเดียว' });
    await expect(pdfRow.getByRole('button', { name: /ดูวิดีโอเฉลย/ })).toBeDisabled();
    const pdfLink = pdfRow.getByRole('link', { name: /ดาวน์โหลด PDF/ });
    await expect(pdfLink).toHaveAttribute('href', `/api/webb/student/solutions/${pdfId}/pdf?download=1`);
    const download = await request.get(`${baseURL}${await pdfLink.getAttribute('href')}`);
    expect(download.status()).toBe(200);
    expect(createHash('sha256').update(await download.body()).digest('hex')).toBe(pdfSha);
    const storedVideo = await request.get(videoEndpoint, { headers: { range: 'bytes=0-3' } });
    expect(storedVideo.status()).toBe(206);
    expect(await storedVideo.body()).toEqual(video.subarray(0, 4));

    const videoRow = page.getByRole('row').filter({ hasText: 'ทดสอบเฉลยวิดีโออย่างเดียว' });
    await expect(videoRow.getByRole('button', { name: /ดาวน์โหลด PDF/ })).toBeDisabled();
    await videoRow.getByRole('button', { name: /ดูวิดีโอเฉลย/ }).click();
    await expect(page.getByRole('dialog').locator('video')).toHaveAttribute('src', videoUrl);
    await page.getByRole('button', { name: 'ปิดหน้าต่างวิดีโอ' }).click();

    for (const name of ['ทดสอบรายการยังไม่มีไฟล์', 'ทดสอบรหัสไฟล์ที่ไม่มีในที่เก็บ', 'ทดสอบลิงก์วิดีโอจากเฉลยรายการอื่น']) {
      const row = page.getByRole('row').filter({ hasText: name });
      await expect(row.getByRole('button', { name: /ดูวิดีโอเฉลย/ })).toBeDisabled();
      await expect(row.getByRole('button', { name: /ดาวน์โหลด PDF/ })).toBeDisabled();
      await expect(row.getByRole('link')).toHaveCount(0);
    }
    await expect(page.getByText('ทดสอบฉบับร่างที่ยังไม่เผยแพร่')).toHaveCount(0);

    const batchRoute = '**/api/webb/student/solutions?batch=1&**';
    await page.route(batchRoute, async (route) => {
      const response = await route.fetch();
      const payload = await response.json();
      const group = payload.data.find((item: { purchaseId: string }) => item.purchaseId === second.purchaseId);
      expect(group).toBeTruthy();
      group.solutions = [];
      await route.fulfill({ response, json: payload });
    });
    await page.reload();
    const emptyRow = page.getByRole('row').filter({ hasText: 'ยังไม่มีสื่อเฉลยที่เผยแพร่สำหรับรายการนี้' });
    await expect(emptyRow.getByRole('button', { name: /ดูวิดีโอเฉลย/ })).toBeDisabled();
    await expect(emptyRow.getByRole('button', { name: /ดาวน์โหลด PDF/ })).toBeDisabled();
    await expect(pdfLink).toHaveAttribute('href', `/api/webb/student/solutions/${pdfId}/pdf?download=1`);
    await page.unroute(batchRoute);

    const login = await loginAdmin(admin);
    expect([200, 302]).toContain(login.status());
    expect((await admin.get('/api/webb/admin/session')).status()).toBe(200);
    const { studentId } = (await db.query('select "studentId" from webb_purchases where id = $1', [first.purchaseId])).rows[0];
    await videoRow.getByRole('button', { name: /ดูวิดีโอเฉลย/ }).click();
    const reset = await admin.post('/api/webb/admin/approvals/cases', {
      headers: { origin },
      data: { decision: 'reset', reason: 'ตรวจสิทธิ์ดูเฉลยเมื่อให้สอบใหม่', studentId, purchaseId: first.purchaseId, attemptRef: first.attemptRef },
    });
    expect(reset.status()).toBe(200);
    const oldAttempt = (await db.query('select status, "submittedAt" from webb_attempts where id = $1', [first.attemptId])).rows[0];
    expect(oldAttempt.status).toBe('cancelled');
    expect(oldAttempt.submittedAt).toBeTruthy();

    const checkLocked = async () => {
      const list = await request.get(`${baseURL}/api/webb/student/solutions?purchaseId=${first.purchaseId}`);
      expect(list.status()).toBe(404);
      expect((await request.get(pdfEndpoint)).status()).toBe(404);
      expect((await request.get(videoEndpoint, { headers: { range: 'bytes=0-3' } })).status()).toBe(404);
      const params = new URLSearchParams([['batch', '1'], ['purchaseId', first.purchaseId], ['purchaseId', second.purchaseId]]);
      const response = await request.get(`${baseURL}/api/webb/student/solutions?${params}`);
      expect(response.status()).toBe(200);
      const { data } = await response.json();
      expect(data[0]).toEqual({ purchaseId: first.purchaseId, solutionsEligible: false, solutions: [] });
      expect(data[1]).toMatchObject({ purchaseId: second.purchaseId, solutionsEligible: true });
    };
    await checkLocked();
    await page.evaluate(() => window.dispatchEvent(new Event('focus')));
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await expect(pdfRow).toHaveCount(0);
    await expect(page.locator('.wb-solution-purchase')).toHaveCount(1);

    const restart = await request.post(`${baseURL}/api/webb/exam/attempts`, { headers: { origin }, data: { purchaseId: first.purchaseId } });
    expect(restart.status()).toBe(201);
    const { data: { attempt: newAttempt } } = await restart.json();
    expect(newAttempt.id).not.toBe(first.attemptId);
    const attemptUrl = `${baseURL}/api/webb/exam/attempts/${newAttempt.id}`;
    const resumed = await request.get(attemptUrl);
    expect((await resumed.json()).data.attempt).toMatchObject({ id: newAttempt.id, status: 'in_progress' });
    await checkLocked();
    await db.query(`update webb_attempts set "startedAt" = now() - make_interval(secs => "durationSeconds" + 1),
      "deadlineAt" = now() - interval '1 second' where id = $1`, [newAttempt.id]);
    await checkLocked();
    expect((await request.get(attemptUrl)).status()).toBe(200);
    expect((await db.query('select status, "completionReason" from webb_attempts where id = $1', [newAttempt.id])).rows[0])
      .toMatchObject({ status: 'submitted', completionReason: 'TIMEOUT' });
    await page.evaluate(() => window.dispatchEvent(new Event('focus')));
    await expect(pdfLink).toBeVisible();
    expect((await request.get(pdfEndpoint)).status()).toBe(200);
    expect((await request.get(videoEndpoint, { headers: { range: 'bytes=0-3' } })).status()).toBe(206);

    expect((await admin.post('/api/webb/admin/entitlements/revoke', {
      headers: { origin }, data: { purchaseId: first.purchaseId, note: 'ตรวจสิทธิ์ดูเฉลยเมื่อถูกถอนสิทธิ์' },
    })).status()).toBe(200);
    await checkLocked();
    expect((await admin.patch('/api/webb/admin/orders', {
      headers: { origin }, data: { orderId: first.orderId, status: 'ยกเลิก' },
    })).status()).toBe(200);
    await checkLocked();
    expect((await admin.patch('/api/webb/admin/orders', {
      headers: { origin }, data: { orderId: second.orderId, status: 'คืนเงินแล้ว' },
    })).status()).toBe(200);
    await page.reload();
    await expect(page.getByText('เฉลยจะแสดงหลังจากส่งข้อสอบในรายการที่ซื้อแล้ว')).toBeVisible();
    expect((await request.get(`${baseURL}/api/webb/student/solutions?purchaseId=${second.purchaseId}`)).status()).toBe(404);
  } finally {
    if (solutionIds.length) await db.query('delete from webb_exam_solutions where id = any($1::text[])', [solutionIds]);
    for (const mediaPath of mediaPaths) fs.rmSync(mediaPath);
    await admin.dispose();
    await db.end();
  }
});

test('Released Admin Solution reaches an entitled Student UI with the same persisted content after reload', async ({ request, playwright, page }) => {
  const db = await verifyDatabaseTarget(isolatedDatabaseUrl());
  const adminContext = await playwright.request.newContext({ baseURL });
  try {
    const loginResponse = await loginAdmin(adminContext);
    expect([200, 302]).toContain(loginResponse.status());
    const catalog = await adminContext.get(`${baseURL}/api/webb/catalog`);
    expect(catalog.status()).toBe(200);
    const offers = (await catalog.json()).data.filter((item: any) => item.readiness?.purchasable && item.examVersion?.id);
    let selected: { offer: any; solution: any } | undefined;
    for (const offer of offers) {
      const response = await adminContext.get(`${baseURL}/api/webb/admin/solutions?examVersionId=${encodeURIComponent(offer.examVersion.id)}`);
      expect(response.status()).toBe(200);
      const rows = (await response.json()).data;
      const version = await db.query<{ parts: Array<{ partId: string }> }>(
        "select manifest->'parts' as parts from webb_exam_versions where id = $1", [offer.examVersion.id],
      );
      const purchasedParts = new Set<string>(offer.offer.requiredParts);
      const includesWholeVersion = version.rows[0]?.parts.every(({ partId }) => purchasedParts.has(partId));
      const solution = rows.find((row: any) => row.status === 'RELEASED' && row.content?.kind === 'Video' &&
        typeof row.content?.name === 'string' && row.content.name.length > 0 &&
        (row.partId ? purchasedParts.has(row.partId) : includesWholeVersion));
      if (solution) { selected = { offer, solution }; break; }
    }
    expect(selected, 'Expected an existing purchasable Published Version with an Admin Released Video Solution').toBeTruthy();
    const candidate = selected!;

    await registerFreshStudent(request, baseURL);
    const orderResponse = await request.post(`${baseURL}/api/webb/orders`, {
      headers: { origin: new URL(baseURL).origin, 'idempotency-key': `solution-release-${Date.now()}` },
      data: { items: [{ offerId: candidate.offer.offer.id, examSetId: candidate.offer.examSet.id, quote: candidate.offer.offer.quote }] },
    });
    expect(orderResponse.status()).toBe(201);
    const order = (await orderResponse.json()).data;
    const payment = await request.post(`${baseURL}/api/webb/orders/${order.id}/pay`, {
      headers: { origin: new URL(baseURL).origin }, data: { outcome: 'success' },
    });
    expect(payment.status()).toBe(200);
    const purchases = (await (await request.get(`${baseURL}/api/webb/exam/entitlements`)).json()).data;
    const purchase = purchases.find((row: any) => row.examVersionId === candidate.offer.examVersion.id && row.examStatus === 'available');
    expect(purchase).toBeTruthy();
    const attemptResponse = await request.post(`${baseURL}/api/webb/exam/attempts`, {
      headers: { origin: new URL(baseURL).origin }, data: { purchaseId: purchase.id },
    });
    expect(attemptResponse.status()).toBe(201);
    const attempt = (await attemptResponse.json()).data;
    const question = attempt.exam.questions[0];
    const answer = question.content?.schemaVersion === 1 ? question.content.choices[0].id : '1';
    const submit = await request.post(`${baseURL}/api/webb/exam/attempts/${attempt.attempt.id}/submit`, {
      headers: { origin: new URL(baseURL).origin }, data: { answers: { [question.id]: answer } },
    });
    expect(submit.status()).toBe(200);

    const studentSolutionsResponse = await request.get(`${baseURL}/api/webb/student/solutions?purchaseId=${encodeURIComponent(purchase.id)}`);
    expect(studentSolutionsResponse.status()).toBe(200);
    const studentSolutions = (await studentSolutionsResponse.json()).data;
    const studentSolution = studentSolutions.find((row: any) => row.id === candidate.solution.id);
    expect(studentSolution?.content).toEqual(candidate.solution.content);
    const persisted = await db.query('select "status", "content" from "webb_exam_solutions" where "id" = $1', [candidate.solution.id]);
    expect(persisted.rows).toEqual([{ status: 'RELEASED', content: candidate.solution.content }]);

    await page.context().addCookies((await request.storageState()).cookies);
    await page.goto(`${baseURL}/webb/solutions`, { waitUntil: 'domcontentloaded' });
    await expect(page.locator('.wb-solution-purchase')).toContainText(candidate.solution.content.name);
    await expect(page.getByText('สมชาย ศิริกุล', { exact: true })).toHaveCount(0);
    await page.reload({ waitUntil: 'domcontentloaded' });
    await expect(page.locator('.wb-solution-purchase')).toContainText(candidate.solution.content.name);
  } finally {
    await adminContext.dispose();
    await db.end();
  }
});

test('Admin Solution publish action calls the live API and keeps persisted status on API failure', async ({ request, playwright, page }) => {
  const db = await verifyDatabaseTarget(isolatedDatabaseUrl());
  const adminContext = await playwright.request.newContext({ baseURL });
  try {
    const loginResponse = await loginAdmin(adminContext);
    expect([200, 302]).toContain(loginResponse.status());
    const persistedRows = await db.query(`
      select s."id", s."status", s."examVersionId", v."examSetId"
      from "webb_exam_solutions" s
      join "webb_exam_versions" v on v."id" = s."examVersionId"
      order by s."id"
      limit 1
    `);
    const persisted = persistedRows.rows[0];
    test.skip(!persisted, 'No persisted Solution is available for the Admin UI action check');
    const catalog = (await (await adminContext.get(`${baseURL}/api/webb/admin/catalog`)).json()).data;
    const boundSet = catalog.examSets.find((set: any) => set.id === persisted.examSetId && set.productId && catalog.products.some((product: any) => product.id === set.productId));
    expect(boundSet).toBeTruthy();
    const solutionResponse = await adminContext.get(`${baseURL}/api/webb/admin/solutions?examVersionId=${encodeURIComponent(persisted.examVersionId)}`);
    expect(solutionResponse.status()).toBe(200);
    const candidate = (await solutionResponse.json()).data.find((row: any) => row.id === persisted.id);
    test.skip(!candidate, 'No persisted Solution is available for the Admin UI action check');

    await page.context().addCookies((await adminContext.storageState()).cookies);
    let requestedSolutionId = '';
    let initialStatus: string | undefined;
    await page.route('**/api/webb/admin/solutions/*', async (route) => {
      if (route.request().method() !== 'PATCH') return route.continue();
      requestedSolutionId = new URL(route.request().url()).pathname.split('/').at(-1) || '';
      const beforeRequest = await db.query('select "status" from "webb_exam_solutions" where "id" = $1', [requestedSolutionId]);
      initialStatus = beforeRequest.rows[0]?.status;
      await route.fulfill({
        status: 409,
        contentType: 'application/json',
        body: JSON.stringify({ ok: false, error: 'Solution is not ready for this action' }),
      });
    });
    await page.goto(`${baseURL}/webb/admin/solutions?product=${encodeURIComponent(boundSet.productId)}&set=${encodeURIComponent(boundSet.id)}`);
    const action = page.getByRole('button', { name: /^(พักเผยแพร่|เผยแพร่)$/ }).first();
    await expect(action).toBeVisible();
    const actionResponse = page.waitForResponse((response) => response.url().includes('/api/webb/admin/solutions/') && response.request().method() === 'PATCH');
    await action.click();
    expect((await actionResponse).status()).toBe(409);
    expect(requestedSolutionId).toBeTruthy();
    await expect(action).toBeVisible();
    const persistedStatus = await db.query('select "status" from "webb_exam_solutions" where "id" = $1', [requestedSolutionId]);
    expect(persistedStatus.rows[0]?.status).toBe(initialStatus);
  } finally {
    await adminContext.dispose();
    await db.end();
  }
});

test('Student feedback requires authentication and rejects an incomplete message', async ({ request, playwright }) => {
  const anonymous = await playwright.request.newContext({ baseURL });
  const url = `${baseURL}/api/webb/student/feedback`;
  const headers = { origin: new URL(baseURL).origin };
  try {
    const data = { kind: 'ข้อเสนอแนะ', message: 'UAT invalid feedback' };
    expect((await anonymous.post(url, { headers, data })).status()).toBe(401);
    await registerFreshStudent(request, baseURL);
    const response = await request.post(url, { headers, data });
    expect(response.status()).toBe(400);
    expect(await response.json()).toMatchObject({ ok: false, error: 'ข้อมูลความคิดเห็นไม่ถูกต้อง' });
  } finally {
    await anonymous.dispose();
  }
});
