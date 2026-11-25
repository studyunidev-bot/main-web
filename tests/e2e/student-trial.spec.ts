import { test, expect } from '@playwright/test';
import * as dotenv from 'dotenv';
import * as path from 'path';
import { registerFreshStudent } from './support/register-fresh-student';

dotenv.config({ path: path.resolve(process.cwd(), '.env.e2e.local') });
dotenv.config({ path: path.resolve(process.cwd(), '.env.local') });

const baseURL = process.env.WEBB_E2E_BASE_URL || 'http://localhost:3003';

test.describe('Task 6: Public Catalog and Trial Exam E2E', () => {
  test('Step 1 & 2: Anonymous catalog and products browse', async ({ request, page }) => {
    // Step 1: Anonymous GET /api/webb/catalog
    const catalogRes = await request.get(`${baseURL}/api/webb/catalog`);
    expect(catalogRes.status()).toBe(200);
    const catalogBody = await catalogRes.json();
    expect(catalogBody.ok).toBe(true);
    expect(Array.isArray(catalogBody.data)).toBe(true);
    expect(catalogBody.data.length).toBeGreaterThan(0);

    // Verify published item appears, DRAFT does not
    for (const item of catalogBody.data) {
      if (item.readiness?.purchasable) {
        expect(item.examVersion?.id).toBeTruthy();
      }
      expect(['AVAILABLE', 'COMING_SOON']).toContain(item.visibility);
      if (item.visibility === 'COMING_SOON') expect(item.readiness.purchasable).toBe(false);
    }
    console.log(`Catalog contains ${catalogBody.data.length} published products`);

    // Step 2: Browse /webb/products
    const pageRes = await page.goto(`${baseURL}/webb/products`, { waitUntil: 'domcontentloaded' });
    expect(pageRes?.status()).toBe(200);
    const title = await page.title();
    console.log(`Page /webb/products rendered, title: ${title}`);

    // Step 3: an authenticated Student starts a PostgreSQL-backed trial attempt.
    await registerFreshStudent(request, baseURL);
    const trialRes = await request.post(`${baseURL}/api/webb/exam/trial/attempts`, {
      headers: { origin: new URL(baseURL).origin },
      data: { product: 'tgat1', set: 'A' },
    });
    const trialPayload = await trialRes.json();
    expect(trialRes.status(), JSON.stringify(trialPayload)).toBe(201);
    const trialBody = trialPayload.data;
    expect(trialBody.attempt?.id).not.toBe('trial');
    const durationSeconds = trialBody.attempt?.durationSeconds;
    expect(Number.isInteger(durationSeconds)).toBe(true);
    expect(durationSeconds).toBeGreaterThan(0);
    expect(trialBody.exam?.durationSeconds).toBe(durationSeconds);
    expect(Date.parse(trialBody.attempt.deadlineAt) - Date.parse(trialBody.attempt.startedAt)).toBe(durationSeconds * 1000);
    expect(Array.isArray(trialBody.exam?.questions)).toBe(true);
    expect(trialBody.exam.questions.length).toBeGreaterThan(0);
    console.log(`Trial exam loaded: duration=${trialBody.attempt.durationSeconds}s, questions=${trialBody.exam.questions.length}`);

    const resumed = await request.get(`${baseURL}/api/webb/exam/trial?product=tgat1&set=A`);
    expect(resumed.status()).toBe(200);
    expect((await resumed.json()).data.attempt.id).toBe(trialBody.attempt.id);
  });
});
