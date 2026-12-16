import { test, expect, type Locator } from "@playwright/test";
import * as dotenv from "dotenv";
import * as path from "node:path";
import { registerFreshStudent } from "./support/register-fresh-student";

dotenv.config({ path: path.resolve(process.cwd(), ".env.e2e.local") });
dotenv.config({ path: path.resolve(process.cwd(), ".env.local") });

test("the exam room opens the requested completed result without reloading the student dashboard", async ({ page, baseURL }) => {
  await registerFreshStudent(page.request, baseURL!);
  await page.route("**/api/webb/exam/entitlements", (route) => route.fulfill({ json: { ok: true, data: [{
    id: "purchase-older", productId: "tgat-full", subjectTitle: "ชุดที่เลือกจากห้องสอบ", setName: "A",
    examStatus: "submitted", resultId: "result-from-exam-room",
  }] } }));
  await page.route("**/api/webb/student/results**", (route) => {
    const result = new URL(route.request().url()).searchParams.get("result");
    return route.fulfill({ json: { ok: true, data: [{
      id: result ?? "latest-result", totalScore: 64, maxScore: 100, parts: [],
      createdAt: "2026-11-09T00:00:00.000Z",
      purchase: { productId: "tgat-full", subjectTitle: result ? "ชุดที่เลือกจากห้องสอบ" : "ผลสอบล่าสุด", setName: "A" },
    }] } });
  });
  await page.goto("/webb/student?view=results");
  await expect(page.locator(".wb-result-summary")).toContainText("ผลสอบล่าสุด");
  await page.getByRole("button", { name: "ห้องสอบ", exact: true }).click();
  const resultLink = page.getByRole("link", { name: "ดูผลสอบ", exact: true });
  await expect(resultLink).toHaveAttribute("href", /result=result-from-exam-room$/);
  await resultLink.click();
  await expect(page).toHaveURL(/view=results&result=result-from-exam-room$/);
  await expect(page.locator(".wb-result-summary")).toContainText("ชุดที่เลือกจากห้องสอบ");
  await page.goBack();
  await expect(resultLink).toBeVisible();
});

test("Student Results reports API failure instead of showing the empty-results state", async ({ page }) => {
  const baseURL = process.env.WEBB_E2E_BASE_URL || "http://localhost:3003";
  await registerFreshStudent(page.request, baseURL);
  await page.route("**/api/webb/student/results**", (route) => route.fulfill({
    status: 503,
    contentType: "application/json",
    body: JSON.stringify({ ok: false, error: "Unavailable" }),
  }));

  await page.goto(`${baseURL}/webb/results`);
  await expect(page.getByRole("heading", { name: "โหลดผลสอบไม่สำเร็จ" })).toBeVisible();
  await expect(page.locator(".wb-dashboard-card p[role=alert]").first()).toHaveText("โหลดผลสอบไม่สำเร็จ กรุณาลองใหม่");
  await expect(page.getByRole("heading", { name: "ยังไม่มีผลสอบ" })).toHaveCount(0);
});

test("Student Results shows Loading before the API confirms Empty", async ({ page }) => {
  const baseURL = process.env.WEBB_E2E_BASE_URL || "http://localhost:3003";
  await registerFreshStudent(page.request, baseURL);
  await page.context().addCookies((await page.request.storageState()).cookies);
  await page.addInitScript(() => {
    localStorage.setItem("webb-demo-ranking-results", JSON.stringify([{ username: "Codex E2E", score: 99 }]));
  });
  let releaseResponse!: () => void;
  const responseGate = new Promise<void>((resolve) => { releaseResponse = resolve; });
  await page.route("**/api/webb/student/results**", async (route) => {
    await responseGate;
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({ ok: true, data: [] }),
    });
  });

  await page.goto(`${baseURL}/webb/results`);
  await expect(page.getByRole("status").filter({ hasText: "กำลังโหลดผลสอบ" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "ยังไม่มีผลสอบ" })).toHaveCount(0);
  releaseResponse();
  await expect(page.getByRole("heading", { name: "ยังไม่มีผลสอบ" })).toBeVisible();
  await expect(page.getByText("99", { exact: true })).toHaveCount(0);
});

