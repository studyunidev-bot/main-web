import { test, expect } from "@playwright/test";
import * as dotenv from "dotenv";
import * as path from "path";

dotenv.config({ path: path.resolve(process.cwd(), ".env.e2e.local") });
dotenv.config({ path: path.resolve(process.cwd(), ".env.local") });

test.describe("Task 10: Admin Results, Approvals, Entitlements, Attempts E2E", () => {
  const baseURL = process.env.WEBB_E2E_BASE_URL || "http://localhost:3003";
  const adminEmail = process.env.WEBB_E2E_ADMIN_EMAIL || "webb-closeout-owner@example.invalid";
  const adminPassword = process.env.WEBB_E2E_ADMIN_PASSWORD || "WebbCloseout2026!";
  const examVersionId = "dac0e3c4-1c7f-4049-a35a-c93b482ca86e";

  test("Admin Results, Publication, Approvals, Entitlements, and Attempts APIs", async ({ playwright }) => {
    const apiContext = await playwright.request.newContext({ baseURL });

    // 1. Fetch CSRF token and log in Admin
    const csrfRes = await apiContext.get("/api/auth/csrf");
    expect(csrfRes.status()).toBe(200);
    const { csrfToken } = await csrfRes.json();

    const loginRes = await apiContext.post("/api/auth/callback/credentials", {
      form: {
        csrfToken,
        email: adminEmail,
        password: adminPassword,
        callbackUrl: baseURL,
        json: "true",
      },
    });
    expect(loginRes.status()).toBe(200);

    // 2. Admin Results GET
    const resultsRes = await apiContext.get("/api/webb/admin/results");
    expect(resultsRes.status()).toBe(200);
    const resultsBody = await resultsRes.json();
    expect(resultsBody.ok).toBe(true);
    expect(Array.isArray(resultsBody.data)).toBe(true);
    expect(resultsBody.pagination.total).toBeGreaterThan(0);
    console.log(`Admin results found: ${resultsBody.data.length} items (total: ${resultsBody.pagination.total})`);

    // 3. Admin Results PATCH publication
    const publishRes = await apiContext.patch("/api/webb/admin/results", {
      headers: { origin: baseURL },
      data: {
        examVersionId,
        isPublished: true,
      },
    });
    expect(publishRes.status()).toBe(200);
    const publishBody = await publishRes.json();
    expect(publishBody.ok).toBe(true);
    console.log("Admin publication toggled successfully:", publishBody.data);

    // 4. Admin Approvals GET with pagination
    const approvalsRes = await apiContext.get("/api/webb/admin/approvals?page=1&limit=10");
    expect(approvalsRes.status()).toBe(200);
    const approvalsBody = await approvalsRes.json();
    expect(approvalsBody.ok).toBe(true);
    expect(Array.isArray(approvalsBody.data)).toBe(true);
    expect(approvalsBody.pagination.page).toBe(1);
    expect(approvalsBody.pagination.limit).toBe(10);
    console.log(`Admin approvals: count=${approvalsBody.data.length}, total=${approvalsBody.pagination.total}`);

    // 5. Admin Entitlements GET
    const entitlementsRes = await apiContext.get("/api/webb/admin/entitlements");
    expect(entitlementsRes.status()).toBe(200);
    const entitlementsBody = await entitlementsRes.json();
    expect(entitlementsBody.ok).toBe(true);
    expect(Array.isArray(entitlementsBody.data)).toBe(true);
    expect(entitlementsBody.data.length).toBeGreaterThan(0);
    console.log(`Admin entitlements: count=${entitlementsBody.data.length}`);

    // 6. Admin Attempts GET
    const attemptsRes = await apiContext.get("/api/webb/admin/attempts?page=1&limit=10");
    expect(attemptsRes.status()).toBe(200);
    const attemptsBody = await attemptsRes.json();
    expect(attemptsBody.ok).toBe(true);
    expect(Array.isArray(attemptsBody.data)).toBe(true);
    expect(attemptsBody.data.length).toBeGreaterThan(0);
    console.log(`Admin attempts: count=${attemptsBody.data.length}, total=${attemptsBody.pagination.totalItems}`);
  });
});
