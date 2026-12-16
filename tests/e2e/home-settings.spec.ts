import { test, expect } from "@playwright/test";
import * as dotenv from "dotenv";
import * as path from "path";

dotenv.config({ path: path.resolve(process.cwd(), ".env.e2e.local") });
dotenv.config({ path: path.resolve(process.cwd(), ".env.local") });

test.describe("Task 11: Home settings, social settings, public pages E2E", () => {
  const baseURL = process.env.WEBB_E2E_BASE_URL || "http://localhost:3003";
  const adminEmail = process.env.WEBB_E2E_ADMIN_EMAIL || "webb-closeout-owner@example.invalid";
  const adminPassword = process.env.WEBB_E2E_ADMIN_PASSWORD || "WebbCloseout2026!";

  test("Public home/social settings, browser render, and Admin HTTPS validation", async ({ playwright, page }) => {
    // 1. Anonymous GET /api/webb/home-settings
    const anonContext = await playwright.request.newContext({ baseURL });
    const homeRes = await anonContext.get("/api/webb/home-settings");
    expect(homeRes.status()).toBe(200);
    const homeBody = await homeRes.json();
    expect(homeBody.ok).toBe(true);
    expect(typeof homeBody.data).toBe("object");
    console.log("Public home settings loaded:", Object.keys(homeBody.data));

    // 2. Anonymous GET /api/webb/social-settings
    const socialRes = await anonContext.get("/api/webb/social-settings");
    expect(socialRes.status()).toBe(200);
    const socialBody = await socialRes.json();
    expect(socialBody.ok).toBe(true);
    expect(typeof socialBody.data).toBe("object");
    console.log("Public social settings loaded:", Object.keys(socialBody.data));

    // 3. Anonymous visits /webb
    const pageRes = await page.goto(`${baseURL}/webb`, { waitUntil: "domcontentloaded" });
    expect(pageRes?.status()).toBe(200);
    const pageTitle = await page.title();
    console.log(`Page /webb loaded with title: ${pageTitle}`);

    // 4. Authenticate Admin
    const adminContext = await playwright.request.newContext({ baseURL });
    const csrfRes = await adminContext.get("/api/auth/csrf");
    expect(csrfRes.status()).toBe(200);
    const { csrfToken } = await csrfRes.json();

    const loginRes = await adminContext.post("/api/auth/callback/credentials", {
      form: {
        csrfToken,
        email: adminEmail,
        password: adminPassword,
        callbackUrl: baseURL,
        json: "true",
      },
    });
    expect(loginRes.status()).toBe(200);

    // 5. Admin PATCH social-settings with insecure http:// URL (must be rejected with 400)
    const badSocialRes = await adminContext.patch("/api/webb/admin/settings", {
      headers: { origin: baseURL },
      data: {
        key: "social",
        value: {
          lineId: "@test",
          lineUrl: "http://line.me/ti/p/@test",
          facebookUrl: "",
          instagramUrl: "",
          tiktokUrl: "",
          youtubeUrl: "",
          supportEmail: "support@example.com",
        },
      },
    });
    expect(badSocialRes.status()).toBe(400);
    console.log("Insecure http:// social URL correctly rejected with 400");

    // 6. Admin PATCH social-settings with valid https:// URL (must succeed with 200)
    const goodSocialRes = await adminContext.patch("/api/webb/admin/settings", {
      headers: { origin: baseURL },
      data: {
        key: "social",
        value: {
          lineId: "@studyunith",
          lineUrl: "https://line.me/ti/p/@studyunith",
          facebookUrl: "https://facebook.com/studyunith",
          instagramUrl: "https://instagram.com/studyunith",
          tiktokUrl: "",
          youtubeUrl: "",
          supportEmail: "support@studyunith.com",
        },
      },
    });
    expect(goodSocialRes.status()).toBe(200);
    console.log("Secure https:// social URL accepted with 200");

    // 7. Admin PATCH homePage settings with valid images
    const goodHomeRes = await adminContext.patch("/api/webb/admin/settings", {
      headers: { origin: baseURL },
      data: {
        key: "homePage",
        value: {
          studentCover: "/images/webb/student-hero.png",
          confidenceCover: "/images/webb/product-cover-students.webp",
          freeTrialCover: "/images/webb/exam-flow-both-types.webp",
          tcasMockCover: "/images/webb/students-demo.png",
          benefits: [
            {
              id: "b-1",
              title: "ข้อสอบตรงตาม Blueprint",
              detail: "ครอบคลุมทุกเนื้อหาตามโครงสร้าง TCAS ล่าสุด",
              image: "/images/webb/exam-menu-tgat-content.webp",
            },
          ],
        },
      },
    });
    expect(goodHomeRes.status()).toBe(200);
    console.log("Home page settings saved with 200");

    // 8. Anonymous re-fetch home settings to verify persistence
    const reHomeRes = await anonContext.get("/api/webb/home-settings");
    expect(reHomeRes.status()).toBe(200);
    const reHomeBody = await reHomeRes.json();
    expect(reHomeBody.ok).toBe(true);
    expect(reHomeBody.data.studentCover).toBe("/images/webb/student-hero.png");
    expect(reHomeBody.data.benefits.length).toBe(1);
    console.log("Public home settings verified updated:", reHomeBody.data.studentCover);
  });
});
