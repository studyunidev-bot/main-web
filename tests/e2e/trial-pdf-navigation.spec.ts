import { expect, test } from '@playwright/test';
import { Client } from 'pg';
import { expectedWebbE2eDatabaseName } from './support/database-target';
import * as dotenv from 'dotenv';
import * as fs from 'node:fs';
import { getTrialDisplayTitle } from '../../src/components/webb/trial-display-title';
import { sortWebbTrialOfferings, type WebbTrialOffering } from '../../src/components/webb/webb-client-api';
import { trialRoomOfferings } from '../../src/components/webb/student/trial-catalog-plan';

test('trial rules show the same question total as the exam room', async ({ page, request }) => {
  const { data: offerings } = await (await request.get('/api/webb/exam/trial/catalog')).json() as {
    data: WebbTrialOffering[];
  };
  const available = trialRoomOfferings(sortWebbTrialOfferings(offerings));
  const first = available[0];
  test.skip(available.length < 2, 'Requires multiple trials with questions');
  const questionTotal = available.reduce((total, item) => total + item.questionCount, 0);
  await page.goto(`/webb/rules?${new URLSearchParams({ product: first!.productId, set: first!.set, type: 'trial' })}`);
  await expect(page.locator('.wb-rules-facts article').filter({ hasText: 'จำนวนข้อสอบ' }).locator('b')).toHaveText(`${questionTotal} ข้อ`);
  await page.getByRole('button', { name: 'เริ่มทำข้อสอบ', exact: true }).click();
  await page.getByRole('button', { name: 'รับทราบเริ่มทำข้อสอบ' }).click();
  await expect(page.locator('.wb-answer-panel-header > span')).toHaveText(`0/${questionTotal}`);
});

test('the regular trial entry reaches an independently created third PDF trial', async ({ page, request }) => {
  const result = await request.get('/api/webb/exam/trial/catalog');
  expect(result.ok()).toBeTruthy();
  const available = trialRoomOfferings(sortWebbTrialOfferings((await result.json()).data as WebbTrialOffering[]));
  const firstThree = available.slice(0, 3);
  test.skip(firstThree.length !== 3 || !firstThree.every(({ parts }) => parts.length === 1 && parts[0].examPdfUrl)
    || firstThree[0].productId !== firstThree[1].productId || firstThree[1].productId === firstThree[2].productId,
  'Requires two consecutive PDF trials sharing a product followed by an independent PDF trial');
  const starts: Array<{ product: string; set: string }> = [];
  const pdfUrls: string[] = [];
  page.on('request', (req) => {
    const path = new URL(req.url()).pathname;
    if (path === '/api/webb/exam/trial/attempts' && req.method() === 'POST') starts.push(req.postDataJSON());
    if (path === '/api/webb/exam/trial/artifacts') pdfUrls.push(req.url());
  });

  await page.goto('/webb/rules?type=trial&back=home');
  await page.getByRole('button', { name: 'เริ่มทำข้อสอบ', exact: true }).click();
  await page.getByRole('button', { name: 'รับทราบเริ่มทำข้อสอบ' }).click();
  const assertTrial = async (index: number) => {
    const row = firstThree[index];
    await expect(page.locator(`[data-exam-section-index="${index}"] canvas`).first()).toBeVisible({ timeout: 20_000 });
    await expect(page.locator('.wb-answer-instruction b')).toHaveText(getTrialDisplayTitle(row.title, row.set));
    await expect.poll(() => new URL(page.url()).searchParams.get('product')).toBe(row.productId);
    await expect.poll(() => new URL(page.url()).searchParams.get('set')).toBe(row.set);
  };
  await assertTrial(0);
  const firstAttempt = new URL(page.url()).searchParams.get('trialAttempt');
  const firstChoice = page.getByRole('button', { name: /ข้อ \d+ ตัวเลือก 1$/ }).first();
  await firstChoice.click();
  await page.getByRole('button', { name: 'ถัดไป', exact: true }).click();
  await assertTrial(1);
  const secondAttempt = new URL(page.url()).searchParams.get('trialAttempt');
  await page.getByRole('button', { name: 'ถัดไป', exact: true }).click();
  await assertTrial(2);
  const thirdAttempt = new URL(page.url()).searchParams.get('trialAttempt');
  expect(new Set([firstAttempt, secondAttempt, thirdAttempt]).size).toBe(3);
  expect(starts.map(({ product, set }) => ({ product, set }))).toEqual(
    firstThree.map(({ productId, set }) => ({ product: productId, set })),
  );
  await page.getByRole('button', { name: 'ย้อนกลับ', exact: true }).click();
  await assertTrial(1);
  expect(new URL(page.url()).searchParams.get('trialAttempt')).toBe(secondAttempt);
  await page.getByRole('button', { name: 'ย้อนกลับ', exact: true }).click();
  await assertTrial(0);
  await expect(firstChoice).toHaveAttribute('aria-pressed', 'true');
  expect(new URL(page.url()).searchParams.get('trialAttempt')).toBe(firstAttempt);
  expect(new Set(pdfUrls).size).toBe(pdfUrls.length);

  const firstAttemptUrl = `/api/webb/exam/trial/attempts/${firstAttempt}`;
  const beforeReload = (await (await page.request.get(firstAttemptUrl)).json()).data;
  const otherOffering = new URLSearchParams({ product: firstThree[1].productId, set: firstThree[1].set });
  expect((await page.request.get(`${firstAttemptUrl}?${otherOffering}`)).status()).toBe(404);
  await page.reload();
  await expect(firstChoice).toHaveAttribute('aria-pressed', 'true');
  await expect(page).toHaveURL(new RegExp(`trialAttempt=${firstAttempt}`));
  const resumed = (await (await page.request.get(firstAttemptUrl)).json()).data;
  expect(resumed.attempt.deadlineAt).toBe(beforeReload.attempt.deadlineAt);
  expect(resumed.answers).toEqual(beforeReload.answers);
  await page.getByRole('button', { name: 'ถัดไป', exact: true }).click();
  await assertTrial(1);
  await expect(page).toHaveURL(new RegExp(`trialAttempt=${secondAttempt}`));
  await page.getByRole('button', { name: 'ย้อนกลับ', exact: true }).click();
  await assertTrial(0);
  await expect(firstChoice).toHaveAttribute('aria-pressed', 'true');
});