test("Student Result Details reports API failure separately from no published result", async ({ page }) => {
  const baseURL = process.env.WEBB_E2E_BASE_URL || "http://localhost:3003";
  await registerFreshStudent(page.request, baseURL);
  await page.route("**/api/webb/student/results**", async (route) => {
    const requestedResult = new URL(route.request().url()).searchParams.get("result");
    if (!requestedResult) {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({ ok: true, data: [{
          id: "test-result",
          totalScore: 8,
          maxScore: 10,
          parts: [{ partId: "part-1", title: "Part", score: 8, maxScore: 10 }],
          rankPosition: null,
          rankTotal: null,
          createdAt: "2026-11-09T00:00:00.000Z",
          examVersionId: "test-version",
          manifestHash: "test-hash",
          versionBindingStatus: "KNOWN",
          purchase: { productId: "test-product", subjectTitle: "Test", setName: "A" },
        }] }),
      });
      return;
    }
    await route.fulfill({
      status: 503,
      contentType: "application/json",
      body: JSON.stringify({ ok: false, error: "Unavailable" }),
    });
  });

  await page.goto(`${baseURL}/webb/results`);
  const openDetails = page.getByRole("button", { name: "ดูคะแนนสอบ" });
  await expect(openDetails).toBeVisible();
  await openDetails.click();
  await expect(page.getByRole("heading", { name: "โหลดผลสอบไม่สำเร็จ" })).toBeVisible();
  await expect(page.locator(".wb-dashboard-card p[role=alert]").first()).toHaveText("โหลดผลสอบไม่สำเร็จ กรุณาลองใหม่");
  await expect(page.getByRole("heading", { name: "ยังไม่มีผลสอบ" })).toHaveCount(0);
});

test("Student per-question details does not fall back to fixture reports when the Results API fails", async ({ page }) => {
  const baseURL = process.env.WEBB_E2E_BASE_URL || "http://localhost:3003";
  await registerFreshStudent(page.request, baseURL);
  await page.route("**/api/webb/student/results**", (route) => route.fulfill({
    status: 503,
    contentType: "application/json",
    body: JSON.stringify({ ok: false, error: "Unavailable" }),
  }));

  await page.goto(`${baseURL}/webb/results?view=subresults&part=tgat1`);
  await expect(page.getByRole("heading", { name: "โหลดผลสอบไม่สำเร็จ" })).toBeVisible();
  await expect(page.locator(".wb-dashboard-card p[role=alert]")).toHaveText("กรุณาลองใหม่");
  await expect(page.getByText("ข้อ 1–30", { exact: false })).toHaveCount(0);
});

