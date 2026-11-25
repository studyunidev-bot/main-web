import { expect, test } from "@playwright/test";
import { config } from "dotenv";

config({ path: ".env.e2e.local" });
config({ path: ".env.local" });

test("part save feedback is separate from the set's publication blockers", async ({ page, baseURL }) => {
  const email = process.env.WEBB_E2E_ADMIN_USERNAME;
  const password = process.env.WEBB_E2E_ADMIN_PASSWORD;
  test.skip(!email || !password, "Requires WebB E2E admin credentials");

  const csrf = await page.request.get("/api/auth/csrf");
  expect(csrf.ok()).toBe(true);
  await page.request.post("/api/auth/callback/credentials", {
    form: { csrfToken: (await csrf.json()).csrfToken, email: email!, password: password!, json: "true" },
  });
  expect((await page.request.get("/api/webb/admin/session")).ok()).toBe(true);

  const blocker = "TGAT3 สมรรถนะการทำงาน: ยังขาดเฉลย 51 ข้อ";
  const catalog = await (await page.request.get("/api/webb/admin/catalog")).json();
  const set = catalog.data.examSets.find((row: { id: string }) => row.id === "tgat-a");
  const partId = set.parts.find((part: { title: string }) => part.title.startsWith("TGAT3")).id;
  let partReason = "";
  let saved = false;
  let saveRequests = 0;
  await page.route("**/api/webb/admin/exam-sets/tgat-a/content-save**", async (route) => {
    const params = new URL(route.request().url()).searchParams;
    if (route.request().method() === "POST") {
      saveRequests += 1;
      saved = true;
      return route.fulfill({ json: { ok: true, data: { state: "draft", reason: blocker, partReason, pdfDiscarded: false } } });
    }
    if (params.get("status") !== "1") {
      return route.fulfill({ json: { ok: true, data: { activeVersionId: "fixture-version" } } });
    }
    const isPart = params.has("partId");
    return route.fulfill({ json: { ok: true, data: {
      hasDraft: !isPart || saved,
      published: isPart && !saved,
      reason: isPart ? partReason : blocker,
      issues: isPart ? [] : [blocker],
      partIssues: isPart ? [] : [{ partId, message: "ยังขาดเฉลย 51 ข้อ" }],
      draftPdfUrl: "",
    } } });
  });

  const editorRoute = `${baseURL}/webb/admin/exam-catalog/tgat/tgat-a?tab=content`;
  const openEditor = async () => {
    await page.goto(editorRoute);
    const tgat3 = page.getByRole("row").filter({ hasText: "TGAT3 สมรรถนะการทำงาน" });
    await expect(tgat3.getByText("ต้องแก้", { exact: true })).toBeVisible();
    await expect(tgat3.getByText("ยังขาดเฉลย 51 ข้อ", { exact: true })).toBeVisible();
    await page.getByRole("row").filter({ hasText: "TGAT1 การสื่อสารภาษาอังกฤษ" })
      .getByRole("button", { name: "จัดการ", exact: true }).click({ timeout: 45_000 });
    return page.getByRole("dialog", { name: "คลังข้อสอบและเฉลยคำตอบ", exact: true });
  };

  let releasePartSettings!: () => void;
  const pendingPartSettings = new Promise<void>((resolve) => { releasePartSettings = resolve; });
  const settingsRoute = /\/api\/webb\/admin\/exam-part-settings\?.*partId=tgat1-part(?:&|$)/;
  await page.route(settingsRoute, async (route) => {
    await pendingPartSettings;
    await route.continue();
  });

  let editor = await openEditor();
  const settings = editor.locator("article").filter({ has: page.getByRole("heading", { name: /^ตั้งค่าโครงสร้าง/ }) });
  const saveButton = settings.getByRole("button", { name: "บันทึกทั้งหมด", exact: true });
  try {
    await expect(saveButton).toBeDisabled();
    await expect(editor.getByRole("status").filter({ hasText: "รอข้อมูลพาร์ทให้พร้อมก่อนบันทึก" })).toBeVisible();
    expect(saveRequests).toBe(0);
  } finally {
    releasePartSettings();
  }
  await expect(saveButton).toBeEnabled();
  await expect(editor.getByRole("button", { name: "บันทึกทั้งหมด", exact: true })).toHaveCount(1);
  await expect(editor.getByRole("region", { name: "ตารางเฉลยรายข้อ" }).getByRole("button", { name: "บันทึกทั้งหมด", exact: true })).toHaveCount(0);
  await expect(editor.getByRole("button", { name: "บันทึกเฉลย", exact: true })).toHaveCount(0);
  await expect(editor.getByRole("status").filter({ hasText: "เผยแพร่แล้ว" })).toBeVisible();
  await expect(editor.getByRole("region", { name: "ตารางเฉลยรายข้อ" }).getByRole("row").nth(1)).toBeVisible({ timeout: 20_000 });
  await editor.getByRole("spinbutton", { name: "คะแนนเต็ม", exact: true }).fill("91");
  await editor.getByLabel("เลือกไฟล์ PDF ข้อสอบ", { exact: true }).setInputFiles("public/exams/tgat/tgat1-set-04.pdf");
  await expect(editor.getByRole("button", { name: "บันทึก PDF", exact: true })).toHaveCount(0);
  const saveResponse = page.waitForResponse((response) =>
    response.request().method() === "POST" && response.url().endsWith("/tgat-a/content-save"));
  await saveButton.click();
  const response = await saveResponse;
  expect(response.ok()).toBe(true);
  expect(saveRequests).toBe(1);
  const sent = response.request();
  const payload = await new Request(sent.url(), {
    method: "POST",
    headers: { "Content-Type": sent.headers()["content-type"] },
    body: new Uint8Array(sent.postDataBuffer()!),
  }).formData();
  expect(payload.get("partId")).toBe(set.parts.find((part: { title: string }) => part.title.startsWith("TGAT1")).id);
  expect(JSON.parse(String(payload.get("settings")))).toMatchObject({
    scoreMaximum: 91,
    answers: expect.arrayContaining([expect.objectContaining({ value: expect.any(String) })]),
  });
  expect(payload.get("pdf")).toMatchObject({ name: "tgat1-set-04.pdf", type: "application/pdf" });
  await expect(editor.getByRole("status").filter({ hasText: "บันทึกฉบับร่าง TGAT1 การสื่อสารภาษาอังกฤษแล้ว" })).toBeVisible();
  await expect(editor.getByText(blocker)).toHaveCount(0);

  partReason = "TGAT1 การสื่อสารภาษาอังกฤษ: ยังขาดเฉลย 1 ข้อ";
  editor = await openEditor();
  await expect(editor.getByRole("status").filter({ hasText: partReason })).toBeVisible();
  await expect(editor.getByText(blocker)).toHaveCount(0);

  await page.goto(`${baseURL}/webb/admin/exam-catalog/tgat/tgat-a?tab=overview`);
  const overview = page.getByRole("region", { name: "สถานะเผยแพร่ทั้งชุด" });
  await expect(overview.getByText("ยังไม่เผยแพร่เวอร์ชันใหม่")).toBeVisible();
  await expect(overview.getByText(blocker, { exact: true })).toBeVisible();
  await expect(overview.getByRole("button", { name: "ไปที่ข้อสอบและเฉลย" })).toBeVisible();
});