test('trial PDF navigation loads each set once without missing-attempt errors', async ({ page, request, baseURL }) => {
  const response = await request.get('/api/webb/exam/trial/catalog');
  expect(response.ok()).toBeTruthy();
  const offerings = (await response.json()).data as Array<{ productId: string; set: string; title: string; parts: Array<{ examPdfUrl: string }> }>;
  const first = offerings.find((offering) => offering.parts.some((part) => part.examPdfUrl) &&
    offerings.filter((candidate) => candidate.productId === offering.productId && candidate.parts.some((part) => part.examPdfUrl)).length >= 2);
  test.skip(!first, 'Requires a trial product with at least two PDF sets');
  const sets = offerings.filter((offering) => offering.productId === first!.productId && offering.parts.some((part) => part.examPdfUrl));
  const failed: string[] = [];
  const starts: string[] = [];
  const lookups: string[] = [];
  const pdfRequests: string[] = [];
  page.on('request', (result) => {
    const url = new URL(result.url());
    if (url.pathname === '/api/webb/exam/trial/artifacts') pdfRequests.push(url.search);
    if (url.pathname === '/api/webb/exam/trial' && url.searchParams.get('optional') === '1') {
      lookups.push(url.searchParams.get('set') || '');
    }
  });
  page.on('response', (result) => {
    if (!result.url().includes('/api/webb/exam/trial')) return;
    if (result.status() >= 400) failed.push(`${result.status()} ${new URL(result.url()).pathname}`);
    if (result.request().method() === 'POST' && result.url().endsWith('/attempts')) starts.push(String(result.status()));
  });
  const opening = page.waitForResponse((entry) => entry.url().endsWith('/api/webb/exam/trial/attempts') && entry.request().method() === 'POST');
  await page.goto(`${baseURL}/webb/exam?product=${encodeURIComponent(first!.productId)}&set=${encodeURIComponent(first!.set)}&type=trial`);
  const startingRound = (await (await opening).json()).data.attempt;
  await expect(page.locator('.wb-pdf-viewer canvas').first()).toBeVisible({ timeout: 20_000 });
  const firstChoice = page.getByRole('button', { name: /ข้อ \d+ ตัวเลือก 1$/ }).first();
  const saved = page.waitForResponse((entry) => entry.url().endsWith(`/attempts/${startingRound.id}`) && entry.request().method() === 'PATCH');
  await firstChoice.click();
  expect((await saved).status()).toBe(200);
  const priorLookups = lookups.length;
  await page.getByRole('button', { name: 'ถัดไป', exact: true }).click();
  await expect(page.locator('.wb-answer-instruction b')).toHaveText(getTrialDisplayTitle(sets[1].title, sets[1].set));
  await expect(page.locator('.wb-pdf-viewer canvas').first()).toBeVisible({ timeout: 20_000 });
  await page.waitForTimeout(1000);
  await expect(page.locator('.wb-answer-instruction b')).toHaveText(getTrialDisplayTitle(sets[1].title, sets[1].set));
  expect(failed).toEqual([]);
  expect(starts.length).toBeLessThanOrEqual(2);
  expect(lookups.slice(priorLookups).filter((set) => set === sets[0].set)).toHaveLength(1);
  await page.getByRole('button', { name: 'ย้อนกลับ', exact: true }).click();
  await expect(page.locator('.wb-answer-instruction b')).toHaveText(getTrialDisplayTitle(sets[0].title, sets[0].set));
  await expect(page.locator('.wb-pdf-viewer canvas').first()).toBeVisible({ timeout: 20_000 });
  await expect(firstChoice).toHaveAttribute('aria-pressed', 'true');
  await expect(page).toHaveURL(new RegExp(`trialAttempt=${startingRound.id}`));
  const reused = await page.request.get(`/api/webb/exam/trial/attempts/${startingRound.id}`);
  expect((await reused.json()).data.attempt.deadlineAt).toBe(startingRound.deadlineAt);
  await page.waitForTimeout(500);
  const counts = new Map<string, number>();
  for (const url of pdfRequests) counts.set(url, (counts.get(url) || 0) + 1);
  expect([...counts.values()].every((count) => count === 1)).toBeTruthy();
});

