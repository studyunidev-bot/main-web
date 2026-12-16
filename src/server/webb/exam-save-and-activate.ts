import { randomUUID } from "node:crypto";
import type { Prisma } from "@prisma/client";
import { adminExamPartDraftKey, adminExamPartSettingsKey, describeCategoryScoringIssue, resolveStandardTgat1Settings, validateAdminExamPartSettings, type AdminExamPartSettings } from "@/components/webb/admin/admin-exam-part-settings-contract";
import { computeExamVersionManifestHash, parseExamVersionManifest, restoreLegacyExamVersionPartCodes, verifyExamVersionManifestHash, type ExamArtifactRef } from "@/components/webb/student/exam-version-contract";
import { draftExamPdfKey, parseDraftExamPdf } from "@/server/webb/exam-draft-pdf";
import { createDevelopmentExamArtifactStorage } from "@/server/webb/artifact-storage";
import { buildExamSaveSnapshot, chooseSavePdfCandidate } from "@/server/webb/exam-save-snapshot";
import { webbPrisma } from "@/server/webb/prisma";
import { computePartAwareVersionContentHash } from "@/server/webb/version-part-settings";
import { versionReady } from "@/server/webb/catalog-service";
import { offerUsesExamSetParts, resolveOfferPartIds, selectSaveBindings, selectSavePartScope } from "@/server/webb/exam-set-binding-parts";
import { selectContentSaveBindings } from "@/server/webb/primary-set-offer";
import { activatePublishedExamSetForCatalog } from "@/server/webb/exam-set-publication";
import { selectSolutionsForNewVersion } from "@/server/webb/solution-carry-forward";

type SaveInput = {
  examSetId: string;
  partId: string;
  settings: AdminExamPartSettings;
  expectedActiveVersionId: string;
  draftPdfId: string;
};

type Candidate = { ref: ExamArtifactRef; byteLength: bigint };

const historicalOfferVersion = {
  select: { examSetId: true, status: true, manifestHash: true, parts: { select: { partId: true } } },
} satisfies Prisma.WebbExamVersionDefaultArgs;

function sameMembers(left: readonly string[], right: readonly string[]) {
  return left.length === right.length && new Set(left).size === left.length && right.every((id) => left.includes(id));
}

function fail(message: string): never { throw new Error(message); }

export class TrialDraftIncompleteError extends Error {}

