import { expect, test, type APIResponse } from "@playwright/test";
import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { parse } from "dotenv";
import { Client } from "pg";
import { expectedWebbE2eDatabaseName } from "./support/database-target";
import { registerFreshStudent } from "./support/register-fresh-student";
import type { ExamScoringProfile } from "../../src/components/webb/admin/exam-scoring-profiles";

type Paper = { code: string; profile?: ExamScoringProfile; sections: [number, number][]; expected: number; multiple?: boolean; legacyPair?: boolean };
const papers: Paper[] = [
  { code: "TGAT1", sections: [[30, 50], [30, 50]], expected: 100 / 30 },
  { code: "TGAT2", profile: "tgat2-v1", sections: [[80, 100]], expected: 2.5 },
  { code: "TGAT3", profile: "tgat3-v1", sections: [[15, 25], [15, 25], [15, 25], [15, 25]], expected: 50 / 15 },
  { code: "TPAT1", profile: "authored", sections: [[8, 100]], expected: 25, legacyPair: true },
  { code: "TPAT2", profile: "tpat2-component-v1", sections: [[50, 100]], expected: 4 },
  { code: "TPAT3", profile: "tpat3-v1", sections: [[45, 60], [25, 40]], expected: 120 / 45 },
  { code: "TPAT4", profile: "tpat4-v1", sections: [[24, 24], [16, 16], [24, 24], [16, 36]], expected: 2 },
  { code: "TPAT5", profile: "tpat5-v1", sections: [[50, 50], [50, 50]], expected: 2 },
  { code: "NETSAT-MATH", profile: "authored", sections: [[8, 100]], expected: 25, multiple: true },
  { code: "ALEVEL", profile: "authored", sections: [[8, 100]], expected: 25, multiple: true },
  { code: "NETSAT", profile: "netsat-language-paper-2570-2", sections: [[30, 60], [20, 40]], expected: 4 },
];

async function data(response: APIResponse) {
  expect(response.ok(), await response.text()).toBeTruthy();
  return (await response.json()).data;
}

