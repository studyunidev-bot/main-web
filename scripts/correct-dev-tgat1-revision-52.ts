import assert from "node:assert/strict";
import { isDeepStrictEqual } from "node:util";
import { adminExamPartDraftKey, describeCategoryScoringIssue, validateAdminExamPartSettings } from "../src/components/webb/admin/admin-exam-part-settings-contract";
import { applyWebbCategoryScoring, meanWebbPartPercentage } from "../src/server/webb/category-scoring";
import { saveAndActivateExamSet } from "../src/server/webb/exam-save-and-activate";
import { webbPrisma as db } from "../src/server/webb/prisma";
import { getWebbRankedResults } from "../src/server/webb/ranking";

const setId = "tgat-a";
const partId = "tgat1-part";
const sourceId = "a15a1109-311f-4c7b-a022-605e3a152046";

async function run() {
  const url = new URL(process.env.DATABASE_URL ?? "");
  assert(["localhost", "127.0.0.1"].includes(url.hostname) && url.pathname === "/webb_uat_test_weba_combined_20261210",
    "This correction targets only the verified local Dev database");
  const apply = process.argv.includes("--apply");
  await db.$transaction(async (tx) => {
    if (!apply) await tx.$executeRaw`SET TRANSACTION READ ONLY`;
    const version = await tx.webbExamVersion.findUniqueOrThrow({ where: { id: sourceId }, include: { parts: true } });
    assert(version.examSetId === setId && version.revision === 52 && version.status === "PUBLISHED");
    const source = validateAdminExamPartSettings(version.parts.find((p) => p.partId === partId)?.metadataSnapshot);
    assert(source?.answers?.length === 60 && source.answers.every((q, i) => q.score === (i < 4 ? 10 : 1)));
    const settings = { ...source, scoringProfile: "tgat1-equal-v1" as const, answers: source.answers.map((q) => ({ ...q, score: 1 })) };
    assert.equal(describeCategoryScoringIssue(settings), null);

    const records = await tx.webbExamResult.findMany({ where: { examVersionId: sourceId },
      include: { purchase: { select: { studentId: true } } }, orderBy: { id: "asc" } });
    const changedStudents = new Set<string>();
    const scoreOverrides: { resultId: string; totalScore: number; maxScore: number }[] = [];
    let changedResults = 0;
    for (const row of records) {
      assert(Array.isArray(row.partsJson) && row.manifestHash === version.manifestHash);
      const parts = row.partsJson as unknown as {partId: string; score: number; maxScore: number; questions: {questionNumber: string; correct: boolean; maximum: number; earned: number}[]}[];
      const part = parts.find((p) => p.partId === partId);
      if (!part) continue;
      const before = applyWebbCategoryScoring(part, source);
      assert(Math.abs(before.score - part.score) < 1e-7, "Result has a different scoring revision");
      const after = applyWebbCategoryScoring({ ...part, questions: part.questions.map((q) => {
        assert(q.earned === 0 || q.earned === q.maximum);
        return { ...q, maximum: 1, earned: q.correct ? 1 : 0 };
      }) }, settings);
      const average = meanWebbPartPercentage(parts);
      assert(Math.abs(row.totalScore - average) < 1e-7 && row.maxScore === 100);
      const projected = meanWebbPartPercentage(parts.map((p) => p.partId === partId ? after : p));
      scoreOverrides.push({ resultId: row.id, totalScore: projected, maxScore: row.maxScore });
      if (Math.abs(projected - average) > 1e-7) {
        changedResults++;
        changedStudents.add(row.purchase.studentId);
      }
      console.log(row.id, { before: before.score, after: after.score, totalBefore: average, totalAfter: projected });
    }
    console.log({ inspected: records.length, changedResults, changedStudents: changedStudents.size });
    const beforeRanks = await getWebbRankedResults({ examVersionIds: [sourceId] }, tx);
    const afterRanks = await getWebbRankedResults({ examVersionIds: [sourceId], scoreOverrides }, tx);
    const positions = new Map(beforeRanks.map((r) => [r.resultId, r.rankPosition]));
    console.log({ visibleRankingRows: beforeRanks.length, projectedRankingRows: afterRanks.length,
      changedRankPositions: afterRanks.filter((r) => positions.get(r.resultId) !== r.rankPosition).length });
    if (!apply) return;

    const latest = await tx.webbExamVersion.findFirstOrThrow({ where: { examSetId: setId }, orderBy: { revision: "desc" }, include: { parts: true } });
    if (latest.parentVersionId === sourceId && isDeepStrictEqual(latest.parts.find((p) => p.partId === partId)?.metadataSnapshot, settings)) {
      console.log("Correction already exists", latest.revision);
      return;
    }
    assert.equal(latest.id, sourceId, "Dev set has changed since the audit");
    const drafts = await tx.webbSystemSetting.count({ where: { OR: [
      { settingKey: { startsWith: `exam-part-draft:${setId}:` } }, { settingKey: { startsWith: `exam-part-draft-pdf:${setId}:` } },
    ] } });
    assert.equal(drafts, 0, "Unpublished edits exist on this set");
    // Use the same local maintenance identity as the project's catalog seed and record this operation separately.
    const actor = await tx.user.findFirstOrThrow({ where: { email: "demo-web-b@studyunith.local", isActive: true,
      webbAdminMemberships: { some: { isActive: true, role: { key: "super-admin", isActive: true } } } }, select: { id: true } });
    await tx.webbSystemSetting.create({ data: { settingKey: adminExamPartDraftKey(setId, partId), value: settings, updatedById: actor.id } });
    const next = await saveAndActivateExamSet({ examSetId: setId, partId, settings, expectedActiveVersionId: sourceId, draftPdfId: "" }, actor.id, tx);
    const parts = await tx.webbExamVersionPart.findMany({ where: { examVersionId: next.versionId } });
    assert.equal(parts.length, version.parts.length);
    for (const part of parts) {
      assert.deepEqual(part.metadataSnapshot, part.partId === partId ? settings : version.parts.find((p) => p.partId === part.partId)?.metadataSnapshot);
    }
    await tx.webbAuditLog.create({ data: { time: new Date().toISOString(), actor: actor.id,
      action: "DEV_TGAT1_REVISION_52_WEIGHT_CORRECTION", target: next.versionId } });
    console.log(next);
  }, { isolationLevel: "Serializable", timeout: 60000 });
}
run().catch((error) => { console.error(error.message); process.exitCode = 1; }).finally(() => db.$disconnect());
