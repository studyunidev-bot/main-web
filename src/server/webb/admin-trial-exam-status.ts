import type { Prisma } from "@prisma/client";
import { parseExamVersionManifest, validatePersistedQuestionBindings, verifyExamVersionManifestHash, type ExamArtifactRef } from "@/components/webb/student/exam-version-contract";
import { validateAdminExamPartSettings } from "@/components/webb/admin/admin-exam-part-settings-contract";
import { createDevelopmentExamArtifactStorage } from "./artifact-storage";
import { resolveOfferPartIds } from "./exam-set-binding-parts";
import { readDisabledExamPartIds } from "./exam-part-availability";
import { parseStructuredQuestion } from "./exam-authoring-contract";
import { trialPublicSubjectWhere } from "./public-catalog-policy";

export class TrialExamStatusError extends Error {
  constructor(readonly status: 404 | 409 | 422, message: string) {
    super(message);
  }
}

async function requireTrialExamReady(
  tx: Prisma.TransactionClient,
  binding: { examSetId: string; offer: { requiredParts: Prisma.JsonValue } },
) {
  const set = await tx.webbExamSet.findFirst({
    where: { id: binding.examSetId, isActive: true, ...trialPublicSubjectWhere },
    select: { parts: { select: { id: true, code: true } } },
  });
  if (!set) throw new TrialExamStatusError(422, "ชุดทดลองหรือวิชายังไม่พร้อมแสดงหน้าบ้าน");

  const version = await tx.webbExamVersion.findFirst({
    where: { examSetId: binding.examSetId, status: { in: ["DRAFT", "PUBLISHED"] } },
    orderBy: { revision: "desc" },
    include: {
      parts: true, questions: true,
      artifacts: { where: { retirements: { none: {} } } },
    },
  });
  const manifest = parseExamVersionManifest(version?.manifest);
  if (!version || !manifest?.parts?.length || manifest.examVersionId !== version.id ||
    manifest.examSetId !== binding.examSetId || manifest.manifestHash !== version.manifestHash ||
    manifest.status !== (version.status === "PUBLISHED" ? "published" : "draft") ||
    !await verifyExamVersionManifestHash(manifest)) {
    throw new TrialExamStatusError(422, "บันทึก Version ที่พร้อมใช้ก่อนเปิดชุดทดลอง");
  }
  const configured = resolveOfferPartIds(binding.offer.requiredParts, set.parts);
  const required = configured.length ? configured : version.parts.map(({ partId }) => partId);
  const disabled = await readDisabledExamPartIds(tx, required);
  if (!required.length || new Set(required).size !== required.length || disabled.size ||
    !required.every((id) => manifest.parts?.some(({ partId }) => partId === id) && set.parts.some((part) => part.id === id)) ||
    validatePersistedQuestionBindings(manifest.questionMap, version.questions, version.id, version.revision).length) {
    throw new TrialExamStatusError(422, "ตรวจพาร์ทและข้อสอบใน Version ก่อนเปิดชุดทดลอง");
  }

  const pdfs: { file: ExamArtifactRef; error: TrialExamStatusError }[] = [];
  for (const snapshot of manifest.parts) {
    const part = version.parts.find(({ partId }) => partId === snapshot.partId);
    const error = new TrialExamStatusError(422, `บันทึกข้อสอบที่พร้อมใช้ในพาร์ท ${snapshot.title} ก่อนเปิดชุดทดลอง`);
    if (snapshot.contentMode === "structured") {
      const questions = manifest.questionMap.filter(({ partId }) => partId === snapshot.partId);
      if (part?.contentMode !== "STRUCTURED" || !questions.length) throw error;
      for (const { questionId, partId, ordinal } of questions) {
        const question = version.questions.find(({ id }) => id === questionId);
        try { parseStructuredQuestion({ id: questionId, partId, ordinal, content: question?.content }); } catch { throw error; }
      }
    } else {
      const file = manifest.artifacts.find((ref) => ref.partId === snapshot.partId && version.artifacts.some((row) =>
        row.artifactId === ref.id && row.partId === ref.partId && row.sha256 === ref.sha256 &&
        row.objectKey === ref.objectKey && row.objectVersion === ref.objectVersion));
      if (part?.contentMode !== "PDF" || !file || !validateAdminExamPartSettings(part.metadataSnapshot)?.questionCount) throw error;
      pdfs.push({ file, error });
    }
  }
  if (pdfs.length) {
    const storage = createDevelopmentExamArtifactStorage();
    for (const { file, error } of pdfs) {
      if (!await storage.read(file)) throw error;
    }
  }
}

export async function setTrialExamStatus(
  tx: Prisma.TransactionClient,
  input: { offerId: string; examSetId?: string; status: "ACTIVE" | "INACTIVE" | "RETIRED" | "RESTORE"; actor: string },
) {
  const bindings = await tx.webbOfferSet.findMany({
    where: { offerId: input.offerId, offer: { product: { isTrial: true } } },
    include: { offer: { include: { product: true } } },
    take: 2,
  });
  const binding = bindings.find(({ examSetId }) => !input.examSetId || examSetId === input.examSetId);
  if (bindings.length > 1) throw new TrialExamStatusError(409, "แพ็กเกตนี้ใช้ร่วมกับชุดสอบอื่น");
  if (!binding) throw new TrialExamStatusError(404, "ไม่พบชุดทดลองนี้");

  const current = binding.offer.status;
  const next = input.status === "RESTORE" ? "INACTIVE" : input.status;
  if (input.status === "RESTORE" && current !== "RETIRED" && current !== "INACTIVE") {
    throw new TrialExamStatusError(409, "ชุดทดลองนี้ไม่ได้อยู่ในคลัง");
  }
  if (current === "RETIRED" && input.status !== "RESTORE" && input.status !== "RETIRED") {
    throw new TrialExamStatusError(409, "กู้คืนชุดทดลองจากคลังก่อนเปลี่ยนสถานะ");
  }
  if (current === next) return { id: input.offerId, status: next };
  if (next === "ACTIVE") {
    if (!binding.offer.product.isActive || !binding.offer.product.isPublished) {
      throw new TrialExamStatusError(422, "สินค้า Trial ยังไม่พร้อมแสดงหน้าบ้าน");
    }
    await requireTrialExamReady(tx, binding);
  }

  const saved = await tx.webbOffer.update({ where: { id: input.offerId }, data: { status: next }, select: { id: true, status: true } });
  const action = {
    ACTIVE: "Activated WebB Trial Exam",
    INACTIVE: "Deactivated WebB Trial Exam",
    RETIRED: "Archived WebB Trial Exam",
    RESTORE: "Restored WebB Trial Exam",
  }[input.status];
  await tx.webbAuditLog.create({ data: {
    time: new Date().toISOString(), actor: input.actor, action, target: input.offerId,
  } });
  return saved;
}