for (const paper of papers) {
  test(`${paper.code} purchased paper grades 2 correct, 2 wrong and all remaining blank`, async ({ request, playwright, baseURL }) => {
    test.setTimeout(90_000);
    const origin = new URL(baseURL!).origin;
    const headers = { origin };
    const env = parse(readFileSync(".env.e2e.local"));
    const url = new URL(env.DATABASE_URL);
    expect(new URL(origin).hostname).toMatch(/^(localhost|127\.0\.0\.1)$/);
    expect(url.hostname).toMatch(/^(localhost|127\.0\.0\.1)$/);
    expect(url.pathname).toBe(`/${expectedWebbE2eDatabaseName()}`);
    expect(url.href).toBe(new URL(parse(readFileSync(".env.local")).DATABASE_URL).href);
    const admin = await playwright.request.newContext({ baseURL });
    const db = new Client({ connectionString: url.href });
    await db.connect();
    let familyId: string | undefined;
    let offerId: string | undefined;
    let orderId: string | undefined;
    let studentEmail: string | undefined;
    try {
      const csrf = await admin.get("/api/auth/csrf");
      const login = await admin.post("/api/auth/callback/credentials", { form: {
        csrfToken: (await csrf.json()).csrfToken, email: env.WEBB_E2E_ADMIN_USERNAME, password: env.WEBB_E2E_ADMIN_PASSWORD, json: "true",
      } });
      expect(login.ok()).toBeTruthy();
      const name = `QA ${paper.code} ${randomUUID().slice(0, 8)}`;
      familyId = (await data(await admin.post("/api/webb/admin/taxonomy", { headers, data: {
        entity: "family", data: { code: name.replaceAll(" ", "-"), name, visibility: "AVAILABLE" },
      } }))).id;
      const set = await data(await admin.post("/api/webb/admin/exam-sets", { headers, data: { familyId, name, durationMinutes: 15 } }));
      const path = `/api/webb/admin/exam-sets/${set.id}`;
      await data(await admin.patch(path, { headers, data: { package: { offerId: null, name, price: 50, payPrice: 50 } } }));
      const { offer } = (await data(await admin.get(path, { headers }))).offers[0];
      offerId = offer.id;
      const part = await data(await admin.post(`${path}/parts`, { headers, data: { productId: offer.productId, code: paper.code, title: paper.code } }));
      const categories = paper.sections.map(([, maxScore], i) => ({ id: `c${i}`, name: `Section ${i + 1}`, position: i + 1, maxScore }));
      const answers = paper.sections.flatMap(([count], i) => Array.from({ length: count }, (_, j) => ({
        type: paper.multiple && j === 1 ? "multiple" : "single", value: paper.multiple && j === 1 ? "3,1" : "2",
        categoryId: categories[i].id, score: paper.code === "TGAT1" && i === 0 && j < 4 ? 10 : 1,
      })));
      if (paper.legacyPair) answers[1] = { ...answers[1], type: "linked", value: "2/2", score: 2 };
      const saved = await data(await admin.post(`${path}/content-save`, { headers, multipart: {
        partId: part.id, expectedActiveVersionId: "", settings: JSON.stringify({ categories, answers, scoringProfile: paper.profile,
          categoryScoring: true, questionCount: answers.length, questionStart: 1, durationMinutes: 15, choiceCount: 4, scoreMaximum: 100, responseMode: paper.legacyPair ? "linked" : "single" }),
        pdf: { name: "exam.pdf", mimeType: "application/pdf", buffer: readFileSync("public/exams/tgat/tgat1-set-04.pdf") },
      } }));
      expect(saved.state).toBe("published");
      await data(await admin.patch(`/api/webb/admin/offers/${offer.id}/status`, { headers, data: { status: "ACTIVE" } }));
      studentEmail = (await registerFreshStudent(request, origin)).email;
      const order = await data(await request.post("/api/webb/orders", { headers: { ...headers, "idempotency-key": randomUUID() },
        data: { items: [{ offerId, examSetId: set.id }] } }));
      orderId = order.id;
      await data(await request.post(`/api/webb/orders/${order.id}/pay`, { headers, data: { outcome: "success" } }));
      const purchases = await data(await request.get("/api/webb/exam/entitlements"));
      const purchase = purchases.find((row: { orderId: string }) => row.orderId === order.id);
      const { attempt } = await data(await request.post("/api/webb/exam/attempts", { headers, data: { purchaseId: purchase.id } }));
      const submitted = Object.fromEntries(["1", paper.multiple ? ["1", "3"] : "2", "2", "1"].map((value, i) => [`${part.id}:slot-${i + 1}`, value]));
      await data(await request.post(`/api/webb/exam/attempts/${attempt.id}/submit`, { headers, data: { answers: submitted } }));
      const results = await data(await request.get("/api/webb/student/results"));
      const result = results.find((row: { examVersionId: string }) => row.examVersionId === saved.versionId);
      expect(result.totalScore).toBeCloseTo(paper.expected, 8);
      expect(result.parts[0].questions).toHaveLength(answers.length);
      expect(result.parts[0].questions.map((row: { earned: number }) => row.earned)).toEqual(answers.map((_, i) => i === 1 || i === 2 ? 1 : 0));
      expect(result.parts[0].questions.every((row: { maximum: number }) => row.maximum === 1)).toBe(true);
      const report = await admin.get("/api/webb/admin/results", { params: { examVersionId: saved.versionId } });
      expect(report.ok()).toBeTruthy();
      expect((await report.json()).report.averageScorePercent).toBeCloseTo(paper.expected, 1);
    } finally {
      // Published exam versions are immutable. Retire the fixture and remove its test purchase.
      try {
        await db.query("BEGIN");
        if (orderId) {
          await db.query('delete from webb_exam_results where "purchaseId" in (select id from webb_purchases where "orderId" = $1)', [orderId]);
          await db.query('delete from webb_attempts where "purchaseId" in (select id from webb_purchases where "orderId" = $1)', [orderId]);
          await db.query('delete from webb_purchases where "orderId" = $1', [orderId]);
          await db.query('delete from webb_order_items where "orderId" = $1', [orderId]);
          await db.query('delete from webb_orders where id = $1', [orderId]);
        }
        if (studentEmail) {
          await db.query('delete from webb_student_accounts where "studentId" in (select id from webb_student_profiles where email = $1)', [studentEmail]);
          await db.query('delete from webb_student_profiles where email = $1', [studentEmail]);
        }
        if (offerId) await db.query("update webb_offers set status = 'INACTIVE' where id = $1", [offerId]);
        if (familyId) await db.query("update webb_exam_families set visibility = 'HIDDEN' where id = $1", [familyId]);
        await db.query("COMMIT");
      } finally {
        await admin.dispose();
        await db.end();
      }
    }
  });
}