test("Student screen and print report show weighted categories and raw question points", async ({ page }) => {
  const part = {
    partId: "weighted-part", partCode: "WEIGHTED", title: "พาร์ทถ่วงน้ำหนัก", categoryScoring: true, score: 15, maxScore: 50,
    categories: [
      { categoryId: "a", title: "หมวดที่หนึ่ง", score: 10, maxScore: 30, questionCount: 1 },
      { categoryId: "b", title: "หมวดที่สอง", score: 5, maxScore: 20, questionCount: 1 },
    ],
    questions: [
      { questionIndex: 0, questionNumber: "1", categoryId: "a", categoryTitle: "หมวดที่หนึ่ง", answer: { left: ["1", "2"], right: "3" }, earned: 1, maximum: 3, correct: false },
      { questionIndex: 1, questionNumber: "2", categoryId: "b", categoryTitle: "หมวดที่สอง", answer: 0, earned: 1, maximum: 4, correct: false },
    ],
  };
  await page.route("**/api/webb/auth/student/session", (route) => route.fulfill({ json: { student: { displayName: "ผู้สอบ" } } }));
  await page.route("**/api/webb/student/results**", (route) => route.fulfill({ json: { ok: true, data: [{
    id: "weighted-result", totalScore: 15, maxScore: 50, parts: [part],
    rankPosition: null, rankTotal: null, createdAt: "2026-11-09T00:00:00.000Z",
    examVersionId: "version", manifestHash: "hash", versionBindingStatus: "KNOWN",
    purchase: { productId: "product", subjectTitle: "ชุดคะแนนถ่วงน้ำหนัก", setName: "A" },
  }] } }));

  await page.goto("/webb/student?view=detail&result=weighted-result");
  await expect(page.getByRole("button", { name: "ดาวน์โหลดรายงานผลสอบ PDF" })).toBeVisible({ timeout: 10_000 });
  const print = page.locator("#wb-print-container");
  const questionsSheet = print.locator(".wb-report-detail-sheet").filter({ has: page.locator(".wb-subresults-table") });
  const chartSheet = print.locator(".wb-report-detail-sheet").filter({ has: page.locator(".wb-subresults-radar-section") });
  await page.emulateMedia({ media: "print" });
  await expect(questionsSheet).toBeVisible();
  await expect(chartSheet.locator(".wb-axis-val")).toHaveText(["33.33%", "25.00%"]);
  await expect(chartSheet).toBeVisible();
  await expect(chartSheet.locator(".wb-subresults-table")).toHaveCount(0);
  await expect(print.locator(".wb-total-score h2")).toContainText("15.0 / 50");
  await expect(print.locator(".wb-subresults-card-score").first()).toHaveText("10.0/30.0");
  await expect(print.locator(".wb-subresults-ranking-item-score").first()).toContainText("10.0 /30");
  await expect(print.locator("th").filter({ hasText: "คะแนนดิบ" })).toHaveCount(2);
  await expect(questionsSheet.locator(".wb-subresults-meta-desktop")).toHaveText("· ถูก 0 · ผิด 0 · ถูกบางส่วน 2 · ยังไม่ตอบ 0 / 2 ข้อ");
  await expect(print.locator(".wb-col-ans")).toHaveText(["left: 1,2 · right: 3", "0"]);
  await expect(print.locator(".wb-score-val").first()).toHaveText("1.00 / 3.00");
  await expect(print.locator(".wb-col-result").first()).toHaveText("ถูกบางส่วน");

  await page.emulateMedia({ media: "screen" });
  await page.getByRole("button", { name: "ดูรายละเอียดรายข้อ" }).click();
  await expect(page.locator(".wb-subresults-score-num")).toHaveText("15.0/50");
  await expect(page.locator(".wb-subresults-card-score").first()).toHaveText("10.0/30.0");
  await expect(page.locator(".wb-col-ans")).toHaveText(["left: 1,2 · right: 3", "0"]);
  await expect(page.getByRole("columnheader", { name: "คะแนนดิบ", exact: true }).first()).toBeVisible();
  await expect(page.locator(".wb-score-val").first()).toHaveText("1.00 / 3.00");
  await expect(page.locator(".wb-subresults-page").getByRole("img", { name: "ถูกบางส่วน" }).first()).toBeVisible();

  await page.goto("/webb/results/weighted-part?result=weighted-result");
  await expect(page.locator(".webb-detail-score-number")).toHaveText("15/50");
  await expect(page.locator(".webb-skill-list > div").filter({ hasText: "หมวดที่หนึ่ง" })).toContainText("10 / 30");
  await expect(page.getByRole("columnheader", { name: "คะแนนดิบ", exact: true })).toBeVisible();
  await expect(page.getByRole("cell", { name: "left: 1,2 · right: 3", exact: true })).toBeVisible();
});