test('near the end, preload an existing next trial without starting another attempt', async ({ page, request, baseURL }) => {
  const offerings = (await (await request.get('/api/webb/exam/trial/catalog')).json()).data as Array<{ productId: string; set: string; title: string; parts: Array<{ examPdfUrl: string }> }>;
  const first = offerings.find((item) => item.parts.some((part) => part.examPdfUrl) && offerings.filter((other) => other.productId === item.productId && other.parts.some((part) => part.examPdfUrl)).length >= 2);
  test.skip(!first, 'Requires a trial product with at least two PDF sets');
  const sets = offerings.filter((item) => item.productId === first!.productId && item.parts.some((part) => part.examPdfUrl));
  let nextAttempt: string;
  await page.route('**/api/webb/exam/trial/attempts', async (route) => {
    const firstOpen = await route.fetch();
    const existing = await page.request.post('/api/webb/exam/trial/attempts', {
      headers: { origin: new URL(baseURL!).origin },
      data: { product: first!.productId, set: sets[1].set, entryId: route.request().postDataJSON().entryId },
    });
    expect(existing.status()).toBe(201);
    nextAttempt = (await existing.json()).data.attempt.id;
    await route.fulfill({ response: firstOpen });
  }, { times: 1 });
  const preloaded = page.waitForResponse((res) => res.url().includes('/api/webb/exam/trial/artifacts?') && new URL(res.url()).searchParams.get('attempt') === nextAttempt && res.status() === 200, { timeout: 25_000 });
  await page.goto(`${baseURL}/webb/exam?product=${encodeURIComponent(first!.productId)}&set=${encodeURIComponent(first!.set)}&type=trial`);
  await expect(page.locator('[data-exam-section-index="0"] canvas').first()).toBeVisible({ timeout: 20_000 });
  let starts = 0;
  page.on('request', (req) => { if (req.method() === 'POST' && req.url().endsWith('/api/webb/exam/trial/attempts')) starts++; });
  await page.locator('[data-testid="exam-document-sequence"]').evaluate((container) => {
    const firstSection = container.querySelector<HTMLElement>('[data-exam-section-index="0"]')!;
    container.scrollTop += firstSection.getBoundingClientRect().bottom - container.getBoundingClientRect().bottom - 400;
  });
  await preloaded;
  await expect(page.locator('.wb-answer-instruction b')).toHaveText(getTrialDisplayTitle(sets[0].title, sets[0].set));
  expect(starts).toBe(0);
});

