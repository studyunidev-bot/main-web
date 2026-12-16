import { expect, test, type APIRequestContext } from "@playwright/test";
import { createHash, randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { Client } from "pg";
import sharp from "sharp";
import { expectedWebbE2eDatabaseName } from "./support/database-target";

const corruptPdf = Buffer.from("%PDF-1.7\nNo page tree or cross-reference table.\n%%EOF\n");
const validPdf = readFileSync("public/exams/tgat/tgat1-set-04.pdf");
const pdf = (buffer: Buffer) => ({ name: "uat-exam.pdf", mimeType: "application/pdf", buffer });

async function loginAdmin(request: APIRequestContext, origin: string) {
  const database = new URL(process.env.DATABASE_URL!);
  expect(new URL(origin).hostname).toMatch(/^(127\.0\.0\.1|localhost)$/);
  expect(database.hostname).toMatch(/^(127\.0\.0\.1|localhost)$/);
  const expected = expectedWebbE2eDatabaseName();
  expect(expected).toMatch(/^webb_(e2e|uat_test)_/);
  expect(database.pathname).toBe(`/${expected}`);
  const { csrfToken } = await (await request.get("/api/auth/csrf")).json();
  await request.post("/api/auth/callback/credentials", { form: {
    csrfToken, callbackUrl: origin, json: "true",
    email: process.env.WEBB_E2E_ADMIN_USERNAME || process.env.WEBB_E2E_ADMIN_EMAIL || "",
    password: process.env.WEBB_E2E_ADMIN_PASSWORD || "",
  } });
  expect((await request.get("/api/webb/admin/session")).status()).toBe(200);
}

test("Trial content save rejects a corrupt replacement and keeps the prior published PDF", async ({ request, baseURL, browser }) => {
  const origin = new URL(baseURL!).origin;
  await loginAdmin(request, origin);
  const headers = { origin };
  const publicPath = "/api/webb/exam/trial/catalog";
  const { data: trials } = await (await request.get(publicPath)).json();
  const source = trials.find((row: { examPdfUrl: string }) => row.examPdfUrl);
  expect(source).toBeTruthy();
  const { data: catalog } = await (await request.get("/api/webb/admin/catalog")).json();
  const product = catalog.products.find((row: { offerId: string }) => row.offerId === source.offerId);
  const response = await request.post("/api/webb/admin/trial-exams", { headers, data: {
    name: `UAT media ${randomUUID()}`, productId: product.id, sourceSetId: source.setId,
  } });
  expect(response.status()).toBe(201);
  const { data: trial } = await response.json();
  const statusPath = `/api/webb/admin/trial-exams/${trial.offerId}/status`;
  const contentPath = `/api/webb/admin/exam-sets/${trial.examSetId}/content-save`;
  const db = new Client({ connectionString: process.env.DATABASE_URL });
  const guest = await browser.newPage({ baseURL });
  await db.connect();
  try {
    const save = (activeVersionId: string, bytes: Buffer, scoreMaximum: number) => request.post(contentPath, { headers, multipart: {
      partId: trial.parts[0].id, expectedActiveVersionId: activeVersionId, pdf: pdf(bytes),
      settings: JSON.stringify({ questionCount: 5, questionStart: 6, durationMinutes: 15, choiceCount: 5, scoreMaximum,
        responseMode: "single", answers: ["1", "2", "2", "2", "2"].map((value) => ({ value, type: "single", score: 1 })) }),
    } });
    const initial = (await (await request.get(contentPath)).json()).data.activeVersionId;
    const draftRejected = await request.post("/api/webb/admin/exam-artifacts", { headers, multipart: {
      examVersionId: initial, partId: trial.parts[0].id, file: pdf(corruptPdf),
    } });
    expect(draftRejected.status()).toBe(422);
    const saved = await save(initial, validPdf, 10);
    expect(saved.status()).toBe(200);
    const published = (await saved.json()).data;
    expect(published.state).toBe("published");
    expect((await request.patch(statusPath, { headers, data: { status: "ACTIVE" } })).status()).toBe(200);
    const getVersions = async () => (await db.query(`SELECT id, "manifestHash", revision FROM webb_exam_versions
      WHERE "examSetId" = $1 ORDER BY revision`, [trial.examSetId])).rows;
    const before = await getVersions();
    const rejected = await save(published.versionId, corruptPdf, 20);
    expect(rejected.status()).toBe(422);
    expect((await rejected.json()).error).toMatch(/PDF/);
    expect(await getVersions()).toEqual(before);
    const { data: after } = await (await guest.request.get(publicPath)).json();
    const matching = after.filter((row: { productId: string; set: string }) => row.productId === source.productId && row.set === trial.name);
    expect(matching).toEqual([expect.objectContaining({ offerId: trial.offerId, scoreMaximum: 10, questionCount: 5, questionStart: 6 })]);
    const [item] = matching;
    await guest.goto(`/webb/rules?${new URLSearchParams({ product: item.productId, set: item.set, type: "trial", back: "home" })}`);
    await guest.getByRole("button", { name: "เริ่มทำข้อสอบ", exact: true }).click();
    const start = guest.waitForResponse((entry) => new URL(entry.url()).pathname === "/api/webb/exam/trial/attempts" && entry.ok());
    const artifact = guest.waitForResponse((entry) => {
      const url = new URL(entry.url());
      return url.pathname === "/api/webb/exam/trial/artifacts" && url.searchParams.get("examVersionId") === published.versionId && entry.ok();
    });
    await guest.getByRole("button", { name: /รับทราบเริ่มทำข้อสอบ|รับทราบ ทำข้อสอบต่อ/ }).click();
    const { data: runtime } = await (await start).json();
    expect(runtime.exam.versionId).toBe(published.versionId);
    expect(runtime.exam.questions.map((question: { ordinal: number }) => question.ordinal)).toEqual([6, 7, 8, 9, 10]);
    const delivered = await artifact;
    await expect(guest.locator(".wb-pdf-viewer canvas").first()).toBeVisible({ timeout: 20_000 });
    await expect(guest.getByRole("button", { name: "ข้อ 6 ตัวเลือก 5", exact: true })).toBeVisible();
    expect(createHash("sha256").update(await delivered.body()).digest("hex")).toBe(createHash("sha256").update(validPdf).digest("hex"));
  } finally {
    await request.patch(statusPath, { headers, data: { status: "INACTIVE" } });
    await db.end();
    await guest.context().close();
  }
});

test("Solution PDF upload rejects corrupt input and can still save a valid PDF", async ({ request, baseURL }) => {
  const origin = new URL(baseURL!).origin;
  await loginAdmin(request, origin);
  const headers = { origin };
  const { data: catalog } = await (await request.get("/api/webb/catalog")).json();
  const exam = catalog.find((row: { readiness?: { purchasable: boolean }; examVersion?: { id: string } }) => row.readiness?.purchasable && row.examVersion);
  expect(exam).toBeTruthy();
  const path = "/api/webb/admin/solutions";
  const create = await request.post(path, { headers, data: {
    examVersionId: exam.examVersion.id, scopeKey: `solution:${randomUUID()}`, deferPublication: true, content: { name: "UAT PDF", kind: "PDF" },
  } });
  expect(create.status()).toBe(201);
  const { data: solution } = await create.json();
  const upload = (buffer: Buffer) => request.post(`${path}/${solution.id}/pdf`, { headers, multipart: { file: pdf(buffer) } });
  try {
    const saved = await upload(validPdf);
    expect(saved.status()).toBe(200);
    const { data: artifact } = await saved.json();
    expect(artifact).toMatchObject({ sha256: createHash("sha256").update(validPdf).digest("hex"), byteLength: validPdf.length });
    const content = { name: "UAT PDF", kind: "PDF", pdfObjectId: artifact.id, pdfSha256: artifact.sha256, pdfName: artifact.fileName };
    expect((await request.put(`${path}/${solution.id}`, { headers, data: { content } })).status()).toBe(200);
    for (const bytes of [corruptPdf, Buffer.from("this is not a PDF")]) {
      const invalid = await upload(bytes);
      expect(invalid.status()).toBe(422);
      expect((await invalid.json()).error).toMatch(/PDF/);
    }
    const badHash = createHash("sha256").update(corruptPdf).digest("hex");
    const replacement = await request.put(`${path}/${solution.id}`, { headers, data: {
      content: { ...content, pdfObjectId: badHash, pdfSha256: badHash },
    } });
    expect(replacement.status()).toBe(400);
    const { data: solutions } = await (await request.get(`${path}?examVersionId=${exam.examVersion.id}`)).json();
    expect(solutions.find((row: { id: string }) => row.id === solution.id)).toMatchObject({ content, status: "RELEASED" });
  } finally {
    await request.patch(`${path}/${solution.id}`, { headers, data: { action: "retire" } });
    await request.delete(`${path}/${solution.id}`, { headers });
  }
});

test("Home settings reject corrupt WebP bytes without changing the published image", async ({ request, baseURL }) => {
  const origin = new URL(baseURL!).origin;
  await loginAdmin(request, origin);
  const headers = { origin };
  const path = "/api/webb/admin/settings";
  const publicPath = "/api/webb/home-settings?imageUrls=1";
  const settings = (await (await request.get(path)).json()).data.homePage;
  expect(settings).toBeTruthy();
  const before = (await (await request.get(publicPath)).json()).data;
  const corruptImage = `data:image/webp;base64,${Buffer.from("this is not an image").toString("base64")}`;
  const save = (value: object) => request.patch(path, { headers, data: { key: "homePage", value } });
  let changed = false;
  try {
    for (const invalid of [
      { ...settings, confidenceCover: "/images/webb/uat-file-does-not-exist.webp" },
      { ...settings, confidenceCover: corruptImage },
      { ...settings, benefits: [{ id: "uat", title: "UAT", detail: "UAT", image: corruptImage }] },
    ]) {
      const rejected = await save(invalid);
      changed ||= rejected.ok();
      expect(rejected.status()).toBe(400);
      expect((await rejected.json()).error).toMatch(/รูปภาพ/);
      expect((await (await request.get(publicPath)).json()).data).toEqual(before);
    }
    const image = `data:image/webp;base64,${readFileSync("public/images/webb/product-cover-students.webp").toString("base64")}`;
    const saved = await save({ ...settings, confidenceCover: image });
    changed ||= saved.ok();
    expect(saved.status()).toBe(200);
    const updated = (await (await request.get(publicPath)).json()).data.confidenceCover;
    const delivered = await request.get(updated);
    expect(delivered.status()).toBe(200);
    expect(await delivered.body()).toEqual(Buffer.from(image.split(",")[1], "base64"));
  } finally {
    if (changed) await save(settings);
  }
});

test("Home cover uploads retain the recommended resolution and serve the saved image directly", async ({ page, baseURL }) => {
  test.setTimeout(90_000);
  const origin = new URL(baseURL!).origin;
  await loginAdmin(page.request, origin);
  const path = "/api/webb/admin/settings";
  const initial = (await (await page.request.get(path)).json()).data.homePage;
  expect(initial).toBeTruthy();
  const trialPath = "public/images/webb/exam-flow-both-types.webp";
  const bannerPath = "public/images/webb/student-hero.png";
  let saved = false;
  try {
    await page.goto("/webb/admin/settings");
    for (const [label, file] of [["ทดลองระบบสอบฟรี", trialPath], ["ภาพ เรียนต่อมหาลัย TCAS 70 MOCK Exam", bannerPath]]) {
      const input = page.getByLabel(`เลือกรูป ${label}`, { exact: true });
      const preview = page.getByRole("img", { name: `ตัวอย่าง ${label}`, exact: true });
      await expect(input).toBeEnabled();
      const oldSource = await preview.getAttribute("src");
      await input.setInputFiles(file);
      await expect.poll(() => preview.getAttribute("src")).not.toBe(oldSource);
    }
    const save = page.waitForResponse((entry) => new URL(entry.url()).pathname === path && entry.request().method() === "PATCH");
    await page.getByRole("button", { name: "บันทึกหน้าแรก", exact: true }).click();
    const result = await save;
    saved = result.ok();
    expect(result.status()).toBe(200);

    const { data } = await (await page.request.get("/api/webb/home-settings?imageUrls=1")).json();
    for (const [key, file] of [["freeTrialCover", trialPath], ["tcasMockCover", bannerPath]]) {
      const { width, height } = await sharp(file).metadata();
      const response = await page.request.get(data[key]);
      expect(response.status()).toBe(200);
      const bytes = await response.body();
      expect(await sharp(bytes).metadata()).toMatchObject({ width, height, format: "webp" });
      if (key === "freeTrialCover") expect(bytes).toEqual(readFileSync(file));
    }
    for (const width of [1440, 402]) {
      await page.setViewportSize({ width, height: 900 });
      await page.goto("/webb");
      for (const [alt, key] of [["ภาพตัวอย่างบรรยากาศทำข้อสอบ", "freeTrialCover"], ["เรียนต่อมหาลัย TCAS 70 MOCK Exam", "tcasMockCover"]]) {
        const img = page.getByRole("img", { name: alt, exact: true });
        await img.scrollIntoViewIfNeeded();
        await expect.poll(() => img.evaluate((node: HTMLImageElement) => node.naturalWidth)).toBeGreaterThan(0);
        expect(await img.evaluate((node: HTMLImageElement) => new URL(node.currentSrc).pathname)).toBe(data[key]);
      }
    }
  } finally {
    if (saved) expect((await page.request.patch(path, { headers: { origin }, data: { key: "homePage", value: initial } })).status()).toBe(200);
  }
});