test("TGAT3 separates full, partial, incorrect and unanswered responses on screen and in the PDF", async ({ page }) => {
  const printBadgeTextFits = (label: Locator) => label.evaluate((element) => {
    const bounds = element.getBoundingClientRect();
    const words = [...element.childNodes].filter((node) => node.nodeType === Node.TEXT_NODE);
    const lines = words.map((word) => {
      const range = document.createRange();
      range.selectNodeContents(word);
      return range.getBoundingClientRect();
    });
    return words.map((word) => word.textContent).join("|") === "ถูก|บางส่วน" &&
      lines[0].top < lines[1].top && lines.every((line) =>
      line.left >= bounds.left && line.right <= bounds.right &&
      line.top >= bounds.top && line.bottom <= bounds.bottom,
    );
  });
  const earnedByNumber = new Map([[141, 1], [142, .5], [145, .75], [150, .5], [157, 1]]);
  const answers = new Map([[142, "2,4"], [145, "2,3"], [150, "3"], [157, "3"]]);
  const wrongNumbers = new Set([143, 144, 147, 148, 149, 151, 152]);
  const categories = ["การสร้างคุณค่าและนวัตกรรม", "การแก้ไขปัญหาที่ซับซ้อน", "การบริหารจัดการอารมณ์", "การเป็นพลเมืองที่มีส่วนร่วมของสังคม"]
    .map((title, index) => ({ categoryId: String(index), title, score: [2.75, 1, 0, 0][index] / 15 * 25, maxScore: 25, questionCount: 15 }));
  const part = {
    partId: "tgat3-part", partCode: "TGAT-3", title: "TGAT3 สมรรถนะการทำงาน", score: 6.25, maxScore: 100, categoryScoring: true,
    categories,
    questions: Array.from({ length: 60 }, (_, questionIndex) => {
      const number = questionIndex + 141;
      const earned = earnedByNumber.get(number) ?? 0;
      const { categoryId, title } = categories[Math.floor(questionIndex / 15)];
      return {
        questionIndex, questionNumber: String(number), categoryId, categoryTitle: title,
        answer: earned > 0 || wrongNumbers.has(number) ? answers.get(number) ?? "1" : null, earned, maximum: 1, correct: earned === 1,
      };
    }),
  };
  await page.route("**/api/webb/auth/student/session", (route) => route.fulfill({ json: { student: { displayName: "ผู้สอบ" } } }));
  await page.route("**/api/webb/student/results**", (route) => route.fulfill({ json: { ok: true, data: [{
    id: "tgat3-partial-result", totalScore: part.score, maxScore: 100, parts: [part],
    createdAt: "2026-11-09T00:00:00.000Z",
    purchase: { productId: "tgat-full", subjectTitle: "ชุดทดสอบ TGAT", setName: "A" },
  }] } }));

  await page.goto("/webb/student?view=detail&result=tgat3-partial-result");
  await expect(page.getByRole("button", { name: "ดาวน์โหลดรายงานผลสอบ PDF" })).toBeVisible({ timeout: 10_000 });
  const print = page.locator("#wb-print-container .wb-report-detail-sheet").filter({ has: page.locator(".wb-subresults-table") });
  await page.emulateMedia({ media: "print" });
  await expect(print.locator(".wb-subresults-meta-desktop")).toHaveText("· ถูก 2 · ผิด 7 · ถูกบางส่วน 3 · ยังไม่ตอบ 48 / 60 ข้อ");
  await expect(print.locator(".wb-subresults-score-num")).toHaveText("6.3/100");
  await expect(print.locator(".wb-subresults-skill-badges").first()).toHaveText("ถูก 1·ผิด 7ถูกบางส่วน 3ยังไม่ตอบ 4");
  const printBadges = print.locator(".wb-col-result > span");
  await expect(printBadges).toHaveCount(3);
  await expect(printBadges.first()).toHaveCSS("background-color", "rgb(234, 179, 8)");
  await expect(printBadges.first()).toHaveCSS("width", "18px");
  await expect(printBadges.first()).toHaveCSS("height", "18px");
  await expect(printBadges.first()).toHaveCSS("border-radius", "4px");
  await expect(printBadges.first()).toHaveCSS("font-size", "5px");
  await page.evaluate(() => document.fonts.ready);
  expect(await printBadgeTextFits(printBadges.first())).toBe(true);
  const { getDocument } = await import("pdfjs-dist/legacy/build/pdf.mjs");
  const bytes = await page.pdf({ preferCSSPageSize: true, printBackground: true });
  const pdfTask = getDocument({ data: new Uint8Array(bytes) });
  try {
    const pdf = await pdfTask.promise;
    const content = await (await pdf.getPage(2)).getTextContent();
    const text = content.items.map((item) => "str" in item ? item.str : "").join(" ");
    const summary = text.match(/6\.3\s*\/\s*100([^/]+)\/\s*60/u)?.[1];
    expect(summary?.match(/\d+/g)).toEqual(["2", "7", "3", "48"]);
  } finally {
    await pdfTask.destroy();
  }

  await page.emulateMedia({ media: "screen" });
  await page.goto("/webb/student?view=subresults&part=tgat3-part&result=tgat3-partial-result");
  await expect(page.locator(".wb-subresults-meta-desktop")).toHaveText("· ถูก 2 · ผิด 7 · ถูกบางส่วน 3 · ยังไม่ตอบ 48 / 60 ข้อ");
  await expect(page.locator(".wb-subresults-score-num")).toHaveText("6.3/100");
  await expect(page.locator(".wb-subresults-skill-badges").first()).toHaveText("ถูก 1·ผิด 7ถูกบางส่วน 3ยังไม่ตอบ 4");
  for (const [number, points] of [[142, "0.50"], [145, "0.75"], [150, "0.50"]] as const) {
    const row = page.getByRole("row").filter({ has: page.getByRole("cell", { name: String(number), exact: true }) });
    await expect(row.locator(".wb-col-result")).toHaveText("ถูกบางส่วน");
    await expect(row.locator(".wb-score-val")).toHaveText(`${points} / 1.00`);
  }
  await page.setViewportSize({ width: 390, height: 844 });
  const mobileSummary = page.locator(".wb-subresults-meta-mobile");
  await expect(mobileSummary).toBeVisible();
  await expect(mobileSummary).toHaveText("· ถูก 2 · ผิด 7 · ถูกบางส่วน 3 · ยังไม่ตอบ 48 / 60 ข้อ");
  const mobilePartialText = page.locator(".wb-col-result .wb-result-partial-text").first();
  await expect(mobilePartialText).toBeVisible();
  await expect(mobilePartialText).toHaveText("ถูกบางส่วน");
  await expect(mobilePartialText).toHaveCSS("color", "rgb(161, 98, 7)");
  await expect(mobilePartialText).toHaveCSS("background-color", "rgba(0, 0, 0, 0)");
  await expect(mobilePartialText).toHaveCSS("border-width", "0px");
  await page.evaluate(() => document.fonts.ready);
  expect(await mobilePartialText.evaluate((element) => {
    const text = document.createRange();
    text.selectNodeContents(element);
    const bounds = text.getBoundingClientRect();
    const cell = element.closest("td")!.getBoundingClientRect();
    return bounds.width > 0 && bounds.left >= cell.left && bounds.right <= cell.right &&
      bounds.top >= cell.top && bounds.bottom <= cell.bottom;
  })).toBe(true);

  await page.goto("/webb/results/tgat3-part?result=tgat3-partial-result");
  await expect(page.getByText("ตอบถูก 2 จาก 60 ข้อ", { exact: true })).toBeVisible();
  await expect(page.locator(".webb-skill-list > div").filter({ hasText: "ตอบผิด" })).toHaveText("ตอบผิด7");
  await expect(page.locator(".webb-detail-table").getByRole("img", { name: "ถูกบางส่วน" })).toHaveCount(3);
});