test('approaching a new trial does not start its timer before navigation', async ({ page, request, baseURL }) => {
  const offerings = (await (await request.get('/api/webb/exam/trial/catalog')).json()).data as Array<{ productId: string; set: string; title: string; parts: Array<{ examPdfUrl: string }> }>;
  const first = offerings.find((item) => item.parts.some((part) => part.examPdfUrl) && offerings.filter((other) => other.productId === item.productId && other.parts.some((part) => part.examPdfUrl)).length >= 2);
  test.skip(!first, 'Requires a trial product with at least two PDF sets');
  await page.goto(`${baseURL}/webb/exam?product=${encodeURIComponent(first!.productId)}&set=${encodeURIComponent(first!.set)}&type=trial`);
  await expect(page.locator('[data-exam-section-index="0"] canvas').first()).toBeVisible({ timeout: 20_000 });
  let starts = 0;
  page.on('request', (req) => { if (req.method() === 'POST' && req.url().endsWith('/api/webb/exam/trial/attempts')) starts++; });
  await page.locator('[data-testid="exam-document-sequence"]').evaluate((container) => {
    const firstSection = container.querySelector<HTMLElement>('[data-exam-section-index="0"]')!;
    container.scrollTop += firstSection.getBoundingClientRect().bottom - container.getBoundingClientRect().bottom - 400;
  });
  await page.waitForTimeout(500);
  expect(starts).toBe(0);
  await expect(page.locator('.wb-answer-instruction b')).toHaveText(getTrialDisplayTitle(first!.title, first!.set));
});

test('scrolling between trial PDFs keeps document positions and follows the answer paper', async ({ page, request, baseURL }) => {
  const offerings = (await (await request.get('/api/webb/exam/trial/catalog')).json()).data as Array<{ productId: string; set: string; title: string; parts: Array<{ examPdfUrl: string }> }>;
  const first = offerings.find((item) => item.parts.some((part) => part.examPdfUrl) && offerings.filter((other) => other.productId === item.productId && other.parts.some((part) => part.examPdfUrl)).length >= 2);
  test.skip(!first, 'Requires a trial product with at least two PDF sets');
  const sets = offerings.filter((item) => item.productId === first!.productId && item.parts.some((part) => part.examPdfUrl));
  await page.goto(`${baseURL}/webb/exam?product=${encodeURIComponent(first!.productId)}&set=${encodeURIComponent(first!.set)}&type=trial`);
  await expect(page.locator('[data-exam-section-index="0"] canvas').first()).toBeVisible({ timeout: 20_000 });
  const firstSection = page.locator('[data-exam-section-index="0"]');
  const initialHeight = await firstSection.evaluate((node) => node.getBoundingClientRect().height);
  expect(initialHeight).toBeGreaterThan(480);
  await page.locator('[data-testid="exam-document-sequence"]').evaluate((container) => {
    const sections = container.querySelectorAll<HTMLElement>('[data-exam-section-index]');
    container.scrollTop += sections[1].getBoundingClientRect().top - container.getBoundingClientRect().top + 10;
  });
  await expect(page.locator('[data-exam-section-index="1"] canvas').first()).toBeVisible({ timeout: 20_000 });
  await expect.poll(() => firstSection.evaluate((node) => node.getBoundingClientRect().height)).toBeGreaterThan(initialHeight - 2);
  await expect(page.locator('.wb-answer-instruction b')).toHaveText(getTrialDisplayTitle(sets[1].title, sets[1].set));
  await page.locator('[data-testid="exam-document-sequence"]').hover();
  await page.mouse.wheel(0, -10);
  await page.locator('[data-testid="exam-document-sequence"]').evaluate((container) => {
    const section = container.querySelector<HTMLElement>('[data-exam-section-index="0"]')!;
    container.scrollTop += section.getBoundingClientRect().bottom - container.getBoundingClientRect().bottom - 100;
  });
  await expect(page.locator('.wb-answer-instruction b')).toHaveText(getTrialDisplayTitle(sets[0].title, sets[0].set));
  await expect(firstSection.locator('canvas').first()).toBeVisible({ timeout: 20_000 });
});

