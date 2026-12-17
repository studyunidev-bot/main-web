import { z } from "zod";
import { discardStagedUpload, UploadChunkError, uploadMetadata, readStagedBytes, stageUploadChunk } from "@/server/webb/staged-admin-upload";
import { MAX_EXAM_ARTIFACT_BYTES } from "@/components/webb/exam-artifact-core.mjs";
import { createDevelopmentExamArtifactStorage } from "@/server/webb/artifact-storage";
import { draftExamPdfKey, parseDraftExamPdf } from "@/server/webb/exam-draft-pdf";
import type { Prisma } from "@prisma/client";
import { authorizeWebbAdmin } from "@/server/webb/permissions";
import { webbPrisma } from "@/server/webb/prisma";
import { hasWebbSameOrigin } from "@/server/webb/request-security";
import { saveAndActivateExamSet, TrialDraftIncompleteError } from "@/server/webb/exam-save-and-activate";
import { selectContentSaveBindings } from "@/server/webb/primary-set-offer";
import { offerUsesExamSetParts, selectSaveBindings } from "@/server/webb/exam-set-binding-parts";
import { adminExamPartDraftKey, adminExamPartSettingsKey, describeCategoryScoringIssue, validateAdminExamPartSettings } from "@/components/webb/admin/admin-exam-part-settings-contract";
import { assessPartAnswers } from "@/components/webb/admin/exam-part-draft-readiness.mjs";
import { describeAuthoredPdfAnswerIssues } from "@/components/webb/admin/authored-pdf-answer";

export const runtime = "nodejs";

async function classifyExamSetBindings(examSetId: string, db: Prisma.TransactionClient = webbPrisma) {
  const [bindings, parts] = await Promise.all([
    db.webbOfferSet.findMany({
      where: { examSetId, offer: { status: { not: "RETIRED" } } },
      select: {
        offerId: true,
        examVersionId: true,
        versionBindingStatus: true,
        offer: { select: { status: true, requiredParts: true, _count: { select: { examSets: true } }, product: { select: { isTrial: true } } } },
      },
    }),
    db.webbExamPart.findMany({ where: { examSetId }, orderBy: { position: "asc" }, select: { id: true, code: true, title: true } }),
  ]);
  const relevant = bindings.filter((binding) => offerUsesExamSetParts(binding.offer.requiredParts, parts));
  const isTrialSet = relevant.length > 0 && relevant.every((binding) => binding.offer.product.isTrial);
  const paid = selectContentSaveBindings(bindings, parts);
  return { isTrialSet, matching: isTrialSet ? selectSaveBindings(relevant) : paid.bindings, ambiguous: paid.ambiguous, parts };
}

const versionBindingError = "ไม่พบ Version ที่ผูกกับชุดสอบครบทุกพาร์ท";
const versionChangedError = "Version ที่ใช้งานเปลี่ยนไปแล้ว กรุณาโหลดหน้าใหม่";

type SaveTarget = { activeVersionId: string } | { draftOnly: true; reason: string } | { conflict: true };

function assessPartReadiness(settings: NonNullable<ReturnType<typeof validateAdminExamPartSettings>>) {
  return assessPartAnswers(settings) ?? describeAuthoredPdfAnswerIssues(settings);
}

async function resolveSaveTarget(db: Prisma.TransactionClient, examSetId: string, bindings: Awaited<ReturnType<typeof classifyExamSetBindings>>): Promise<SaveTarget> {
  const { isTrialSet, matching } = bindings;
  if (isTrialSet) {
    const latest = await db.webbExamVersion.findFirst({
      where: { examSetId, status: { in: ["DRAFT", "PUBLISHED"] } }, orderBy: { revision: "desc" }, select: { id: true },
    });
    return { activeVersionId: latest?.id ?? "" };
  }
  if (!matching.length) return { draftOnly: true, reason: bindings.ambiguous
    ? "ยังระบุแพ็กเกจรวมหลักของชุดสอบไม่ได้"
    : "ชุดสอบนี้ยังไม่มี Offer ที่เปิดขาย" };
  if (matching.every((binding) => binding.examVersionId === null && binding.versionBindingStatus === "LEGACY_UNKNOWN")) {
    const existing = await db.webbExamVersion.findFirst({ where: { examSetId }, select: { id: true } });
    return existing ? { draftOnly: true, reason: versionBindingError } : { activeVersionId: "" };
  }
  const activeVersionId = matching[0].examVersionId;
  if (!activeVersionId || matching.some((binding) => binding.versionBindingStatus !== "KNOWN" || binding.examVersionId !== activeVersionId)) {
    return { conflict: true };
  }
  const active = await db.webbExamVersion.findFirst({ where: { id: activeVersionId, examSetId, status: "PUBLISHED" }, select: { id: true } });
  return active ? { activeVersionId } : { conflict: true };
}

