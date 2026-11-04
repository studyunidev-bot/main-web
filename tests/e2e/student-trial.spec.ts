import { test, expect } from '@playwright/test';
import * as dotenv from 'dotenv';
import * as path from 'path';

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
      expect(item.examVersion.id).toBeTruthy();
      expect(item.visibility).toBe('AVAILABLE');
    }
    console.log(`Catalog contains ${catalogBody.data.length} published products`);

    // Step 2: Browse /webb/products
    const pageRes = await page.goto(`${baseURL}/webb/products`, { waitUntil: 'domcontentloaded' });
    expect(pageRes?.status()).toBe(200);
    const title = await page.title();
    console.log(`Page /webb/products rendered, title: ${title}`);

    // Step 3: Trial exam GET API
    const trialRes = await request.get(`${baseURL}/api/webb/exam/trial?product=tgat1&set=A`);
    expect(trialRes.status()).toBe(200);
    const trialBody = await trialRes.json();
    expect(trialBody.attempt?.id).toBe('trial');
    expect(trialBody.attempt?.durationSeconds).toBe(3600);
    expect(Array.isArray(trialBody.exam?.questions)).toBe(true);
    expect(trialBody.exam.questions.length).toBeGreaterThan(0);
    console.log(`Trial exam loaded: duration=${trialBody.attempt.durationSeconds}s, questions=${trialBody.exam.questions.length}`);
  });
});