test('slow trial switch from a real wheel scroll stays on the next set', async ({ page, request, baseURL }) => {
  const offerings = (await (await request.get('/api/webb/exam/trial/catalog')).json()).data as Array<{ productId: string; set: string; title: string; parts: Array<{ examPdfUrl: string }> }>;
  const first = offerings.find((item) => item.parts.some((part) => part.examPdfUrl) && offerings.filter((other) => other.productId === item.productId && other.parts.some((part) => part.examPdfUrl)).length >= 2);
  test.skip(!first, 'Requires a trial product with at least two PDF sets');
  const sets = offerings.filter((item) => item.productId === first!.productId && item.parts.some((part) => part.examPdfUrl));
  const starts: string[] = [];
  await page.route('**/api/webb/exam/trial/attempts', async (route) => {
    if (route.request().method() === 'POST') {
      const body = route.request().postDataJSON() as { set: string };
      starts.push(body.set);
      if (body.set === sets[1].set) await new Promise((resolve) => setTimeout(resolve, 1500));
    }
    await route.continue();
  });
  await page.goto(`${baseURL}/webb/exam?product=${encodeURIComponent(first!.productId)}&set=${encodeURIComponent(first!.set)}&type=trial`);
  await expect(page.locator('[data-exam-section-index="0"] canvas').first()).toBeVisible({ timeout: 20_000 });
  const sequence = page.locator('[data-testid="exam-document-sequence"]');
  await sequence.evaluate((container) => {
    const firstSection = container.querySelector<HTMLElement>('[data-exam-section-index="0"]')!;
    container.scrollTop += firstSection.getBoundingClientRect().bottom - container.getBoundingClientRect().bottom - 80;
  });
  await sequence.hover();
  for (let i = 0; i < 5; i++) { await page.mouse.wheel(0, 400); await page.waitForTimeout(150); }
  await expect(page.locator('.wb-answer-panel')).toContainText(getTrialDisplayTitle(sets[1].title, sets[1].set), { timeout: 15_000 });
  await expect(page.locator('[data-exam-section-index="1"] canvas').first()).toBeVisible({ timeout: 20_000 });
  await page.waitForTimeout(2000);
  await expect(page.locator('.wb-answer-panel')).toContainText(getTrialDisplayTitle(sets[1].title, sets[1].set));
  expect(starts.filter((set) => set === sets[0].set)).toHaveLength(1);
  expect(starts.filter((set) => set === sets[1].set)).toHaveLength(1);
});

test('the final unloaded trial is reachable by scrolling in a tall viewport', async ({ page, request, baseURL }) => {
  const offerings = (await (await request.get('/api/webb/exam/trial/catalog')).json()).data as Array<{ productId: string; set: string; title: string; parts: Array<{ examPdfUrl: string }> }>;
  const first = offerings.find((item) => item.parts.some((part) => part.examPdfUrl) && offerings.filter((other) => other.productId === item.productId && other.parts.some((part) => part.examPdfUrl)).length >= 2);
  test.skip(!first, 'Requires a trial product with at least two PDF sets');
  const sets = offerings.filter((item) => item.productId === first!.productId && item.parts.some((part) => part.examPdfUrl)).slice(0, 2);
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.route('**/api/webb/exam/trial/catalog', async (route) => {
    const response = await route.fetch();
    const body = await response.json();
    await route.fulfill({ response, json: { ...body, data: sets } });
  });
  await page.goto(`${baseURL}/webb/exam?product=${encodeURIComponent(first!.productId)}&set=${encodeURIComponent(first!.set)}&type=trial`);
  await expect(page.locator('[data-exam-section-index="0"] canvas').first()).toBeVisible({ timeout: 20_000 });
  const sequence = page.locator('[data-testid="exam-document-sequence"]');
  await sequence.evaluate((container) => { container.scrollTop = container.scrollHeight; });
  await sequence.hover();
  await page.mouse.wheel(0, 1000);
  await expect(page.locator('.wb-answer-panel')).toContainText(getTrialDisplayTitle(sets[1].title, sets[1].set), { timeout: 10_000 });
  await expect(page.locator('[data-exam-section-index="1"] canvas').first()).toBeVisible({ timeout: 20_000 });
});

