import { randomUUID } from "node:crypto";
import type { Prisma } from "@prisma/client";
import { authorizeWebbAdmin } from "@/server/webb/permissions";
import { webbPrisma } from "@/server/webb/prisma";
import { hasWebbSameOrigin } from "@/server/webb/request-security";
import { adminExamPartDraftKey, adminExamPartSettingsKey, validateAdminExamPartCategories, validateAdminExamPartSettings, type AdminExamPartSettings } from "@/components/webb/admin/admin-exam-part-settings-contract";
import { computeExamVersionManifestHash, parseExamVersionManifest, restoreLegacyExamVersionPartCodes, validatePersistedQuestionBindings, verifyExamVersionManifestHash } from "@/components/webb/student/exam-version-contract";
import { appendDraftContentAuthor } from "@/server/webb/draft-content-authorship";
import { computePartAwareVersionContentHash, examPartSettingsDraftScope } from "@/server/webb/version-part-settings";

export const runtime = "nodejs";

type JsonRecord = Record<string, unknown>;
const record = (value: unknown): JsonRecord => value && typeof value === "object" && !Array.isArray(value) ? value as JsonRecord : {};
const rows = (value: unknown): JsonRecord[] => Array.isArray(value) ? value.map(record) : [];

async function refreshPartAwareDraftHashes(tx: Prisma.TransactionClient, examSetId: string, authorId: string) {
  const drafts = await tx.webbExamVersion.findMany({
    where: examPartSettingsDraftScope(examSetId),
    include: { questions: true, parts: { include: { answerSlots: true } }, answerKeyRevisions: true, scoringRevisions: true },
  });
  for (const version of drafts) {
    if (record(version.manifest).contentHashVersion !== 2) continue;
    const manifest = parseExamVersionManifest(restoreLegacyExamVersionPartCodes(version.manifest, version.parts));
    if (!manifest || manifest.manifestHash !== version.manifestHash || !await verifyExamVersionManifestHash(manifest) || !manifest.parts) {
      throw new Error("Part-aware Draft Manifest integrity verification failed");
    }
    const answerKey = version.answerKeyRevisions.find((revision) => revision.id === manifest.answerKeyRevisionId);
    const scoring = version.scoringRevisions.find((revision) => revision.id === manifest.scoringRevisionId);
    if (!answerKey || !scoring) throw new Error("Part-aware Draft Answer Key or Scoring is missing");
    const questions = manifest.questionMap.map((reference) => {
      const question = version.questions.find((item) => item.id === reference.questionId);
      if (!question || question.partId !== reference.partId) throw new Error("Part-aware Draft Questions do not match the Version");
      return { questionId: question.id, partId: question.partId, ordinal: reference.ordinal, content: question.content };
    });
    if (validatePersistedQuestionBindings(manifest.questionMap, version.questions, version.id, version.revision).length) {
      throw new Error("Part-aware Draft Question bindings are incomplete");
    }
    const contentHash = await computePartAwareVersionContentHash({
      requiredPartIds: manifest.parts.map((part) => part.partId),
      questions,
      answerEntries: rows(record(answerKey.answerKey).entries),
      scoringEntries: rows(record(scoring.rules).entries),
      ...(Array.isArray(scoring.dynamicRules) ? { tgat3Rules: scoring.dynamicRules } : {}),
      parts: version.parts,
    });
    if (contentHash === version.contentHash) continue;
    const manifestPayload = { ...manifest, contentHash };
    const manifestHash = await computeExamVersionManifestHash(manifestPayload);
    const updatedManifest = parseExamVersionManifest({ ...manifestPayload, manifestHash });
    if (!updatedManifest) throw new Error("Part-aware Draft Manifest could not be refreshed");
    await appendDraftContentAuthor(tx, version.id, authorId);
    await tx.webbExamVersion.update({ where: { id: version.id }, data: {
      manifest: updatedManifest as unknown as Prisma.InputJsonObject,
      manifestHash,
      contentHash,
    } });
  }
}