export async function GET(request: Request, context: { params: Promise<{ id: string }> }) {
  const access = await authorizeWebbAdmin("catalog.read");
  if (!access.ok) return Response.json({ ok: false, error: access.error }, { status: access.status });
  const { id } = await context.params;
  const params = new URL(request.url).searchParams;
  const pdfPartId = params.get("pdfPartId");
  if (pdfPartId) {
    try {
      const part = await webbPrisma.webbExamPart.findFirst({ where: { id: pdfPartId, examSetId: id }, select: { id: true } });
      const row = part && await webbPrisma.webbSystemSetting.findUnique({
        where: { settingKey: draftExamPdfKey(id, part.id) }, select: { value: true },
      });
      const draft = row && parseDraftExamPdf(row.value, pdfPartId);
      const file = draft && await createDevelopmentExamArtifactStorage().read(draft.ref);
      if (!file || file.size !== draft.byteLength) {
        return Response.json({ ok: false, error: "ไม่พบ PDF ฉบับร่างของพาร์ทนี้" }, { status: 404 });
      }
      return new Response(file, { headers: {
        "Content-Type": "application/pdf", "Content-Length": String(file.size),
        "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff",
      } });
    } catch {
      return Response.json({ ok: false, error: "อ่าน PDF ฉบับร่างไม่สำเร็จ" }, { status: 503 });
    }
  }
  if (params.get("status") === "1") {
    const { isTrialSet, matching, parts } = await classifyExamSetBindings(id);
    const requestedPartId = params.get("partId");
    const statusParts = requestedPartId ? parts.filter((part) => part.id === requestedPartId) : parts;
    if (requestedPartId && !statusParts.length) {
      return Response.json({ ok: false, error: "ไม่พบพาร์ทในชุดสอบนี้" }, { status: 400 });
    }
    const errorKey = `exam-save-error:${id}`;
    const pdfKey = requestedPartId ? draftExamPdfKey(id, requestedPartId) : "";
    const keys = [pdfKey || errorKey, ...statusParts.flatMap((part) =>
      [adminExamPartDraftKey(id, part.id), adminExamPartSettingsKey(id, part.id)])];
    const records = await webbPrisma.webbSystemSetting.findMany({ where: { settingKey: { in: keys } }, select: { settingKey: true, value: true } });
    const values = new Map(records.map((record) => [record.settingKey, record.value]));
    const hasDraft = statusParts.some((part) => values.has(adminExamPartDraftKey(id, part.id)));
    const publishedBinding = !requestedPartId && hasDraft && !isTrialSet
      ? matching.find((binding) => binding.versionBindingStatus === "KNOWN" && binding.examVersionId)
      : undefined;
    const snapshots = publishedBinding?.examVersionId ? await webbPrisma.webbExamVersionPart.findMany({
      where: { examVersionId: publishedBinding.examVersionId, examVersion: { examSetId: id, status: "PUBLISHED" } },
      select: { partId: true, metadataSnapshot: true },
    }) : [];
    const snapshotByPart = new Map(snapshots.map((part) => [part.partId, part.metadataSnapshot]));
    const partIssues = hasDraft && !isTrialSet ? statusParts.flatMap((part) => {
      const value = values.get(adminExamPartDraftKey(id, part.id)) ?? snapshotByPart.get(part.id) ??
        values.get(adminExamPartSettingsKey(id, part.id));
      const settings = validateAdminExamPartSettings(value);
      const issue = settings ? assessPartReadiness(settings) : "ยังไม่ได้ตั้งค่าพาร์ท";
      return issue ? [{ partId: part.id, title: part.title, message: issue }] : [];
    }) : [];
    const issues = partIssues.map(({ title, message }) => `${title} · ${message}`);
    const savedError = values.get(errorKey);
    if (!requestedPartId && hasDraft && typeof savedError === "string" && savedError && !issues.includes(savedError)) {
      issues.push(savedError);
    }
    const reason = requestedPartId ? issues[0] ?? "" : issues.join(" · ");
    const published = !hasDraft && Boolean(await webbPrisma.webbOfferSet.findFirst({ where: { examSetId: id, versionBindingStatus: "KNOWN", offer: { status: "ACTIVE" }, examVersion: { status: "PUBLISHED" } }, select: { examVersionId: true } }));
    const draftPdfUrl = requestedPartId && parseDraftExamPdf(values.get(pdfKey), requestedPartId)
      ? `/api/webb/admin/exam-sets/${encodeURIComponent(id)}/content-save?${new URLSearchParams({ pdfPartId: requestedPartId })}`
      : "";
    return Response.json({ ok: true, data: { hasDraft, published, reason, issues, partIssues, draftPdfUrl } }, { headers: { "Cache-Control": "private, no-store" } });
  }
  const target = await resolveSaveTarget(webbPrisma, id, await classifyExamSetBindings(id));
  if ("conflict" in target) return Response.json({ ok: false, error: versionBindingError }, { status: 409 });
  return Response.json({ ok: true, data: "draftOnly" in target ? { draftOnly: true } : target },
    { headers: { "Cache-Control": "private, no-store" } });
}