test('scrolling slightly above the next trial keeps its first page and answers active', async ({ page, request, baseURL }) => {
  const offerings = (await (await request.get('/api/webb/exam/trial/catalog')).json()).data as Array<{ productId: string; set: string; title: string; parts: Array<{ examPdfUrl: string }> }>;
  const first = offerings.find((item) => item.parts.some((part) => part.examPdfUrl) && offerings.filter((other) => other.productId === item.productId && other.parts.some((part) => part.examPdfUrl)).length >= 2);
  test.skip(!first, 'Requires a trial product with at least two PDF sets');
  const sets = offerings.filter((item) => item.productId === first!.productId && item.parts.some((part) => part.examPdfUrl));
  await page.goto(`${baseURL}/webb/exam?product=${encodeURIComponent(first!.productId)}&set=${encodeURIComponent(first!.set)}&type=trial`);
  await expect(page.locator('[data-exam-section-index="0"] canvas').first()).toBeVisible({ timeout: 20_000 });
  await page.getByRole('button', { name: 'ถัดไป', exact: true }).click();
  await expect(page.locator('[data-exam-section-index="1"] canvas').first()).toBeVisible({ timeout: 20_000 });
  const sequence = page.locator('[data-testid="exam-document-sequence"]');
  await sequence.hover();
  await page.mouse.wheel(0, -100);
  await page.waitForTimeout(600);
  await expect(page.locator('.wb-answer-instruction b')).toHaveText(getTrialDisplayTitle(sets[1].title, sets[1].set));
  await expect(page.locator('[data-exam-section-index="1"] canvas').first()).toBeVisible();
  await sequence.evaluate((container) => {
    const firstPage = container.querySelector<HTMLElement>('[data-exam-section-index="1"] [data-page="1"]')!;
    container.scrollTop -= container.getBoundingClientRect().bottom - firstPage.getBoundingClientRect().top + 100;
  });
  await expect(page.locator('.wb-answer-instruction b')).toHaveText(getTrialDisplayTitle(sets[0].title, sets[0].set));
});

