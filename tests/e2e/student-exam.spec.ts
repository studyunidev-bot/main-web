import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { test, expect } from '@playwright/test';
import { parse } from 'dotenv';
import { Client } from 'pg';
import { registerFreshStudent } from './support/register-fresh-student';

test('Paid exam resumes with saved answers and deadline, then publishes one result', async ({ page, baseURL }) => {
  const origin = new URL(baseURL!).origin;
  const databaseUrl = parse(readFileSync('.env.e2e.local')).DATABASE_URL;
  if (!databaseUrl || !URL.canParse(databaseUrl)) throw new Error('Configure a valid WebB E2E database URL');
  const target = new URL(databaseUrl);
  expect(['localhost', '127.0.0.1']).toContain(new URL(origin).hostname);
  expect(['localhost', '127.0.0.1']).toContain(target.hostname);
  expect(decodeURIComponent(target.pathname.slice(1))).toMatch(/(^|[_-])(e2e|test|closeout)([_-]|$)/i);
  expect(databaseUrl === parse(readFileSync('.env.local')).DATABASE_URL, 'The app and test database URLs must match').toBe(true);

  const db = new Client({ connectionString: databaseUrl });
  await db.connect();
  try {
    await db.query('BEGIN READ ONLY');
    const request = page.request;
    const catalogResponse = await request.get('/api/webb/catalog');
    expect(catalogResponse.ok()).toBe(true);
    const { data: catalog } = await catalogResponse.json();
    const product = catalog.find((row: any) => row.readiness.purchasable && row.offer.isPrimary !== false);
    expect(product).toBeTruthy();
    const binding = await db.query(
      'SELECT "examVersionId" FROM webb_offer_sets WHERE "offerId" = $1 AND "examSetId" = $2',
      [product.offer.id, product.examSet.id],
    );
    expect(binding.rows).toEqual([{ examVersionId: product.examVersion.id }]);

    await registerFreshStudent(request, origin);
    const orderResponse = await request.post('/api/webb/orders', {
      headers: { origin, 'idempotency-key': `exam-flow-${randomUUID()}` },
      data: { items: [{ offerId: product.offer.id, examSetId: product.examSet.id, quote: product.offer.quote }] },
    });
    expect(orderResponse.status()).toBe(201);
    const { data: order } = await orderResponse.json();
    const payment = await request.post(`/api/webb/orders/${order.id}/pay`, { headers: { origin }, data: { outcome: 'success' } });
    expect(payment.status()).toBe(200);
    expect(await payment.json()).toMatchObject({ data: { status: 'PAID', paymentMethod: 'Payment Simulator (Demo)' } });

    const entitlements = await request.get('/api/webb/exam/entitlements');
    expect(entitlements.ok()).toBe(true);
    const purchase = (await entitlements.json()).data.find((item: any) => item.orderId === order.id && item.examStatus === 'available');
    expect(purchase).toBeTruthy();
    const purchaseId = purchase.id;

    const start = () => request.post('/api/webb/exam/attempts', { headers: { origin }, data: { purchaseId } });
    const started = await start();
    expect(started.status()).toBe(201);
    const { data: { attempt } } = await started.json();
    const attemptPath = `/api/webb/exam/attempts/${attempt.id}`;
    const examUrl = `/webb/exam?${new URLSearchParams({
      product: purchase.productId, set: purchase.setName, purchaseId, attempt: attempt.id, type: 'purchased',
    })}`;
    await page.goto(examUrl);
    const firstChoice = page.getByRole('button', { name: /^ข้อ \d+ ตัวเลือก 1$/ }).first();
    const countdown = page.getByLabel('เวลาที่เหลือ');
    const remainingSeconds = async () => (await countdown.innerText()).trim().split(':')
      .map(Number).reduce((total, part) => total * 60 + part, 0);
    await expect(firstChoice).toBeVisible();
    await expect(countdown).toHaveText(/^\d{2}:\d{2}:\d{2}$/);

    const saveResponse = page.waitForResponse((response) =>
      new URL(response.url()).pathname === attemptPath && response.request().method() === 'PATCH');
    await firstChoice.click();
    const saved = await saveResponse;
    expect(saved.status()).toBe(200);
    const { answers } = saved.request().postDataJSON();
    expect(Object.keys(answers)).toHaveLength(1);

    const initialTime = await remainingSeconds();
    await expect.poll(remainingSeconds).toBeLessThan(initialTime);
    const beforeReload = await remainingSeconds();
    await page.reload();
    await expect(firstChoice).toHaveAttribute('aria-pressed', 'true');
    await expect(countdown).toHaveText(/^\d{2}:\d{2}:\d{2}$/);
    const afterReload = await remainingSeconds();
    expect(afterReload).toBeGreaterThan(0);
    expect(afterReload).toBeLessThanOrEqual(beforeReload);

    const resumed = await request.get(attemptPath);
    expect(resumed.status()).toBe(200);
    const { data: active } = await resumed.json();
    expect(active.attempt).toMatchObject({ id: attempt.id, deadlineAt: attempt.deadlineAt, status: 'in_progress' });
    expect(active.answers).toEqual(answers);
    const attempts = await db.query(
      `SELECT id, "deadlineAt" AT TIME ZONE 'UTC' AS "deadlineAt", "answersJson" FROM webb_attempts WHERE "purchaseId" = $1`,
      [purchaseId],
    );
    expect(attempts.rows).toEqual([{ id: attempt.id, deadlineAt: new Date(attempt.deadlineAt), answersJson: answers }]);

    await page.getByRole('button', { name: 'ส่งคำตอบ', exact: true }).click();
    const submitResponse = page.waitForResponse((response) =>
      new URL(response.url()).pathname === `${attemptPath}/submit` && response.request().method() === 'POST');
    await page.getByRole('button', { name: 'ยืนยันส่งคำตอบ', exact: true }).click();
    expect((await submitResponse).status()).toBe(200);
    await page.waitForURL((url) => url.pathname === '/webb/student' && url.searchParams.has('result'));
    const resultId = new URL(page.url()).searchParams.get('result')!;

    const replay = await request.post(`${attemptPath}/submit`, { headers: { origin }, data: { answers } });
    expect(replay.status()).toBe(200);
    expect(await replay.json()).toMatchObject({ replayed: true, data: { id: resultId } });
    expect((await start()).status()).toBe(409);

    const stored = await db.query(
      `SELECT a.id AS "attemptId", r.id, r."totalScore", r."maxScore", r."isPublished", a.status
       FROM webb_attempts a LEFT JOIN webb_exam_results r ON r."attemptId" = a.id WHERE a."purchaseId" = $1`,
      [purchaseId],
    );
    expect(stored.rows).toEqual([expect.objectContaining({ attemptId: attempt.id, id: resultId, status: 'submitted', isPublished: true })]);
    const [{ totalScore, maxScore }] = stored.rows;
    const results = await request.get(`/api/webb/student/results?result=${encodeURIComponent(resultId)}`);
    expect(results.ok()).toBe(true);
    expect((await results.json()).data).toEqual(expect.arrayContaining([expect.objectContaining({ id: resultId, totalScore, maxScore })]));
    await page.reload();
    await expect(page.locator('.wb-result-summary > strong')).toHaveText(`${totalScore.toFixed(1)}/${maxScore}`);
  } finally {
    await db.end();
  }
});