test("legacy result details render structured answers and separate empty selections and partial credit", async ({ page }) => {
  await page.route("**/api/webb/auth/student/session", (route) => route.fulfill({ json: { student: { displayName: "ผู้สอบ" } } }));
  await page.route("**/api/webb/student/results**", (route) => route.fulfill({ json: { ok: true, data: [{
    id: "legacy-result", totalScore: 50, maxScore: 100, parts: [{
      partId: "legacy-part", title: "พาร์ทคะแนนเดิม", score: 50, maxScore: 100, questions: [
        { questionIndex: 0, questionNumber: "1", answer: ["A", "B"], earned: 1, maximum: 1, correct: true },
        { questionIndex: 1, questionNumber: "2", answer: [], earned: 0, maximum: 1, correct: false },
        { questionIndex: 2, questionNumber: "3", answer: "C", earned: 0.5, maximum: 1, correct: false },
      ],
    }],
  }] } }));
  await page.goto("/webb/student?view=subresults&part=legacy-part&result=legacy-result");
  await expect(page.locator(".wb-subresults-meta-desktop")).toHaveText("· ถูก 1 · ผิด 0 · ถูกบางส่วน 1 · ยังไม่ตอบ 1 / 3 ข้อ", { timeout: 10_000 });
  await expect(page.locator(".wb-subresults-skill-badges")).toHaveText("ถูก 1·ผิด 0ถูกบางส่วน 1ยังไม่ตอบ 1");
  await expect(page.locator(".wb-col-ans")).toHaveText(["A,B", "—", "C"]);
  const resultCells = page.locator(".wb-subresults-table .wb-col-result");
  const partial = resultCells.nth(2).getByRole("img", { name: "ถูกบางส่วน" });
  await expect(partial).toBeVisible();
  await expect(partial).toHaveText("ถูกบางส่วน");
  await expect(resultCells.nth(1)).toHaveText("ยังไม่ตอบ");
  await expect(page.locator(".wb-col-score.is-amber-score")).toHaveText("0.50 / 1.00");
  await expect(page.getByRole("columnheader", { name: "คะแนน", exact: true })).toBeVisible();

  await page.goto("/webb/student?view=detail&result=legacy-result");
  await expect(page.getByRole("button", { name: "ดาวน์โหลดรายงานผลสอบ PDF" })).toBeVisible({ timeout: 10_000 });
  await page.emulateMedia({ media: "print" });
  const print = page.locator("#wb-print-container .wb-report-detail-sheet").filter({ has: page.locator(".wb-subresults-table") });
  await expect(print.locator(".wb-subresults-meta-desktop")).toHaveText("· ถูก 1 · ผิด 0 · ถูกบางส่วน 1 · ยังไม่ตอบ 1 / 3 ข้อ");
  await expect(print.locator(".wb-subresults-skill-badges")).toHaveText("ถูก 1·ผิด 0ถูกบางส่วน 1ยังไม่ตอบ 1");
});

