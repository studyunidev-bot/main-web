import { expect, test } from "@playwright/test";
import type { WebBHomeSettings } from "../../src/components/webb/webb-home-settings-contract";

test.use({ screenshot: "off", trace: "off" });

for (const width of [1440, 402]) {
  test(`public entry points work on a ${width}px screen`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    const errors: string[] = [];
    page.on("pageerror", (error) => errors.push(error.message));
    await page.goto("/");
    const gatpat = page.locator('a[href="/gatpat/student/search"]');
    await expect(gatpat).toBeVisible();
    await gatpat.click();
    // The operator can close the portal through Admin settings.
    await expect(page.getByLabel("ตรวจสอบข้อมูลการสมัคร").or(
      page.getByRole("heading", { name: /ปิดชั่วคราว/ }),
    )).toBeVisible();
    await page.goto("/");
    await page.locator('a[href="/webb"]').click();
    await expect(page.getByRole("heading", { name: "ทดลองระบบสอบฟรี" })).toBeVisible();
    await expect(page.getByRole("link", { name: "ทดลองระบบสอบ", exact: true }).first()).toHaveAttribute("href", /\/webb\/rules\?/);
    expect(errors).toEqual([]);
  });
}

for (const path of ["/api/webb/catalog", "/api/webb/home-catalog?includeTutors=names", "/api/webb/exam/trial/catalog"]) {
  test(`live catalog contract ${path}`, async ({ request }) => {
    const response = await request.get(path);
    expect(response.status()).toBe(200);
    expect(await response.json()).toMatchObject({ ok: true, data: expect.any(Array) });
  });
}

test("the browser can decode every configured public home image", async ({ page, request, baseURL }) => {
  await page.goto("/webb");
  const response = await request.get("/api/webb/home-settings?imageUrls=1");
  expect(response.status()).toBe(200);
  const body = await response.json();
  expect(body.ok).toBe(true);
  const settings: WebBHomeSettings = body.data;
  const paths = [
    settings.studentCover, settings.confidenceCover, settings.tcasMockCover, settings.freeTrialCover,
    ...settings.benefits.map((benefit) => benefit.image),
  ];
  for (const path of new Set(paths.filter(Boolean))) {
    const url = new URL(path, baseURL);
    const loaded = await page.evaluate(async (src) => {
      const image = new Image();
      image.src = src;
      await image.decode();
      return image.naturalWidth > 0;
    }, url.href).catch(() => false);
    expect.soft(loaded, `Configured image at ${url.pathname.slice(0, 128)}`).toBe(true);
  }
});

test("both Admin entry points require login and preserve the return path", async ({ request, baseURL }) => {
  for (const path of [
    "/gatpat/admin/dashboard",
    "/gatpat/admin/students?q=QA%20%26%20smoke",
    "/webb/admin/dashboard",
    "/webb/admin/real-exams?tab=content",
    "/webb/admin/finance",
    "/webb/admin/audit",
  ]) {
    const response = await request.get(path, { maxRedirects: 0 });
    expect(response.status(), path).toBe(307);
    const target = new URL(response.headers().location, baseURL);
    expect(target.pathname).toBe("/auth/sign-in");
    const callback = target.searchParams.get("callbackUrl");
    expect(callback, path).toMatch(/^\/(?!\/)/);
    const actual = new URL(callback!, baseURL);
    const expected = new URL(path, baseURL);
    expect(actual.pathname).toBe(expected.pathname);
    expect([...actual.searchParams]).toEqual([...expected.searchParams]);
  }
  for (const path of ["/api/gatpat/admin/students", "/api/webb/admin/session", "/api/webb/auth/student/session"]) {
    expect((await request.get(path)).status(), path).toBe(401);
  }
});

test("supported languages and the public navigation map are discoverable, and missing pages return 404", async ({ request }) => {
  for (const path of ["/th", "/en", "/ja", "/zh", "/webb/sitemap"]) {
    const response = await request.get(path);
    expect(response.status(), path).toBe(200);
    expect(response.headers()["x-robots-tag"] ?? "", path).not.toMatch(/noindex/i);
    expect(await response.text(), path).not.toMatch(/<meta[^>]+(?:name="robots"[^>]+content="[^"]*noindex|content="[^"]*noindex[^"]*"[^>]+name="robots")/i);
  }
  for (const path of ["/llms.txt", "/sitemap.xml", "/unknown-language-qa"]) {
    expect((await request.get(path)).status(), path).toBe(404);
  }
  const robots = await request.get("/robots.txt");
  expect(robots.status()).toBe(200);
  const rules = await robots.text();
  expect(rules).toMatch(/^Allow: \/$/m);
  expect(rules).toMatch(/^Disallow: \/api\/$/m);
  expect(rules).not.toMatch(/^Disallow: \/$|^Sitemap:/im);
});