function parseIdentity(examSetId: unknown, partId: unknown) {
  return typeof examSetId === "string" && examSetId.trim() &&
    typeof partId === "string" && partId.trim()
    ? { examSetId: examSetId.trim(), partId: partId.trim() }
    : null;
}

export async function GET(request: Request) {
  const access = await authorizeWebbAdmin("catalog.read");
  if (!access.ok) return Response.json({ ok: false, error: access.error }, { status: access.status });
  const url = new URL(request.url);
  const identity = parseIdentity(url.searchParams.get("examSetId"), url.searchParams.get("partId"));
  if (!identity) return Response.json({ ok: false, error: "ระบุ Exam Set และ Part ให้ครบ" }, { status: 400 });

  try {
    const part = await webbPrisma.webbExamPart.findFirst({
      where: { id: identity.partId, examSetId: identity.examSetId },
      select: { id: true },
    });
    if (!part) return Response.json({ ok: false, error: "ไม่พบ Part ในชุดสอบนี้" }, { status: 404 });
    const draft = await webbPrisma.webbSystemSetting.findUnique({
      where: { settingKey: adminExamPartDraftKey(identity.examSetId, identity.partId) },
      select: { value: true },
    });
    const record = draft ?? await webbPrisma.webbSystemSetting.findUnique({
      where: { settingKey: adminExamPartSettingsKey(identity.examSetId, identity.partId) },
      select: { value: true },
    });
    if (!record) return Response.json({ ok: true, data: null }, { headers: { "Cache-Control": "private, no-store" } });
    const settings = validateAdminExamPartSettings(record.value);
    if (!settings) return Response.json({ ok: false, error: "ข้อมูลตั้งค่าพาร์ทในฐานข้อมูลไม่ถูกต้อง" }, { status: 500 });
    return Response.json({ ok: true, data: settings, isDraft: Boolean(draft) }, { headers: { "Cache-Control": "private, no-store" } });
  } catch {
    return Response.json({ ok: false, error: "อ่านการตั้งค่าพาร์ทจากฐานข้อมูล WebB ไม่สำเร็จ" }, { status: 503 });
  }
}