test("part details and print headers match the overview card color", async ({ page }) => {
  const parts = ["TGAT1", "TGAT2", "TGAT3"].map((title, index) => ({
    partId: `part-${index}`, partCode: title, title, score: 10, maxScore: 100,
    questions: Array.from({ length: index === 1 ? 13 : 1 }, (_, questionIndex) => ({
      questionIndex, questionNumber: String(questionIndex + 1), answer: "1", earned: 1, maximum: 1, correct: true,
    })),
  }));
  await page.route("**/api/webb/auth/student/session", (route) => route.fulfill({ json: { student: { displayName: "ผู้สอบ" } } }));
  await page.route("**/api/webb/student/results**", (route) => route.fulfill({ json: { ok: true, data: [{
    id: "part-colors", totalScore: 30, maxScore: 300, parts,
    purchase: { productId: "product", subjectTitle: "ชุดทดสอบสีรายพาร์ท", setName: "A" },
  }] } }));
  const overview = "/webb/student?view=detail&result=part-colors";
  const expectedColors = ["rgb(0, 102, 167)", "rgb(255, 103, 63)", "rgb(65, 104, 255)"];
  for (const [index, part] of parts.entries()) {
    await page.goto(overview);
    const card = page.locator(".wb-score-detail-grid article").filter({ hasText: part.title });
    const openPart = card.getByRole("button", { name: "ดูรายละเอียดรายข้อ" });
    await expect(openPart).toHaveCSS("background-color", expectedColors[index]);
    await openPart.click();
    const header = page.locator("main .wb-subresults-header");
    await expect(header).toContainText(part.title);
    await expect(header).toHaveCSS("background-color", expectedColors[index]);
  }

  await page.goto(overview);
  await page.emulateMedia({ media: "print" });
  const sheets = page.locator("#wb-print-container .wb-report-detail-sheet");
  const headers = sheets.locator(".wb-subresults-header");
  await expect(headers).toHaveCount(3);
  await expect(sheets.nth(1).locator("tbody tr")).toHaveCount(13);
  for (const [index, color] of expectedColors.entries()) {
    await expect(headers.nth(index)).toHaveCSS("background-color", color);
  }
});

