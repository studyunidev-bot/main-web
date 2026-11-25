import { test, expect } from "@playwright/test";
import * as dotenv from "dotenv";
import * as path from "path";
import { randomUUID } from "node:crypto";
import { registerFreshStudent } from "./support/register-fresh-student";

dotenv.config({ path: path.resolve(process.cwd(), ".env.e2e.local") });
dotenv.config({ path: path.resolve(process.cwd(), ".env.local") });

test.describe("Task 9: Student Ranking, Solutions, Requests E2E", () => {
  const baseURL = process.env.WEBB_E2E_BASE_URL || "http://localhost:3003";
  const studentUsername = process.env.WEBB_E2E_STUDENT_USERNAME || "";
  const studentPassword = process.env.WEBB_E2E_STUDENT_PASSWORD || "";
  const adminEmail = process.env.WEBB_E2E_ADMIN_USERNAME || process.env.WEBB_E2E_ADMIN_EMAIL || "webb-closeout-owner@example.invalid";
  const adminPassword = process.env.WEBB_E2E_ADMIN_PASSWORD || "WebbCloseout2026!";

  test("Ranking checks the selected result and agrees with the student report and Admin", async ({ page, playwright, browser }) => {
    const login = await page.request.post("/api/webb/auth/student/login", {
      headers: { origin: baseURL }, data: { identifier: studentUsername, password: studentPassword },
    });
    expect(login.status()).toBe(200);
    const resultResponse = await page.request.get("/api/webb/student/results");
    expect(resultResponse.ok()).toBe(true);
    const { data } = await resultResponse.json();
    expect(data.length).toBeGreaterThan(0);
    const session = await page.request.get("/api/webb/auth/student/session");
    const studentId = (await session.json()).student.id;

    const admin = await playwright.request.newContext({ baseURL });
    try {
      const csrf = await admin.get("/api/auth/csrf");
      await admin.post("/api/auth/callback/credentials", {
        form: { csrfToken: (await csrf.json()).csrfToken, email: adminEmail, password: adminPassword, json: "true" },
      });
      expect((await admin.get("/api/webb/admin/session")).ok()).toBe(true);
      for (const result of data) {
        const query = new URLSearchParams({ examVersionId: result.examVersionId, resultId: result.id });
        const ranking = await page.request.get(`/api/webb/student/ranking?${query}`);
        expect(ranking.ok()).toBe(true);
        const { rankPosition, rankTotal, suppressed } = (await ranking.json()).data;
        expect(result).toMatchObject({ rankPosition, rankTotal });
        const invalid = await page.request.get(`/api/webb/student/ranking?${new URLSearchParams({ ...Object.fromEntries(query), resultId: "missing-result" })}`);
        expect(invalid.status()).toBe(404);
        if (suppressed) continue;
        const adminRanking = await admin.get(`/api/webb/admin/results/ranking?examVersionId=${result.examVersionId}`);
        expect(adminRanking.ok()).toBe(true);
        const rankedRows = (await adminRanking.json()).data;
        expect(rankedRows).toEqual(expect.arrayContaining([
          expect.objectContaining({ resultId: result.id, studentId, rankPosition, rankTotal }),
        ]));
        const adminReport = await admin.get(`/api/webb/admin/results?q=${encodeURIComponent(result.id)}`);
        expect(adminReport.ok()).toBe(true);
        expect((await adminReport.json()).data).toEqual(expect.arrayContaining([
          expect.objectContaining({ id: result.id, rankPosition, rankTotal }),
        ]));
        await page.goto(`/webb/ranking?result=${result.id}`);
        await expect(page.getByRole("dialog", { name: "อันดับผู้เข้าสอบ" }).getByText(/อันดับของคุณ/)).toBeVisible();
        const adminPage = await browser.newPage({ baseURL, storageState: await admin.storageState() });
        try {
          await adminPage.goto("/webb/admin/results");
          const searched = adminPage.waitForResponse((response) => {
            const url = new URL(response.url());
            return url.pathname === "/api/webb/admin/results" && url.searchParams.get("q") === result.id;
          });
          await adminPage.getByRole("textbox", { name: "ค้นหาผู้เข้าสอบหรือรหัสผลสอบ" }).fill(result.id);
          expect((await searched).ok()).toBe(true);
          await adminPage.getByRole("tab", { name: "Ranking" }).click();
          const ownRow = rankedRows.find((row: { resultId: string }) => row.resultId === result.id);
          const table = adminPage.getByRole("region", { name: "ตาราง Ranking ผู้เข้าสอบ" });
          const row = table.getByRole("row").filter({ hasText: ownRow.name });
          await expect(row.getByRole("cell", { name: `${rankPosition} / ${rankTotal}`, exact: true }).first()).toBeVisible();
        } finally {
          await adminPage.close();
        }
      }
    } finally {
      await admin.dispose();
    }
  });

  test("Ranking suppression, Student/Admin parity, Solutions entitlement, and Requests API verification", async ({ request, page, playwright }) => {
    await registerFreshStudent(request, baseURL);
    const session = await request.get(`${baseURL}/api/webb/auth/student/session`);
    expect(session.status()).toBe(200);
    const studentId = (await session.json()).student.id;

    const catalog = await request.get(`${baseURL}/api/webb/catalog`);
    expect(catalog.status()).toBe(200);
    const offer = (await catalog.json()).data.find((row: any) => row.readiness.purchasable && !row.offer.hasClosedParts && row.examVersion?.id);
    expect(offer).toBeTruthy();
    const headers = { origin: baseURL };
    const checkout = await request.post(`${baseURL}/api/webb/orders`, {
      headers: { ...headers, "idempotency-key": randomUUID() },
      data: { items: [{ offerId: offer.offer.id, examSetId: offer.examSet.id, quote: offer.offer.quote }] },
    });
    expect(checkout.status()).toBe(201);
    const orderId = (await checkout.json()).data.id;
    const payment = await request.post(`${baseURL}/api/webb/orders/${orderId}/pay`, { headers, data: { outcome: "success" } });
    expect(payment.status()).toBe(200);
    const entRes = await request.get(`${baseURL}/api/webb/exam/entitlements`);
    expect(entRes.status()).toBe(200);
    const entBody = await entRes.json();
    expect(entBody.ok).toBe(true);
    expect(Array.isArray(entBody.data)).toBe(true);
    const purchase = entBody.data.find((item: any) => item.orderId === orderId);
    expect(purchase).toBeTruthy();
    const purchaseId = purchase.id;
    const examVersionId = purchase.examVersionId;
    const start = await request.post(`${baseURL}/api/webb/exam/attempts`, { headers, data: { purchaseId } });
    expect(start.status()).toBe(201);
    const attemptId = (await start.json()).data.attempt.id;
    const submit = await request.post(`${baseURL}/api/webb/exam/attempts/${attemptId}/submit`, { headers, data: { answers: {} } });
    expect(submit.status()).toBe(200);
    const resultId = (await submit.json()).data.id;
    const rankPath = `${baseURL}/api/webb/student/ranking?${new URLSearchParams({ examVersionId, resultId })}`;

    // 3. Test Ranking endpoint: valid ranking projection (cohort >= 10 in DB fixture)
    const rankingRes = await request.get(rankPath);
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

    const adminContext = await playwright.request.newContext({ baseURL });
    const csrf = await adminContext.get("/api/auth/csrf");
    const { csrfToken } = await csrf.json();
    const adminLogin = await adminContext.post("/api/auth/callback/credentials", {
      form: { csrfToken, email: adminEmail, password: adminPassword, callbackUrl: baseURL, json: "true" },
    });
    expect(adminLogin.status()).toBe(200);
    const adminRankRes = await adminContext.get(`/api/webb/admin/results/ranking?examVersionId=${examVersionId}`);
    expect(adminRankRes.status()).toBe(200);
    const adminRank = await adminRankRes.json();
    expect(adminRank.ok).toBe(true);
    expect(adminRank.suppressed).toBe(rankingBody.data.suppressed);
    if (!rankingBody.data.suppressed) {
      const ownAdminRow = adminRank.data.find((row: { studentId: string }) => row.studentId === studentId);
      expect(ownAdminRow).toBeTruthy();
      expect(ownAdminRow.rankPosition).toBe(rankingBody.data.rankPosition);
      expect(ownAdminRow.rankTotal).toBe(rankingBody.data.rankTotal);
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
    if (solBody.data.length === 0) {
      await expect(page.getByRole("button", { name: /ดูวิดีโอเฉลย/ })).toHaveCount(0);
      await expect(page.getByText("คลิกเพื่อดูวิดีโอเฉลยตัวอย่าง")).toHaveCount(0);
    }

    // Revoke this isolated Student's eligible purchase and prove both ranking projections exclude them.
    const revokeRequest = await request.post(`${baseURL}/api/webb/student/requests`, {
      headers: { origin: baseURL, "idempotency-key": `ranking-revoke-${purchaseId}` },
      data: { type: "REVOKE", purchaseId, reason: "Codex E2E ranking revocation parity" },
    });
    expect(revokeRequest.status()).toBe(201);
    const revokeRequestRef = (await revokeRequest.json()).data.requestRef;
    const studentRequestReadback = await request.get(`${baseURL}/api/webb/student/requests`);
    expect(studentRequestReadback.status()).toBe(200);
    const studentRequests = (await studentRequestReadback.json()).data;
    expect(studentRequests.some((row: { requestRef: string; status: string }) => row.requestRef === revokeRequestRef && row.status === "PENDING")).toBe(true);

    const adminPendingRequest = await adminContext.get(`/api/webb/admin/requests?type=REVOKE&status=PENDING&q=${encodeURIComponent(revokeRequestRef)}&page=1&limit=1`);
    expect(adminPendingRequest.status()).toBe(200);
    const adminPendingBody = await adminPendingRequest.json();
    expect(adminPendingBody.pagination).toMatchObject({ page: 1, limit: 1 });
    expect(adminPendingBody.data).toHaveLength(1);
    expect(adminPendingBody.data[0].requestRef).toBe(revokeRequestRef);

    const revokeResponse = await adminContext.patch("/api/webb/admin/entitlements/revoke", {
      headers: { origin: baseURL },
      data: { requestRef: revokeRequestRef, note: "Codex E2E ranking revocation parity" },
    });
    expect(revokeResponse.status()).toBe(200);
    expect((await revokeResponse.json()).historyPreserved).toBe(true);

    const adminApprovedRequest = await adminContext.get(`/api/webb/admin/requests?type=REVOKE&status=APPROVED&q=${encodeURIComponent(revokeRequestRef)}&page=1&limit=1`);
    expect(adminApprovedRequest.status()).toBe(200);
    const adminApprovedBody = await adminApprovedRequest.json();
    expect(adminApprovedBody.data).toHaveLength(1);
    expect(adminApprovedBody.data[0].status).toBe("APPROVED");
    const studentRequestAfterDecision = await request.get(`${baseURL}/api/webb/student/requests`);
    expect((await studentRequestAfterDecision.json()).data.some((row: { requestRef: string; status: string }) => row.requestRef === revokeRequestRef && row.status === "APPROVED")).toBe(true);

    const revokedStudentRank = await request.get(rankPath);
    expect(revokedStudentRank.status()).toBe(404);
    const revokedAdminRank = await adminContext.get(`/api/webb/admin/results/ranking?examVersionId=${examVersionId}`);
    expect(revokedAdminRank.status()).toBe(200);
    const revokedAdminBody = await revokedAdminRank.json();
    expect(revokedAdminBody.data.some((row: { studentId: string }) => row.studentId === studentId)).toBe(false);
    await adminContext.dispose();
  });
});