/** All database mutations share a serializable transaction. */
export async function saveAndActivateExamSet(input: SaveInput, actorId: string, transaction?: Prisma.TransactionClient) {
  const settings = validateAdminExamPartSettings(input.settings);
  if (!settings) fail("การตั้งค่าพาร์ทไม่ถูกต้อง");
  const storage = createDevelopmentExamArtifactStorage();
  const execute = async (tx: Prisma.TransactionClient) => {
    const examSet = await tx.webbExamSet.findUnique({ where: { id: input.examSetId }, include: { parts: { orderBy: { position: "asc" } } } });
    if (!examSet || !examSet.parts.some((part) => part.id === input.partId)) fail("ไม่พบพาร์ทในชุดสอบนี้");
    const draftPdf = await tx.webbSystemSetting.findUnique({
      where: { settingKey: draftExamPdfKey(input.examSetId, input.partId) }, select: { value: true },
    });
    const savedPdf = parseDraftExamPdf(draftPdf?.value, input.partId);
    if (draftPdf && !savedPdf) fail("ข้อมูล PDF ฉบับร่างไม่ถูกต้อง กรุณาเลือกไฟล์ใหม่");
    if ((savedPdf?.ref.id ?? "") !== input.draftPdfId) fail("PDF เปลี่ยนไประหว่างบันทึก กรุณาโหลดหน้าใหม่");

    const allBindings = await tx.webbOfferSet.findMany({
      where: { examSetId: input.examSetId, offer: { status: { not: "RETIRED" } } },
      include: { offer: { select: { status: true, requiredParts: true, _count: { select: { examSets: true } }, product: { select: { id: true, isTrial: true } } } } },
    });
    const relevantBindings = allBindings.filter((row) => offerUsesExamSetParts(row.offer.requiredParts, examSet.parts));
    const trialOnly = relevantBindings.length > 0 && relevantBindings.every((row) => row.offer.product.isTrial);
    const bindings = trialOnly ? selectSaveBindings(relevantBindings) : selectContentSaveBindings(allBindings, examSet.parts).bindings;
    if (!bindings.length) fail(trialOnly ? "ไม่พบแพ็กเกจชุดทดลองที่ผูกกับชุดสอบนี้" : "ไม่พบแพ็กเกจรวมหลักของชุดสอบ");
    const allVersions = await tx.webbExamVersion.findMany({
      where: { examSetId: input.examSetId },
      orderBy: { revision: "desc" },
      include: {
        artifacts: true,
        questions: true,
        answerKeyRevisions: true,
        scoringRevisions: true,
        parts: { select: { id: true, partId: true, partCodeSnapshot: true, contentMode: true, metadataSnapshot: true } },
      },
    });
    const current = input.expectedActiveVersionId
      ? allVersions.find((version) => version.id === input.expectedActiveVersionId) || null
      : null;
    if (trialOnly) {
      const latestTrialVersion = allVersions.find((version) => version.status === "DRAFT" || version.status === "PUBLISHED");
      if ((latestTrialVersion?.id ?? "") !== input.expectedActiveVersionId) {
        fail("Version ที่ใช้งานเปลี่ยนไปแล้ว กรุณาโหลดหน้าใหม่");
      }
    } else {
      const boundIds = [...new Set(bindings.map((row) => row.examVersionId))];
      const firstVersionForSet = !input.expectedActiveVersionId && allVersions.length === 0 &&
        bindings.every((row) => row.examVersionId === null && row.versionBindingStatus === "LEGACY_UNKNOWN");
      if (!firstVersionForSet && (boundIds.length !== 1 || boundIds[0] !== input.expectedActiveVersionId ||
        bindings.some((row) => row.versionBindingStatus !== "KNOWN"))) fail("Version ที่ใช้งานเปลี่ยนไปแล้ว กรุณาโหลดหน้าใหม่");
      if (!firstVersionForSet && (!current || current.status !== "PUBLISHED" || current.examSetId !== input.examSetId)) {
        fail("ไม่พบ Published Version ที่ถูกผูกกับชุดสอบนี้");
      }
    }
    const currentManifest = current
      ? parseExamVersionManifest(restoreLegacyExamVersionPartCodes(current.manifest, current.parts))
      : null;
    // Older Trial manifests did not include the separate content hash stored in the Version row.
    const legacyTrialManifest = trialOnly && currentManifest &&
      currentManifest.contentHash === undefined && currentManifest.contentHashVersion === undefined &&
      currentManifest.activationMode === undefined;
    if (current) {
      const expectedManifestStatus = current.status === "PUBLISHED" ? "published" : "draft";
      if (!currentManifest || currentManifest.status !== expectedManifestStatus ||
        currentManifest.examVersionId !== current.id || currentManifest.examSetId !== input.examSetId ||
        (!legacyTrialManifest && (currentManifest.contentHash ?? "") !== current.contentHash) ||
        currentManifest.manifestHash !== current.manifestHash ||
        !await verifyExamVersionManifestHash(currentManifest)) fail("Published Version เดิมตรวจสอบ hash ไม่ผ่าน");
    }
    // Real-exam save currently publishes PDF-authored sets. Trial sets may switch from Structured to PDF
    // or retain existing Structured parts across saves by creating a new Version.
    const saveParts = trialOnly
      ? selectSavePartScope(examSet.parts, currentManifest?.parts?.map((part) => part.partId) || [], input.partId)
      : examSet.parts;
    const savedDrafts = await Promise.all(saveParts.map(async (part) => {
      const keys = [adminExamPartDraftKey(input.examSetId, part.id), draftExamPdfKey(input.examSetId, part.id)];
      const rows = await tx.webbSystemSetting.findMany({
        where: { settingKey: { in: keys } }, select: { settingKey: true, value: true },
      });
      const pdfRow = rows.find((row) => row.settingKey === keys[1]);
      const pdf = parseDraftExamPdf(pdfRow?.value, part.id);
      if (pdfRow && !pdf) fail(`${part.title}: ข้อมูล PDF ฉบับร่างไม่ถูกต้อง`);
      return { partId: part.id, keys, settings: rows.find((row) => row.settingKey === keys[0]), pdf };
    }));
    const draftsByPart = new Map(savedDrafts.map((draft) => [draft.partId, draft]));

    // The first empty Trial Version has no applied content to preserve. Its
    // parts can be authored in separate saves before the first complete snapshot.
    const initialTrialDraft = trialOnly && current?.status === "DRAFT" && current.revision === 1 &&
      current.artifacts.length === 0 && current.parts.every((part) => part.metadataSnapshot === null);
    const useSavedPartDrafts = !trialOnly || initialTrialDraft;
    const requiredPartIds = saveParts.map((part) => part.id);
    if (!trialOnly && current && currentManifest?.parts?.some((part) => part.contentMode !== "pdf")) {
      fail("ชุดสอบนี้มี Structured Part หรือ Part ไม่ครบ จึงยังใช้ Save แบบทั้งชุดไม่ได้");
    }

    const partContentModes = new Map<string, "PDF" | "STRUCTURED">(saveParts.map((part) => {
      if (trialOnly) {
        if (part.id === input.partId && savedPdf) return [part.id, "PDF"];
        const existingPart = current?.parts.find((item) => item.partId === part.id);
        if (existingPart?.contentMode === "STRUCTURED") return [part.id, "STRUCTURED"];
      }
      return [part.id, "PDF"];
    }));

    const candidates = new Map<string, Candidate[]>();
    // Reuse only the selected current Version's PDFs. Older Draft PDFs may belong
    // to another authoring pass and must never be selected implicitly.
    const sourceVersions = current ? allVersions.filter((version) => version.id === current.id) : [];
    for (const version of sourceVersions) {
      for (const artifact of version.artifacts) {
        if (!artifact.partId || !requiredPartIds.includes(artifact.partId)) continue;
        if (partContentModes.get(artifact.partId) !== "PDF") continue;
        const ref: ExamArtifactRef = { id: artifact.artifactId, partId: artifact.partId,
          objectKey: artifact.objectKey, objectVersion: artifact.objectVersion, sha256: artifact.sha256 };
        if (legacyTrialManifest && !currentManifest.artifacts.some((entry) =>
          entry.partId === ref.partId && entry.id === ref.id && entry.objectKey === ref.objectKey &&
          entry.objectVersion === ref.objectVersion && entry.sha256 === ref.sha256)) continue;
        const currentPartCandidates = candidates.get(artifact.partId) || [];
        if (!currentPartCandidates.some((item) => item.ref.sha256 === ref.sha256)) currentPartCandidates.push({ ref, byteLength: artifact.byteLength });
        candidates.set(artifact.partId, currentPartCandidates);
      }
    }
    const selected = new Map<string, Candidate>();
    for (const part of saveParts) {
      if (partContentModes.get(part.id) !== "PDF") continue;
      const savedPdfForPart = part.id === input.partId || useSavedPartDrafts ? draftsByPart.get(part.id)?.pdf : null;
      if (savedPdfForPart) {
        selected.set(part.id, { ref: savedPdfForPart.ref, byteLength: BigInt(savedPdfForPart.byteLength) });
        continue;
      }
      const options = candidates.get(part.id) || [];
      const choice = chooseSavePdfCandidate(options.map((candidate) => ({ ...candidate, sha256: candidate.ref.sha256 })));
      if (!choice && (!trialOnly || options.length || currentManifest?.artifacts.some((artifact) => artifact.partId === part.id))) fail(`${part.title}: ${options.length ? "มี PDF หลายไฟล์ กรุณาเลือกไฟล์ที่ถูกต้องและบันทึกอีกครั้ง" : "ยังไม่มี PDF กรุณาอัปโหลดก่อนบันทึก"}`);
      if (choice) selected.set(part.id, choice);
    }
    const verified = await Promise.all(saveParts.map(async (part) => {
      const candidate = selected.get(part.id);
      if (!candidate) return { partId: part.id, artifactId: "", verified: false };
      const file = await storage.readForPublication(candidate.ref);
      if (!file || BigInt(file.size) !== candidate.byteLength) fail(`${part.title}: เปิด PDF ที่บันทึกไว้ไม่ได้ กรุณาตรวจสอบไฟล์`);
      return { partId: part.id, artifactId: candidate.ref.id, verified: true };
    }));
    const partSettings = await Promise.all(saveParts.map(async (part) => {
      const draft = part.id === input.partId || useSavedPartDrafts ? draftsByPart.get(part.id)?.settings : undefined;
      const publishedSnapshot = part.id !== input.partId
        ? current?.parts.find((item) => item.partId === part.id)?.metadataSnapshot
        : undefined;
      const active = !draft && !publishedSnapshot
        ? await tx.webbSystemSetting.findUnique({ where: { settingKey: adminExamPartSettingsKey(input.examSetId, part.id) }, select: { value: true } })
        : null;
      let saved = validateAdminExamPartSettings(draft?.value ?? publishedSnapshot ?? active?.value) ?? (part.id === input.partId && !draft ? settings : null);
      if (part.id === input.partId && draft && JSON.stringify(saved) !== JSON.stringify(settings)) fail("ข้อมูลพาร์ทเปลี่ยนไประหว่างบันทึก กรุณาโหลดหน้าใหม่");
      if (!saved && initialTrialDraft) throw new TrialDraftIncompleteError(`${part.title}: ยังไม่มีการตั้งค่าพาร์ทที่สมบูรณ์`);
      if (!saved) fail(`${part.title}: ยังไม่มีการตั้งค่าพาร์ทที่สมบูรณ์`);
      // Older editors omit the profile. Only an explicitly selected profile can replace it.
      if (saved.scoringProfile === undefined) {
        const previous = validateAdminExamPartSettings(current?.parts.find((item) => item.partId === part.id)?.metadataSnapshot);
        if (previous?.scoringProfile) saved.scoringProfile = previous.scoringProfile;
      }
      const mode = partContentModes.get(part.id) ?? "PDF";
      if (mode === "PDF") saved = resolveStandardTgat1Settings(saved, part.code, part.title) ?? saved;
      const categoryIssue = describeCategoryScoringIssue(saved);
      if (categoryIssue) fail(`${part.title}: ${categoryIssue}`);
      const slots = mode === "PDF"
        ? Array.from({ length: trialOnly ? saved!.questionCount : saved!.answers?.length ?? 0 }, (_, index) => ({
            slotKey: `${part.id}:slot-${index + 1}`, ordinal: index + 1, responseType: saved!.answers?.[index]?.type || saved!.responseMode,
          }))
        : [];
      return { part, mode, settings: saved!, slots };
    }));

    const structuredPartIds = new Set(saveParts.filter((part) => partContentModes.get(part.id) === "STRUCTURED").map((part) => part.id));
    const currentQuestionsById = new Map((current?.questions ?? []).map((q) => [q.id, q]));
    const currentQuestionMap = (currentManifest?.questionMap ?? []).filter((ref) => structuredPartIds.has(ref.partId));
    const clonedQuestions = currentQuestionMap.flatMap((ref) => {
      const row = currentQuestionsById.get(ref.questionId);
      if (!row || row.partId !== ref.partId) return [];
      return [{ oldId: row.id, id: randomUUID(), partId: row.partId, ordinal: ref.ordinal, content: row.content }];
    });
    const questionIdMap = new Map(clonedQuestions.map((q) => [q.oldId, q.id]));
    const currentAnswerRevision = current?.answerKeyRevisions.find((row) => row.id === currentManifest?.answerKeyRevisionId);
    const currentScoringRevision = current?.scoringRevisions.find((row) => row.id === currentManifest?.scoringRevisionId);
    const rawAnswerEntries = currentAnswerRevision && typeof currentAnswerRevision.answerKey === "object" && currentAnswerRevision.answerKey && !Array.isArray(currentAnswerRevision.answerKey) && Array.isArray((currentAnswerRevision.answerKey as Record<string, unknown>).entries)
      ? ((currentAnswerRevision.answerKey as Record<string, unknown>).entries as Array<Record<string, unknown>>)
      : [];
    const rawScoringEntries = currentScoringRevision && typeof currentScoringRevision.rules === "object" && currentScoringRevision.rules && !Array.isArray(currentScoringRevision.rules) && Array.isArray((currentScoringRevision.rules as Record<string, unknown>).entries)
      ? ((currentScoringRevision.rules as Record<string, unknown>).entries as Array<Record<string, unknown>>)
      : [];
    const clonedAnswerEntries = rawAnswerEntries.flatMap((entry) => {
      const nextId = typeof entry.questionId === "string" ? questionIdMap.get(entry.questionId) : undefined;
      return nextId ? [{ ...entry, questionId: nextId }] : [];
    });
    const clonedScoringEntries = rawScoringEntries.flatMap((entry) => {
      const nextId = typeof entry.questionId === "string" ? questionIdMap.get(entry.questionId) : undefined;
      return nextId ? [{ ...entry, questionId: nextId }] : [];
    });
    const clonedTgat3Rules = structuredPartIds.size > 0 && Array.isArray(currentScoringRevision?.dynamicRules)
      ? currentScoringRevision.dynamicRules
      : [];

    const snapshot = buildExamSaveSnapshot({
      requiredPartIds,
      partSettings: partSettings.map(({ part, mode, settings, slots }) => ({ partId: part.id, contentMode: mode, settings, slots })),
      artifacts: verified,
      structuredQuestions: clonedQuestions.map((q) => ({ partId: q.partId, ordinal: q.ordinal, content: q.content })),
    });
    if (!trialOnly && !snapshot.ready) {
      const answerCountMismatch = snapshot.issues.find((issue) => issue.code === "pdf-answer-count-mismatch");
      if (answerCountMismatch) {
        const part = examSet.parts.find((row) => row.id === answerCountMismatch.partId);
        const settings = partSettings.find((row) => row.part.id === answerCountMismatch.partId)?.settings;
        fail(`${part?.title || answerCountMismatch.partId}: ตั้งไว้ ${settings?.questionCount ?? 0} ข้อ แต่มีเฉลย ${settings?.answers?.length ?? 0} ข้อ กรุณากรอกเฉลยให้ครบก่อนบันทึก`);
      }
      fail(snapshot.issues.map((issue) => `${issue.partId}: ${issue.code}`).join(", "));
    }

    const id = randomUUID();
    const revision = Math.max(...allVersions.map((version) => version.revision), 0) + 1;
    const publishedAt = new Date();
    const versionParts = partSettings.map(({ part, mode, settings, slots }) => ({
      id: randomUUID(), partId: part.id, partCodeSnapshot: part.code, titleSnapshot: part.title,
      position: part.position, contentMode: mode, metadataSnapshot: settings, answerSlots: slots,
    }));
    const contentHash = await computePartAwareVersionContentHash({
      requiredPartIds,
      questions: clonedQuestions.map((q) => ({ questionId: q.id, partId: q.partId, ordinal: q.ordinal, content: q.content })),
      answerEntries: clonedAnswerEntries,
      scoringEntries: clonedScoringEntries,
      tgat3Rules: clonedTgat3Rules,
      parts: versionParts,
    });
    const promotePartSettings = async () => {
      for (const savedPart of partSettings) {
        const draft = draftsByPart.get(savedPart.part.id);
        if (savedPart.part.id !== input.partId && (!useSavedPartDrafts || !draft?.settings)) continue;
        const key = adminExamPartSettingsKey(input.examSetId, savedPart.part.id);
        await tx.webbSystemSetting.upsert({ where: { settingKey: key },
          create: { settingKey: key, value: savedPart.settings, updatedById: actorId },
          update: { value: savedPart.settings, updatedById: actorId } });
      }
      const promotedKeys = savedDrafts.filter((draft) => useSavedPartDrafts || draft.partId === input.partId).flatMap((draft) => draft.keys);
      await tx.webbSystemSetting.deleteMany({ where: { settingKey: { in: promotedKeys } } });
    };
    const sameContentModes = versionParts.every((part) =>
      currentManifest?.parts?.find((mp) => mp.partId === part.partId)?.contentMode === part.contentMode.toLowerCase(),
    );
    if (current && currentManifest?.activationMode === "admin-save" && Boolean(current.contentHash) && contentHash === current.contentHash &&
      sameContentModes &&
      current.durationMinutesSnapshot === examSet.durationMinutes &&
      saveParts.every((part) => selected.has(part.id)
        ? currentManifest.artifacts.some((artifact) => artifact.partId === part.id && artifact.sha256 === selected.get(part.id)?.ref.sha256)
        : !currentManifest.artifacts.some((artifact) => artifact.partId === part.id))) {
      if (!trialOnly) {
        const publishedCurrent = await tx.webbExamVersion.findUnique({
          where: { id: current.id },
          include: { publishedAnswerKeyRevision: true, publishedScoringRevision: true,
            parts: { include: { answerSlots: true } }, questions: true, reviews: true, artifacts: true },
        });
        if (!publishedCurrent || !await versionReady(publishedCurrent, requiredPartIds)) {
          fail("Version ที่บันทึกไว้ยังไม่พร้อมให้ผู้เรียนใช้งาน");
        }
        await activatePublishedExamSetForCatalog(tx, input.examSetId,
          bindings.map((row) => row.offer.product.id), actorId);
      } else {
        await tx.webbOfferSet.updateMany({
          where: { examSetId: input.examSetId, offerId: { in: bindings.map((row) => row.offerId) } },
          data: { examVersionId: current.id, versionBindingStatus: "KNOWN" },
        });
      }
      await promotePartSettings();
      return { versionId: current.id, revision: current.revision,
        counts: Object.fromEntries(partSettings.map(({ part, settings }) => [part.code, settings.questionCount])) };
    }
    const manifestPayload = {
      schemaVersion: 1 as const, canonicalizationAlgorithm: "WEBB-CJSON-1" as const,
      examVersionId: id, examSetId: input.examSetId, versionLabel: `Revision ${revision}`,
      status: trialOnly ? "draft" as const : "published" as const,
      ...(trialOnly ? {} : { publishedAt: publishedAt.toISOString() }),
      activationMode: "admin-save" as const, contentHashVersion: 2 as const,
      artifacts: saveParts.flatMap((part) => selected.has(part.id) ? [selected.get(part.id)!.ref] : []),
      questionMap: clonedQuestions.map((q) => ({ partId: q.partId, questionId: q.id, ordinal: q.ordinal })),
      parts: versionParts.map((part) => ({ partId: part.partId, partCode: part.partCodeSnapshot,
        title: part.titleSnapshot, ordinal: part.position, contentMode: part.contentMode === "STRUCTURED" ? "structured" as const : "pdf" as const })),
      answerKeyRevisionId: `key:${id}`, scoringRevisionId: `scoring:${id}`, reviewManifestId: `review:${id}`, contentHash,
    };
    const manifestHash = await computeExamVersionManifestHash(manifestPayload);
    const manifest = parseExamVersionManifest({ ...manifestPayload, manifestHash });
    if (!manifest || !await verifyExamVersionManifestHash(manifest)) fail("Manifest ของ Version ใหม่ไม่ถูกต้อง");

    await promotePartSettings();
    await tx.webbExamVersion.create({ data: {
      id, examSetId: input.examSetId, revision, parentVersionId: current?.id ?? null, status: "DRAFT",
      manifest: manifest as unknown as Prisma.InputJsonObject, manifestHash, contentHash,
      contentAuthorIds: [actorId], canonicalization: "WEBB-CJSON-1",
      durationMinutesSnapshot: examSet.durationMinutes,
    } });
    await tx.webbExamVersionPart.createMany({ data: versionParts.map((part) => ({
      id: part.id, examVersionId: id, partId: part.partId, partCodeSnapshot: part.partCodeSnapshot,
      titleSnapshot: part.titleSnapshot, position: part.position, contentMode: part.contentMode,
      metadataSnapshot: part.metadataSnapshot as Prisma.InputJsonObject,
    })) });
    const allSlots = versionParts.flatMap((part) => part.answerSlots.map((slot) => ({
      id: randomUUID(), examVersionId: id, partId: part.partId, ...slot,
    })));
    if (allSlots.length) {
      await tx.webbExamAnswerSlot.createMany({ data: allSlots });
    }
    if (clonedQuestions.length) {
      const versionPartByPartId = new Map(versionParts.map((vp) => [vp.partId, vp.id]));
      await tx.webbExamQuestion.createMany({ data: clonedQuestions.map((q) => ({
        id: q.id,
        examVersionId: id,
        partId: q.partId,
        versionPartId: versionPartByPartId.get(q.partId) ?? null,
        questionKey: `${q.partId}:${q.ordinal}`,
        revision,
        content: q.content as Prisma.InputJsonValue,
      })) });
    }
    await tx.webbExamVersionArtifact.createMany({ data: versionParts.flatMap((part) => {
      const candidate = selected.get(part.partId);
      if (!candidate) return [];
      return [{ examVersionId: id, artifactId: candidate.ref.id, partId: part.partId,
        versionPartId: part.id, objectKey: candidate.ref.objectKey, objectVersion: candidate.ref.objectVersion,
        sha256: candidate.ref.sha256, byteLength: candidate.byteLength, mediaType: "application/pdf" }];
    }) });
    const answerKey = { entries: clonedAnswerEntries } as Prisma.InputJsonObject;
    const scoringRules = { entries: clonedScoringEntries } as Prisma.InputJsonObject;
    await tx.webbAnswerKeyRevision.create({ data: { id: `key:${id}`, examVersionId: id, revision,
      answerKey, contentHash: await computeExamVersionManifestHash(answerKey) } });
    await tx.webbScoringRevision.create({ data: { id: `scoring:${id}`, examVersionId: id, revision,
      rules: scoringRules, dynamicRules: clonedTgat3Rules as Prisma.InputJsonValue[],
      contentHash: await computeExamVersionManifestHash({ rules: scoringRules, dynamicRules: clonedTgat3Rules }) } });
    await tx.webbExamVersion.update({ where: { id }, data: {
      answerKeyRevisionId: `key:${id}`, scoringRevisionId: `scoring:${id}`,
      ...(trialOnly ? {} : { status: "PUBLISHED" as const, publishedAt }),
    } });
    if (current) {
      const existingSolutions = await tx.webbExamSolution.findMany({ where: { examVersionId: current.id, status: "RELEASED" } });
      const solutions = selectSolutionsForNewVersion(existingSolutions, current.manifestHash, requiredPartIds);
      if (solutions.length) await tx.webbExamSolution.createMany({ data: solutions.map((solution) => ({
        id: randomUUID(), examVersionId: id, manifestHash, scopeKey: solution.scopeKey, partId: solution.partId,
        content: solution.content as Prisma.InputJsonValue, contentHash: solution.contentHash, status: "RELEASED" as const,
        createdById: actorId, releasedById: actorId, releasedAt: publishedAt,
      })) });
    }
    const published = await tx.webbExamVersion.findUniqueOrThrow({ where: { id }, include: {
      publishedAnswerKeyRevision: true, publishedScoringRevision: true,
      parts: { include: { answerSlots: true } }, questions: true, reviews: true, artifacts: true,
    } });
    if (!trialOnly && !await versionReady(published, requiredPartIds)) fail("Version ใหม่ยังไม่พร้อมใช้งานฝั่งนักเรียน");
    for (const binding of bindings) {
      const previousParts = resolveOfferPartIds(binding.offer.requiredParts, examSet.parts);
      if (sameMembers(previousParts, requiredPartIds)) continue;
      const previousPartIds = new Set(previousParts);
      const [uses, purchases, items] = await Promise.all([
        tx.webbOfferSet.count({ where: { offerId: binding.offerId } }),
        tx.webbPurchase.findMany({ where: { offerId: binding.offerId },
          select: { examSetId: true, manifestHash: true, versionBindingStatus: true, examVersion: historicalOfferVersion } }),
        tx.webbOrderItem.findMany({ where: { offerId: binding.offerId },
          select: { examSetId: true, manifestHash: true, examVersion: historicalOfferVersion } }),
      ]);
      const history = [...purchases, ...items];
      if (uses !== 1 || (history.length > 0 && previousParts.some((partId) => !requiredPartIds.includes(partId))) ||
        purchases.some((row) => row.versionBindingStatus !== "KNOWN") || history.some((row) => {
          const version = row.examVersion;
          return !version || row.examSetId !== input.examSetId || version.examSetId !== row.examSetId ||
            version.status !== "PUBLISHED" || !row.manifestHash || row.manifestHash !== version.manifestHash ||
            !version.parts.length || version.parts.some((part) => !previousPartIds.has(part.partId));
        })) {
        fail("ไม่สามารถเปลี่ยนพาร์ทของแพ็กเกจได้ เพราะรายการซื้อเดิมมี Version ที่ตรวจสอบไม่ตรงกัน");
      }
      await tx.webbOffer.update({ where: { id: binding.offerId }, data: { requiredParts: requiredPartIds } });
    }
    const changed = trialOnly
      ? await tx.webbOfferSet.updateMany({
          where: { examSetId: input.examSetId, offerId: { in: bindings.map((row) => row.offerId) } },
          data: { examVersionId: id, versionBindingStatus: "KNOWN" },
        })
      : await tx.webbOfferSet.updateMany({
          where: {
            examSetId: input.examSetId,
            offerId: { in: bindings.map((row) => row.offerId) },
            examVersionId: current?.id ?? null,
            versionBindingStatus: current ? "KNOWN" : "LEGACY_UNKNOWN",
          },
          data: { examVersionId: id, versionBindingStatus: "KNOWN" },
        });
    if (changed.count !== bindings.length) fail("Offer เปลี่ยนไประหว่างบันทึก กรุณาลองใหม่");
    if (!trialOnly) {
      await activatePublishedExamSetForCatalog(tx, input.examSetId,
        bindings.map((row) => row.offer.product.id), actorId);
    }
    await tx.webbAuditLog.create({ data: { time: publishedAt.toISOString(), actor: actorId,
      action: trialOnly ? "WEBB_TRIAL_EXAM_CONTENT_UPDATED" : "WEBB_EXAM_VERSION_ADMIN_SAVE_ACTIVATED", target: id } });
    return { versionId: id, revision, counts: Object.fromEntries(partSettings.map(({ part, settings }) => [part.code, settings.questionCount])) };
  };
  return transaction ? execute(transaction) : webbPrisma.$transaction(execute, { isolationLevel: "Serializable", timeout: 20_000 });
}
