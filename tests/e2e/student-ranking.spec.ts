import { test, expect } from "@playwright/test";
import * as dotenv from "dotenv";
import * as path from "path";

dotenv.config({ path: path.resolve(process.cwd(), ".env.e2e.local") });
dotenv.config({ path: path.resolve(process.cwd(), ".env.local") });

test.describe("Task 9: Student Ranking, Solutions, Requests E2E", () => {
  const baseURL = process.env.WEBB_E2E_BASE_URL || "http://localhost:3003";
  const studentUsername = process.env.WEBB_E2E_STUDENT_USERNAME || "";
  const studentPassword = process.env.WEBB_E2E_STUDENT_PASSWORD || "";
  const examVersionId = "dac0e3c4-1c7f-4049-a35a-c93b482ca86e";

  test("Ranking suppression, Solutions entitlement, and Requests API verification", async ({ request, page }) => {
    // 1. Authenticate student
    const loginRes = await request.post(`${baseURL}/api/webb/auth/student/login`, {
      headers: { origin: baseURL },
      data: { identifier: studentUsername, password: studentPassword },
    });
    expect(loginRes.status()).toBe(200);

    // 2. Fetch entitlements to get student's purchase
    const entRes = await request.get(`${baseURL}/api/webb/exam/entitlements`);
    expect(entRes.status()).toBe(200);
    const entBody = await entRes.json();
    expect(entBody.ok).toBe(true);
    expect(Array.isArray(entBody.data)).toBe(true);
    const purchase = entBody.data[0];
    expect(purchase).toBeTruthy();
    const purchaseId = purchase.id;

    // 3. Test Ranking endpoint: valid ranking projection (cohort >= 10 in DB fixture)
    const rankingRes = await request.get(`${baseURL}/api/webb/student/ranking?examVersionId=${examVersionId}`);
    expect(rankingRes.status()).toBe(200);
    const rankingBody = await rankingRes.json();
    expect(rankingBody.ok).toBe(true);
    if (rankingBody.data.suppressed) {
      expect(rankingBody.data.rankPosition).toBeNull();
      console.log("Ranking cohort < 10 properly suppressed:", rankingBody.data);
    } else {
      expect(typeof rankingBody.data.rankPosition).toBe("number");
      expect(rankingBody.data.rankTotal).toBeGreaterThanOrEqual(10);
      console.log(`Ranking displayed for cohort >= 10: rank ${rankingBody.data.rankPosition} of ${rankingBody.data.rankTotal}`);
    }

    // 4. Test Solutions endpoint: valid purchaseId returns 200
    const solRes = await request.get(`${baseURL}/api/webb/student/solutions?purchaseId=${purchaseId}`);
    expect(solRes.status()).toBe(200);
    const solBody = await solRes.json();
    expect(solBody.ok).toBe(true);
    expect(Array.isArray(solBody.data)).toBe(true);
    console.log(`Solutions loaded: ${solBody.data.length} items`);

    // 5. Test Solutions endpoint: invalid or missing purchaseId rejected
    const badSolRes = await request.get(`${baseURL}/api/webb/student/solutions?purchaseId=00000000-0000-0000-0000-000000000000`);
    expect([400, 404]).toContain(badSolRes.status());

    // 6. Test Requests endpoint: GET student requests returns 200
    const reqRes = await request.get(`${baseURL}/api/webb/student/requests`);
    expect(reqRes.status()).toBe(200);
    const reqBody = await reqRes.json();
    expect(reqBody.ok).toBe(true);
    expect(Array.isArray(reqBody.data)).toBe(true);
    console.log(`Student requests loaded: ${reqBody.data.length} requests`);

    // 7. Page navigation in browser: /webb/ranking and /webb/solutions
    const pageNavRes1 = await page.goto(`${baseURL}/webb/ranking`, { waitUntil: "domcontentloaded" });
    expect(pageNavRes1?.status()).toBe(200);
    await expect(page).toHaveTitle(/อันดับ/);

    const pageNavRes2 = await page.goto(`${baseURL}/webb/solutions`, { waitUntil: "domcontentloaded" });
    expect(pageNavRes2?.status()).toBe(200);
    await expect(page).toHaveTitle(/เฉลย/);
  });
});