export async function PATCH(request: Request) {
  if (!hasWebbSameOrigin(request)) return Response.json({ ok: false, error: "Invalid request origin" }, { status: 403 });
  const access = await authorizeWebbAdmin("catalog.update");
  if (!access.ok) return Response.json({ ok: false, error: access.error }, { status: access.status });
  const body = await request.json().catch(() => null) as Record<string, unknown> | null;
  const identity = body && parseIdentity(body.examSetId, body.partId);

  if (identity && body && !("settings" in body)) {
    const categories = validateAdminExamPartCategories(body.categories);
    if (!categories) return Response.json({ ok: false, error: "รายการหมวดคะแนนไม่ถูกต้อง" }, { status: 400 });
    try {
      const saved = await webbPrisma.$transaction(async (tx) => {
        const part = await tx.webbExamPart.findFirst({
          where: { id: identity.partId, examSetId: identity.examSetId },
          select: { id: true },
        });
        if (!part) throw new Error("WEBB_EXAM_PART_NOT_FOUND");
        const draftKey = adminExamPartDraftKey(identity.examSetId, identity.partId);
        const draftRecord = await tx.webbSystemSetting.findUnique({ where: { settingKey: draftKey }, select: { value: true, id: true } });
        const settingKey = draftRecord ? draftKey : adminExamPartSettingsKey(identity.examSetId, identity.partId);
        const existing = draftRecord ?? await tx.webbSystemSetting.findUnique({ where: { settingKey }, select: { value: true, id: true } });
        const existingSettings = existing ? validateAdminExamPartSettings(existing.value) : null;
        if (existing && !existingSettings) throw new Error("WEBB_EXAM_PART_SETTINGS_INVALID");
        const settings: AdminExamPartSettings = {
          ...(existingSettings || {
            questionCount: 60,
            questionStart: 1,
            durationMinutes: 60,
            choiceCount: 4,
            scoreMaximum: 100,
            responseMode: "single" as const,
          }),
          categories,
        };
        const previousCategoryIds = new Set(existingSettings?.categories?.map((category) => category.id) || []);
        const nextCategoryIds = new Set(categories.map((category) => category.id));
        const removedCategoryIds = new Set([...previousCategoryIds].filter((id) => !nextCategoryIds.has(id)));
        if (removedCategoryIds.size) {
          if ((existingSettings?.answers || []).some((answer) => answer.categoryId && removedCategoryIds.has(answer.categoryId))) {
            throw new Error("WEBB_SCORE_CATEGORY_IN_USE");
          }
          const draftVersions = await tx.webbExamVersion.findMany({
            where: examPartSettingsDraftScope(identity.examSetId),
            select: { id: true, scoringRevisionId: true },
          });
          const revisionIds = draftVersions.flatMap((version) => version.scoringRevisionId ? [version.scoringRevisionId] : []);
          if (revisionIds.length) {
            const draftQuestionRows = await tx.webbExamQuestion.findMany({
              where: { partId: identity.partId, examVersionId: { in: draftVersions.map((version) => version.id) } },
              select: { id: true },
            });
            const draftQuestionIds = new Set(draftQuestionRows.map((question) => question.id));
            const revisions = await tx.webbScoringRevision.findMany({ where: { id: { in: revisionIds } }, select: { rules: true } });
            const referencesRemovedCategory = revisions.some((revision) => {
              const rules = revision.rules && typeof revision.rules === "object" && !Array.isArray(revision.rules)
                ? revision.rules as Record<string, unknown>
                : {};
              return Array.isArray(rules.entries) && rules.entries.some((entry) => {
                if (!entry || typeof entry !== "object" || Array.isArray(entry)) return false;
                const scoringEntry = entry as Record<string, unknown>;
                return typeof scoringEntry.questionId === "string" && draftQuestionIds.has(scoringEntry.questionId) &&
                  typeof scoringEntry.categoryId === "string" && removedCategoryIds.has(scoringEntry.categoryId);
              });
            });
            if (referencesRemovedCategory) throw new Error("WEBB_SCORE_CATEGORY_IN_USE");
          }
        }
        const record = await tx.webbSystemSetting.upsert({
          where: { settingKey },
          create: { settingKey, value: settings, updatedById: access.userId },
          update: { value: settings, updatedById: access.userId },
          select: { value: true, id: true },
        });
        const draftParts = draftRecord ? [] : await tx.webbExamVersionPart.findMany({
          where: { partId: identity.partId, examVersion: examPartSettingsDraftScope(identity.examSetId) },
          select: { id: true, metadataSnapshot: true },
        });
        await Promise.all(draftParts.map((draftPart) => {
          const snapshot = draftPart.metadataSnapshot && typeof draftPart.metadataSnapshot === "object" && !Array.isArray(draftPart.metadataSnapshot)
            ? draftPart.metadataSnapshot as Record<string, unknown>
            : {};
          return tx.webbExamVersionPart.update({
            where: { id: draftPart.id },
            data: { metadataSnapshot: { ...snapshot, categories } as Prisma.InputJsonValue },
          });
        }));
        if (!draftRecord) await refreshPartAwareDraftHashes(tx, identity.examSetId, access.userId);
        await tx.webbAuditLog.create({ data: {
          time: new Date().toISOString(),
          actor: access.userId,
          action: "Updated WebB exam-part score categories",
          target: record.id,
        } });
        return record;
      }, { isolationLevel: "Serializable" });
      return Response.json({ ok: true, data: validateAdminExamPartSettings(saved.value) });
    } catch (error) {
      if (error instanceof Error && error.message === "WEBB_EXAM_PART_NOT_FOUND") {
        return Response.json({ ok: false, error: "ไม่พบ Part ในชุดสอบนี้" }, { status: 404 });
      }
      if (error instanceof Error && error.message === "WEBB_EXAM_PART_SETTINGS_INVALID") {
        return Response.json({ ok: false, error: "ข้อมูลตั้งค่าพาร์ทในฐานข้อมูลไม่ถูกต้อง" }, { status: 500 });
      }
      if (error instanceof Error && error.message === "WEBB_SCORE_CATEGORY_IN_USE") {
        return Response.json({ ok: false, error: "ลบหมวดคะแนนไม่ได้ เพราะยังมีเฉลยหรือ Draft Scoring ใช้งานอยู่ กรุณาย้ายข้อไปหมวดอื่นก่อน" }, { status: 409 });
      }
      return Response.json({ ok: false, error: "บันทึกหมวดคะแนนไม่สำเร็จ" }, { status: 503 });
    }
  }

  const settings = body && validateAdminExamPartSettings(body.settings);
  if (!identity || !settings) {
    return Response.json({ ok: false, error: "กรอกจำนวนข้อ เวลา ตัวเลือก คะแนน และรูปแบบคำตอบให้ถูกต้อง" }, { status: 400 });
  }

  try {
    const saved = await webbPrisma.$transaction(async (tx) => {
      const part = await tx.webbExamPart.findFirst({
        where: { id: identity.partId, examSetId: identity.examSetId },
        select: { id: true },
      });
      if (!part) throw new Error("WEBB_EXAM_PART_NOT_FOUND");
      const record = await tx.webbSystemSetting.upsert({
        where: { settingKey: adminExamPartSettingsKey(identity.examSetId, identity.partId) },
        create: {
          settingKey: adminExamPartSettingsKey(identity.examSetId, identity.partId),
          value: settings,
          updatedById: access.userId,
        },
        update: { value: settings, updatedById: access.userId },
        select: { value: true, id: true },
      });
      await tx.webbExamVersionPart.updateMany({
        where: {
          partId: identity.partId,
          examVersion: examPartSettingsDraftScope(identity.examSetId),
        },
        data: {
          metadataSnapshot: settings as unknown as Prisma.InputJsonValue,
        },
      });
      const matchingVersions = await tx.webbExamVersion.findMany({
        where: examPartSettingsDraftScope(identity.examSetId),
        select: { id: true },
      });
      for (const targetVer of matchingVersions) {
        const partExists = await tx.webbExamVersionPart.findFirst({
          where: { examVersionId: targetVer.id, partId: identity.partId, contentMode: "PDF" },
          select: { id: true },
        });
        if (partExists) {
          await tx.webbExamAnswerSlot.deleteMany({
            where: { examVersionId: targetVer.id, partId: identity.partId },
          });
          if (settings.answers?.length) await tx.webbExamAnswerSlot.createMany({
            data: settings.answers.map((ans, idx) => ({
              id: randomUUID(),
              examVersionId: targetVer.id,
              partId: identity.partId,
              slotKey: `${identity.partId}:slot-${idx + 1}`,
              ordinal: idx + 1,
              responseType: ans.type || settings.responseMode || "single",
            })),
          });
        }
      }
      await refreshPartAwareDraftHashes(tx, identity.examSetId, access.userId);
      await tx.webbAuditLog.create({ data: {
        time: new Date().toISOString(),
        actor: access.userId,
        action: "Updated WebB exam-part settings",
        target: record.id,
      } });
      return record;
    }, { isolationLevel: "Serializable" });
    return Response.json({ ok: true, data: validateAdminExamPartSettings(saved.value) });
  } catch (error) {
    if (error instanceof Error && error.message === "WEBB_EXAM_PART_NOT_FOUND") {
      return Response.json({ ok: false, error: "ไม่พบ Part ในชุดสอบนี้" }, { status: 404 });
    }
    return Response.json({ ok: false, error: "บันทึกการตั้งค่าพาร์ทไม่สำเร็จ" }, { status: 503 });
  }
}