test("the exported report keeps pairs of categories together and continues oversized pairs", async ({ page }) => {
  const parts = [[30, 30], [20, 20, 20, 4], [45, 45], [5, 5, 5, 5]].map((counts, index) => {
    const categories = counts.map((count, position) => ({
      categoryId: String.fromCharCode(65 + position), title: `หมวด ${position + 1}`,
      score: count, maxScore: count, questionCount: count,
    }));
    return {
      partId: `part-${index}`, title: `TGAT${index + 1}`, score: 10, maxScore: 100,
      categories,
      questions: categories.flatMap(({ categoryId, questionCount }) => Array.from({ length: questionCount }, (_, offset) => ({
        questionIndex: offset, questionNumber: `Q${index + 1}${categoryId}${offset + 1}`,
        categoryId, answer: "1", earned: 1, maximum: 1, correct: true,
      }))),
    };
  });
  await page.route("**/api/webb/auth/student/session", (route) => route.fulfill({ json: { student: { displayName: "ผู้สอบ" } } }));
  await page.route("**/api/webb/student/results**", (route) => route.fulfill({ json: { ok: true, data: [{
    id: "pagination", totalScore: 40, maxScore: 400, parts,
    purchase: { productId: "product", subjectTitle: "ชุดทดสอบการแบ่งหน้า", setName: "A" },
  }] } }));
  await page.goto("/webb/student?view=detail&result=pagination");
  await expect(page.getByRole("button", { name: "ดาวน์โหลดรายงานผลสอบ PDF" })).toBeVisible();
  await page.evaluate(() => document.fonts.ready);

  const { getDocument } = await import("pdfjs-dist/legacy/build/pdf.mjs");
  const bytes = await page.pdf({ preferCSSPageSize: true, printBackground: true });
  const pdfTask = getDocument({ data: new Uint8Array(bytes) });
  try {
    const pdf = await pdfTask.promise;
    const pages: Array<{ rows: string[]; chart: boolean }> = [];
    for (let number = 1; number <= pdf.numPages; number++) {
      const content = await (await pdf.getPage(number)).getTextContent();
      const text = content.items.map((item) => "str" in item ? item.str : "").join(" ");
      pages.push({ rows: text.match(/\bQ[1-4][A-D]\d+\b/g) ?? [], chart: text.includes("Competency Radar") });
    }
    expect(pages.map(({ chart, rows }) => chart ? "chart" : rows[0]?.slice(0, 2) ?? "overview"))
      .toEqual(["overview", "Q1", "chart", "Q2", "Q2", "chart", "Q3", "Q3", "chart", "Q4", "chart"]);
    expect(pages[1].rows).toHaveLength(60);
    expect(pages[3].rows).toHaveLength(40);
    expect(pages[3].rows.every((row) => /^Q2[AB]/.test(row))).toBe(true);
    expect(pages[4].rows).toHaveLength(24);
    expect(pages[4].rows.every((row) => /^Q2[CD]/.test(row))).toBe(true);
    expect(pages[6].rows.length).toBeGreaterThan(24);
    expect(pages[9].rows).toHaveLength(20);
    expect(pages.flatMap(({ rows }) => rows).sort())
      .toEqual(parts.flatMap(({ questions }) => questions.map(({ questionNumber }) => questionNumber)).sort());
  } finally {
    await pdfTask.destroy();
  }
});
