import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import test from "node:test";
import { webbPrisma } from "@/server/webb/prisma";
import { getPreferredWebbRankingVersion, getWebbRankedResults } from "@/server/webb/ranking";

test("PostgreSQL Ranking keeps the latest paid result per student, version and part scope", {
  skip: process.env.WEBB_RUN_LOCAL_DB_TESTS !== "1",
}, async () => {
  const database = new URL(process.env.DATABASE_URL ?? "");
  assert.ok(["localhost", "127.0.0.1"].includes(database.hostname) && /^\/webb_(?:regression|e2e)_\w+$/.test(database.pathname));
  const rollback = new Error("Roll back Ranking fixtures");
  try {
    await assert.rejects(webbPrisma.$transaction(async (tx) => {
      const set = await tx.webbExamSet.findUniqueOrThrow({ where: { id: "tgat-a" },
        select: { id: true, parts: { take: 3, select: { id: true, code: true, title: true } },
          versions: { orderBy: { revision: "desc" }, take: 1, select: { revision: true } } } });
      assert.equal(set.parts.length, 3);
      const makeVersion = async (offset: number) => {
        const hash = randomUUID();
        const draft = await tx.webbExamVersion.create({ data: { examSetId: set.id, revision: (set.versions[0]?.revision ?? 0) + offset,
          manifest: {}, manifestHash: hash, contentHash: hash,
          parts: { create: set.parts.map(({ id, code, title }, position) => ({ partId: id, partCodeSnapshot: code,
            titleSnapshot: title, position, contentMode: "STRUCTURED" })) } } });
        const answerKey = await tx.webbAnswerKeyRevision.create({ data: { examVersionId: draft.id, revision: 1, answerKey: {}, contentHash: hash } });
        const scoring = await tx.webbScoringRevision.create({ data: { examVersionId: draft.id, revision: 1, rules: {}, contentHash: hash } });
        return tx.webbExamVersion.update({ where: { id: draft.id }, data: { status: "PUBLISHED", publishedAt: new Date(),
          answerKeyRevisionId: answerKey.id, scoringRevisionId: scoring.id } });
      };
      const version = await makeVersion(1);
      const otherVersion = await makeVersion(2);
      const ids = Array.from({ length: 10 }, () => randomUUID());
      await tx.webbStudentProfile.createMany({ data: ids.map((id, index) => ({
        id, firstName: "Ranking", lastName: String(index), email: `${id}@example.invalid`,
        province: "กรุงเทพมหานคร", education: "มัธยมศึกษาปีที่ 6",
      })) });
      const add = async (index: number, score: number, options: {
        version?: typeof version; scope?: string[]; startedAt?: Date; published?: boolean;
      } = {}) => {
        const selected = options.version ?? version;
        const binding = { examVersionId: selected.id, manifestHash: selected.manifestHash, versionBindingStatus: "KNOWN" as const };
        const revisions = { answerKeyRevisionId: selected.answerKeyRevisionId, scoringRevisionId: selected.scoringRevisionId };
        const startedAt = options.startedAt ?? new Date("2026-11-20T05:00:00Z");
        const order = await tx.webbOrder.create({ data: { orderRef: randomUUID(), studentId: ids[index], status: "PAID",
          baseAmount: 100, chargedAmount: 100, day: "2026-11-20" } });
        const purchase = await tx.webbPurchase.create({ data: { ...binding, orderId: order.id, studentId: ids[index],
          productId: "ranking-test", examSetId: set.id, subjectTitle: "Ranking", setName: "A", requiredPartIds: options.scope ?? [] } });
        const attempt = await tx.webbAttempt.create({ data: { ...binding, ...revisions, purchaseId: purchase.id, attemptRef: randomUUID(),
          status: "submitted", startedAt, submittedAt: startedAt } });
        return tx.webbExamResult.create({ data: { ...binding, ...revisions, purchaseId: purchase.id, attemptId: attempt.id, totalScore: score,
          maxScore: 100, partsJson: [], isPublished: options.published ?? true } });
      };
      for (let index = 0; index < 9; index++) await add(index, index < 2 ? 80 : 70);
      const pending = await add(9, 75, { published: false });
      await add(9, 100, { version: otherVersion });
      const options = { examVersionIds: [version.id, otherVersion.id] };
      assert.deepEqual(await getWebbRankedResults(options, tx), []);
      const newestFirst = [otherVersion.id, version.id];
      assert.equal(await getPreferredWebbRankingVersion(newestFirst, tx), otherVersion.id);
      await tx.webbExamResult.update({ where: { id: pending.id }, data: { isPublished: true } });
      assert.equal(await getPreferredWebbRankingVersion(newestFirst, tx), version.id);
      const initial = await getWebbRankedResults(options, tx);
      assert.equal(initial.length, 10);
      assert.deepEqual(initial.slice(0, 3).map(({ rankPosition }) => rankPosition), [1, 1, 3]);
      assert.equal(initial[0].rankTotal, 10);

      const latest = await add(0, 60, { startedAt: new Date("2026-11-20T06:00:00Z") });
      const [retake] = await getWebbRankedResults({ ...options, studentId: ids[0], partScope: [] }, tx);
      assert.equal(retake.resultId, latest.id);
      assert.equal(retake.rankPosition, 10);

      const scope = set.parts.slice(0, 2).map(({ id }) => id).sort();
      for (let index = 0; index < 10; index++) await add(index, 90, { scope: index % 2 ? [...scope].reverse() : scope });
      const [partial] = await getWebbRankedResults({ ...options, studentId: ids[0], partScope: scope,
        grade: "มัธยมศึกษาปีที่ 6", province: "กรุงเทพมหานคร", from: new Date("2026-11-20T00:00:00Z") }, tx);
      assert.equal(partial.rankPosition, 1);
      assert.equal(partial.rankTotal, 10);
      assert.deepEqual(await getWebbRankedResults({ ...options, province: "เชียงใหม่" }, tx), []);

      await tx.webbPurchaseRevocation.create({ data: { purchaseId: pending.purchaseId, revokedById: randomUUID(), reason: "Ranking regression" } });
      assert.deepEqual(await getWebbRankedResults({ ...options, partScope: [] }, tx), []);
      assert.equal((await getWebbRankedResults({ ...options, partScope: scope }, tx)).length, 10);
      throw rollback;
    }, { timeout: 20_000 }), (reason) => reason === rollback);
  } finally {
    await webbPrisma.$disconnect();
  }
});