test('an expired next trial waits for an explicit restart and preserves the old answers', async ({ page, request, baseURL }) => {
  const isolated = dotenv.parse(fs.readFileSync('.env.e2e.local', 'utf8')).DATABASE_URL;
  const local = dotenv.parse(fs.readFileSync('.env.local', 'utf8')).DATABASE_URL;
  const database = new URL(isolated);
  const databaseName = decodeURIComponent(database.pathname.slice(1));
  test.skip(isolated !== local || database.hostname !== 'localhost' || databaseName !== expectedWebbE2eDatabaseName(), 'Requires a disposable local WebB test database');
  const offerings = (await (await request.get('/api/webb/exam/trial/catalog')).json()).data as Array<{ productId: string; set: string; title: string; parts: Array<{ examPdfUrl: string }> }>;
  const first = offerings.find((item) => item.parts.some((part) => part.examPdfUrl) && offerings.filter((other) => other.productId === item.productId && other.parts.some((part) => part.examPdfUrl)).length >= 2);
  test.skip(!first, 'Requires a trial product with at least two PDF sets');
  const sets = offerings.filter((item) => item.productId === first!.productId && item.parts.some((part) => part.examPdfUrl));
  const db = new Client({ connectionString: isolated });
  await db.connect();
  try {
    const firstOpen = page.waitForResponse((response) => response.url().endsWith('/api/webb/exam/trial/attempts') && response.request().method() === 'POST');
    await page.goto(`${baseURL}/webb/exam?product=${encodeURIComponent(first!.productId)}&set=${encodeURIComponent(first!.set)}&type=trial`);
    await expect(page.locator('[data-exam-section-index="0"] canvas').first()).toBeVisible({ timeout: 20_000 });
    const existing = await page.request.post('/api/webb/exam/trial/attempts', {
      headers: { origin: new URL(baseURL!).origin }, data: {
        product: first!.productId, set: sets[1].set, entryId: (await firstOpen).request().postDataJSON().entryId,
      },
    });
    expect(existing.ok()).toBeTruthy();
    const old = (await existing.json()).data;
    const saved = await page.request.patch(`/api/webb/exam/trial/attempts/${encodeURIComponent(old.attempt.id)}`, {
      headers: { origin: new URL(baseURL!).origin },
      data: { expectedUpdatedAt: old.attempt.updatedAt, answers: { [old.exam.questions[0].id]: '1' } },
    });
    expect(saved.ok()).toBeTruthy();
    const before = await db.query('select "answersJson" from "webb_trial_attempts" where id = $1', [old.attempt.id]);
    expect(Object.keys(before.rows[0].answersJson)).toHaveLength(1);
    await db.query(`update "webb_trial_attempts" set "deadlineAt" = (now() at time zone 'UTC') - interval '1 second' where id = $1`, [old.attempt.id]);
    const next = page.waitForResponse((res) => res.url().endsWith('/api/webb/exam/trial/attempts') && res.request().method() === 'POST' && res.request().postDataJSON().set === sets[1].set);
    await page.getByRole('button', { name: 'ถัดไป', exact: true }).click();
    const reopened = await next;
    expect(reopened.status()).toBe(200);
    expect((await reopened.json()).data.attempt).toMatchObject({ id: old.attempt.id, status: 'expired' });
    await expect(page.getByRole('heading', { name: 'หมดเวลาสอบทดลองแล้ว' })).toBeVisible();
    await expect(page).toHaveURL(new RegExp(`trialAttempt=${old.attempt.id}`));
    await page.reload();
    await expect(page.getByRole('heading', { name: 'หมดเวลาสอบทดลองแล้ว' })).toBeVisible();
    await expect(page).toHaveURL(new RegExp(`trialAttempt=${old.attempt.id}`));
    const restarting = page.waitForResponse((res) => res.url().endsWith('/api/webb/exam/trial/attempts') && res.request().postDataJSON()?.restartFrom === old.attempt.id);
    await page.getByRole('button', { name: 'เริ่มทดลองสอบใหม่' }).click();
    const started = await restarting;
    expect(started.status()).toBe(201);
    const newAttempt = (await started.json()).data.attempt.id;
    expect(newAttempt).not.toBe(old.attempt.id);
    await expect(page.locator('[data-exam-section-index="1"] canvas').first()).toBeVisible({ timeout: 20_000 });
    const after = await db.query('select "status", "answersJson" from "webb_trial_attempts" where id = $1', [old.attempt.id]);
    expect(after.rows[0]).toEqual({ status: 'expired', answersJson: before.rows[0].answersJson });
  } finally {
    await db.end();
  }
});

test('an answer pressed just after the deadline reaches the expired trial state', async ({ page }) => {
  const isolated = dotenv.parse(fs.readFileSync('.env.e2e.local', 'utf8')).DATABASE_URL;
  const local = dotenv.parse(fs.readFileSync('.env.local', 'utf8')).DATABASE_URL;
  const database = new URL(isolated);
  test.skip(isolated !== local || database.hostname !== 'localhost' ||
    database.pathname.slice(1) !== expectedWebbE2eDatabaseName(), 'Requires a disposable local WebB test database');
  const db = new Client({ connectionString: isolated });
  await db.connect();
  try {
    const open = page.waitForResponse((r) => r.url().endsWith('/api/webb/exam/trial/attempts') && r.request().method() === 'POST');
    await page.goto('/webb/exam?type=trial');
    const { data } = await (await open).json();
    const choice = page.locator('#wb-answer-row-1').getByRole('button').first();
    await expect(choice).toBeVisible();
    await db.query(`update webb_trial_attempts set "deadlineAt" = (now() at time zone 'UTC') - interval '1 second' where id = $1`, [data.attempt.id]);
    // Move the wall clock between ticks and press the visible answer in the same browser task.
    await choice.evaluate((button, deadline) => {
      const now = Date.now;
      Date.now = () => Math.max(now(), deadline + 60_000);
      (button as HTMLButtonElement).click();
    }, Date.parse(data.attempt.deadlineAt));
    await expect(page.getByRole('heading', { name: 'หมดเวลาสอบทดลองแล้ว' })).toBeVisible();
    const result = await db.query('select status, "answersJson" from webb_trial_attempts where id = $1', [data.attempt.id]);
    expect(result.rows[0]).toMatchObject({ status: 'expired', answersJson: {} });
  } finally { await db.end(); }
});