const examPdfUpload = uploadMetadata(MAX_EXAM_ARTIFACT_BYTES);
const chunkQuery = examPdfUpload.extend({
  partId: z.string().min(1).max(256),
  index: z.string().regex(/^\d+$/).transform(Number),
});

export async function PUT(request: Request, context: { params: Promise<{ id: string }> }) {
  if (!hasWebbSameOrigin(request)) return Response.json({ ok: false, error: "Invalid request origin" }, { status: 403 });
  const access = await authorizeWebbAdmin("exam.publish");
  if (!access.ok) return Response.json({ ok: false, error: access.error }, { status: access.status });
  const { id } = await context.params;
  const query = chunkQuery.safeParse(Object.fromEntries(new URL(request.url).searchParams));
  if (!query.success || !request.body) return Response.json({ ok: false, error: "ข้อมูลอัปโหลด PDF ไม่ถูกต้อง" }, { status: 400 });
  const { index, ...upload } = query.data;
  const part = await webbPrisma.webbExamPart.findFirst({ where: { id: upload.partId, examSetId: id }, select: { id: true } });
  if (!part) return Response.json({ ok: false, error: "ไม่พบพาร์ทในชุดสอบนี้" }, { status: 404 });
  try {
    await stageUploadChunk({ ...upload, kind: "exam-pdf", scope: [id, upload.partId], userId: access.userId }, index, request.body);
    return Response.json({ ok: true });
  } catch (error) {
    if (error instanceof UploadChunkError) return Response.json({ ok: false, error: error.message }, { status: error.status });
    throw error;
  }
}

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  if (!hasWebbSameOrigin(request)) return Response.json({ ok: false, error: "Invalid request origin" }, { status: 403 });
  const access = await authorizeWebbAdmin("exam.publish");
  if (!access.ok) return Response.json({ ok: false, error: access.error }, { status: access.status });
  const { id } = await context.params;
  const form = await request.formData().catch(() => null);
  let rawSettings: unknown = null;
  try { rawSettings = form ? JSON.parse(String(form.get("settings") || "null")) : null; }
  catch { /* invalid input is handled below */ }
  const settings = validateAdminExamPartSettings(rawSettings);
  const partId = String(form?.get("partId") || "");
  const expected = form?.get("expectedActiveVersionId");
  const draftOnly = form?.get("draftOnly") === "1";
  const inlinePdf = form?.get("pdf");
  const staged = form?.has("uploadId") || form?.has("byteLength")
    ? examPdfUpload.safeParse({ uploadId: form.get("uploadId"), byteLength: form.get("byteLength") })
    : null;
  if (staged && (!staged.success || inlinePdf !== null)) {
    return Response.json({ ok: false, error: "ข้อมูลอัปโหลด PDF ไม่ถูกต้อง" }, { status: 400 });
  }
  const upload = staged?.success ? { ...staged.data, kind: "exam-pdf" as const, scope: [id, partId], userId: access.userId } : null;
  if (!settings || !partId || (draftOnly ? expected !== null : typeof expected !== "string") || (inlinePdf !== null && !(inlinePdf instanceof File))) {
    return Response.json({ ok: false, error: "ข้อมูลการบันทึกข้อสอบไม่ครบ" }, { status: 400 });
  }
  if ((settings.answers?.length ?? 0) > settings.questionCount) {
    return Response.json({ ok: false, error: "จำนวนเฉลยมากกว่าจำนวนข้อที่ตั้งไว้" }, { status: 400 });
  }
  try {
    const file = upload ? new File([await readStagedBytes(upload)], String(form?.get("pdfName") || "exam.pdf").slice(0, 255), { type: "application/pdf" }) : inlinePdf;
    const { isTrialSet, draftReason, partReason, draftPdfId } = await webbPrisma.$transaction(async (tx) => {
      const bindings = await classifyExamSetBindings(id, tx);
      const selectedPart = bindings.parts.find((part) => part.id === partId);
      if (!selectedPart) throw new Error("ไม่พบพาร์ทในชุดสอบนี้");
      const target = await resolveSaveTarget(tx, id, bindings);
      if ("conflict" in target || ("draftOnly" in target ? !draftOnly : draftOnly || target.activeVersionId !== expected)) {
        throw new Error(versionChangedError);
      }
      const issue = describeCategoryScoringIssue(settings) ?? (bindings.isTrialSet ? null : assessPartReadiness(settings));
      const partReason = issue ? `${selectedPart.title} · ${issue}` : "";
      const draftReason = partReason || ("draftOnly" in target ? target.reason : "");
      await tx.webbSystemSetting.deleteMany({ where: { settingKey: `exam-save-error:${id}` } });
      const key = adminExamPartDraftKey(id, partId);
      await tx.webbSystemSetting.upsert({ where: { settingKey: key },
        create: { settingKey: key, value: settings, updatedById: access.userId },
        update: { value: settings, updatedById: access.userId } });
      await tx.webbAuditLog.create({ data: { time: new Date().toISOString(), actor: access.userId,
        action: "WEBB_EXAM_PART_DRAFT_SAVED", target: `${id}:${partId}` } });
      const pdfKey = draftExamPdfKey(id, partId);
      const draftPdf = file instanceof File
        ? { ref: await createDevelopmentExamArtifactStorage().store(file, partId, file.name), byteLength: file.size }
        : null;
      if (draftPdf) {
        await tx.webbSystemSetting.upsert({ where: { settingKey: pdfKey },
          create: { settingKey: pdfKey, value: draftPdf, updatedById: access.userId },
          update: { value: draftPdf, updatedById: access.userId } });
      }
      const savedPdf = draftPdf ?? parseDraftExamPdf((await tx.webbSystemSetting.findUnique({
        where: { settingKey: pdfKey }, select: { value: true },
      }))?.value, partId);
      if (draftReason) {
        await tx.webbSystemSetting.create({ data: { settingKey: `exam-save-error:${id}`, value: draftReason, updatedById: access.userId } });
      }
      return { isTrialSet: bindings.isTrialSet, draftReason, partReason, draftPdfId: savedPdf?.ref.id ?? "" };
    }, { isolationLevel: "Serializable", timeout: 20_000 });
    if (upload) await discardStagedUpload(upload).catch(() => { /* Abandoned uploads expire automatically. */ });
    if (draftReason) return Response.json({ ok: true, data: { state: "draft", reason: draftReason, partReason, pdfDiscarded: false } });
    try {
      const data = await saveAndActivateExamSet({ examSetId: id, partId, settings,
        expectedActiveVersionId: expected as string, draftPdfId }, access.userId);
      return Response.json({ ok: true, data: { state: "published", ...data } });
    } catch (error) {
      const detail = error instanceof Error ? error.message : "";
      if (/เปลี่ยนไประหว่างบันทึก|Version ที่ใช้งานเปลี่ยน/.test(detail) ||
        (typeof error === "object" && error !== null && "code" in error && error.code === "P2034")) throw error;
      const message = /TGAT|PDF|พาร์ท|Part|Version|Offer|Manifest|settings|artifact|ข้อสอบ|ชุดสอบ/.test(detail)
        ? detail : "ไม่สามารถปรับใช้ข้อสอบได้ กรุณาลองใหม่";
      const reason = message;
      await webbPrisma.webbSystemSetting.upsert({ where: { settingKey: `exam-save-error:${id}` },
        create: { settingKey: `exam-save-error:${id}`, value: reason, updatedById: access.userId },
        update: { value: reason, updatedById: access.userId } });
      if (isTrialSet && !(error instanceof TrialDraftIncompleteError)) return Response.json({ ok: false, error: `ยังใช้ข้อมูลใหม่หน้าบ้านไม่ได้: ${message}` }, { status: 422 });
      return Response.json({ ok: true, data: { state: "draft", reason: message, partReason: "", pdfDiscarded: false } });
    }
  } catch (error) {
    if (error instanceof UploadChunkError) return Response.json({ ok: false, error: error.message }, { status: error.status });
    const message = error instanceof Error ? error.message : "บันทึกข้อสอบไม่สำเร็จ";
    const conflict = /เปลี่ยนไประหว่างบันทึก|Version ที่ใช้งานเปลี่ยน|P2034/.test(message) ||
      typeof error === "object" && error !== null && "code" in error && error.code === "P2034";
    const actionable = /TGAT|PDF|พาร์ท|Part|Version|Offer|Manifest|settings|artifact|ข้อสอบ|ชุดสอบ/.test(message);
    return Response.json({ ok: false, error: conflict ? "ข้อมูลเปลี่ยนไประหว่างบันทึก กรุณาโหลดหน้าใหม่" : actionable ? message : "บันทึกข้อสอบไม่สำเร็จ" },
      { status: conflict ? 409 : 422 });
  }
}
