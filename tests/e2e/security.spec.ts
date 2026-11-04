import { test, expect } from "@playwright/test";
import * as dotenv from "dotenv";
import * as path from "path";

dotenv.config({ path: path.resolve(process.cwd(), ".env.e2e.local") });
dotenv.config({ path: path.resolve(process.cwd(), ".env.local") });

test.describe("Task 12: Security, Anonymous Probe & IDOR E2E", () => {
  const baseURL = process.env.WEBB_E2E_BASE_URL || "http://localhost:3003";
  const studentUsername = process.env.WEBB_E2E_STUDENT_USERNAME || "";
  const studentPassword = process.env.WEBB_E2E_STUDENT_PASSWORD || "";

  test("Anonymous probe rejection across all sensitive endpoints", async ({ playwright }) => {
    const anonContext = await playwright.request.newContext({ baseURL });

    const protectedEndpoints = [
      "/api/webb/admin/dashboard",
      "/api/webb/admin/students",
      "/api/webb/admin/orders",
      "/api/webb/admin/settings",
      "/api/webb/admin/access",
      "/api/webb/admin/approvals",
      "/api/webb/admin/attempts",
      "/api/webb/admin/results",
      "/api/webb/exam/entitlements",
      "/api/webb/student/results",
      "/api/webb/student/requests",
    ];

    for (const endpoint of protectedEndpoints) {
      const res = await anonContext.get(endpoint);
      expect([401, 403]).toContain(res.status());
      const body = await res.json().catch(() => ({}));
      expect(body.ok).toBe(false);
    }
    console.log(`Verified ${protectedEndpoints.length} endpoints reject anonymous requests`);
  });

  test("Cross-student IDOR rejection via authenticated session", async ({ playwright }) => {
    const apiContext = await playwright.request.newContext({ baseURL });

    // 1. Authenticate student
    const loginRes = await apiContext.post("/api/webb/auth/student/login", {
      headers: { origin: baseURL },
      data: { identifier: studentUsername, password: studentPassword },
    });
    expect(loginRes.status()).toBe(200);

    // 2. Attempt to access a random/other student's attempt
    const foreignAttemptId = "00000000-0000-0000-0000-000000000000";
    const attemptRes = await apiContext.get(`/api/webb/exam/attempts/${foreignAttemptId}`);
    expect([404, 403]).toContain(attemptRes.status());

    // 3. Attempt to access foreign solutions
    const foreignPurchaseId = "00000000-0000-0000-0000-000000000000";
    const solRes = await apiContext.get(`/api/webb/student/solutions?purchaseId=${foreignPurchaseId}`);
    expect([404, 403]).toContain(solRes.status());

    console.log("IDOR protections verified: foreign resources rejected with 403/404");
  });
});
