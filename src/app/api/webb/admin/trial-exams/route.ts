import { randomUUID } from "node:crypto";
import { Prisma } from "@prisma/client";
import { z } from "zod";
import { computeExamVersionManifestHash, parseExamVersionManifest } from "@/components/webb/student/exam-version-contract";
import { authorizeWebbAdmin } from "@/server/webb/permissions";
import { webbPrisma } from "@/server/webb/prisma";
import { hasWebbSameOrigin } from "@/server/webb/request-security";
import { computePartAwareVersionContentHash } from "@/server/webb/version-part-settings";

export const runtime = "nodejs";

const createSchema = z.object({
  productId: z.string().trim().min(1).max(128),
  sourceSetId: z.string().trim().min(1).max(128),
  name: z.string().trim().min(1).max(120),
}).strict();

export async function POST(request: Request) {
  if (!hasWebbSameOrigin(request)) return Response.json({ ok: false, error: "Invalid request origin" }, { status: 403 });
  const access = await authorizeWebbAdmin("catalog.create");
  if (!access.ok) return Response.json({ ok: false, error: access.error }, { status: access.status });
  const parsed = createSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return Response.json({ ok: false, error: "กรอกสินค้า ชุดต้นแบบ และชื่อชุดทดลองให้ถูกต้อง" }, { status: 400 });

  try {
    const created = await webbPrisma.$transaction(async (tx) => {
      const [product, sourceSet] = await Promise.all([
        tx.webbProduct.findUnique({ where: { id: parsed.data.productId }, select: { id: true, code: true, name: true, isTrial: true, isActive: true, isPublished: true } }),
        tx.webbExamSet.findUnique({ where: { id: parsed.data.sourceSetId }, include: { parts: { orderBy: [{ position: "asc" }, { title: "asc" }] } } }),
      ]);
      if (!product || !product.isTrial || !product.isActive || !product.isPublished) throw new Error("TRIAL_PRODUCT_NOT_READY");
      if (!sourceSet || !sourceSet.isActive || sourceSet.parts.length < 1) throw new Error("TRIAL_SOURCE_SET_REQUIRES_PARTS");

      const id = randomUUID();
      const examSetId = randomUUID();
      const offerId = randomUUID();
      const lastSet = await tx.webbExamSet.findFirst({
        where: sourceSet.familyId ? { familyId: sourceSet.familyId } : { subjectId: sourceSet.subjectId! },
        orderBy: [{ position: "desc" }, { id: "desc" }],
        select: { position: true },
      });
      const examSet = await tx.webbExamSet.create({ data: {
        id: examSetId,
        code: `trial-${id}`,
        name: parsed.data.name,
        familyId: sourceSet.familyId,
        subjectId: sourceSet.subjectId,
        position: (lastSet?.position ?? 0) + 1,
        durationMinutes: null,
        legacyVersionLabel: "Draft",
        isActive: true,
      } });
      const sourceParts = sourceSet.parts.slice(0, 1);
      const parts = await Promise.all(sourceParts.map((part) => tx.webbExamPart.create({ data: {
        id: randomUUID(), examSetId, code: part.code, title: part.title, position: part.position,
      } })));
      const versionId = randomUUID();
      const versionParts = parts.map((part) => ({
        id: randomUUID(),
        partId: part.id,
        partCodeSnapshot: part.code,
        titleSnapshot: part.title,
        position: part.position,
        contentMode: "PDF" as const,
        metadataSnapshot: null,
        answerSlots: [],
      }));
      const requiredPartIds = parts.map((part) => part.id);
      const contentHash = await computePartAwareVersionContentHash({
        requiredPartIds,
        questions: [],
        answerEntries: [],
        scoringEntries: [],
        tgat3Rules: [],
        parts: versionParts,
      });
      const manifestPayload = {
        schemaVersion: 1 as const,
        canonicalizationAlgorithm: "WEBB-CJSON-1" as const,
        examVersionId: versionId,
        examSetId,
        versionLabel: "Revision 1",
        status: "draft" as const,
        activationMode: "admin-save" as const,
        contentHashVersion: 2 as const,
        artifacts: [],
        questionMap: [],
        parts: versionParts.map((part) => ({
          partId: part.partId,
          partCode: part.partCodeSnapshot,
          title: part.titleSnapshot,
          ordinal: part.position,
          contentMode: "pdf" as const,
        })),
        answerKeyRevisionId: `key:${versionId}`,
        scoringRevisionId: `scoring:${versionId}`,
        reviewManifestId: `review:${versionId}`,
        contentHash,
      };
      const manifestHash = await computeExamVersionManifestHash(manifestPayload);
      const manifest = parseExamVersionManifest({ ...manifestPayload, manifestHash });
      if (!manifest) throw new Error("TRIAL_INITIAL_MANIFEST_INVALID");
      await tx.webbExamVersion.create({ data: {
        id: versionId,
        examSetId,
        revision: 1,
        status: "DRAFT",
        manifest: manifest as unknown as Prisma.InputJsonObject,
        manifestHash,
        contentHash,
        contentAuthorIds: [access.userId],
        canonicalization: "WEBB-CJSON-1",
        durationMinutesSnapshot: null,
      } });
      await tx.webbExamVersionPart.createMany({ data: versionParts.map((part) => ({
        id: part.id,
        examVersionId: versionId,
        partId: part.partId,
        partCodeSnapshot: part.partCodeSnapshot,
        titleSnapshot: part.titleSnapshot,
        position: part.position,
        contentMode: part.contentMode,
        metadataSnapshot: Prisma.JsonNull,
      })) });
      const answerKey = { entries: [] } as Prisma.InputJsonObject;
      const scoringRules = { entries: [] } as Prisma.InputJsonObject;
      await tx.webbAnswerKeyRevision.create({ data: {
        id: `key:${versionId}`,
        examVersionId: versionId,
        revision: 1,
        answerKey,
        contentHash: await computeExamVersionManifestHash(answerKey),
      } });
      await tx.webbScoringRevision.create({ data: {
        id: `scoring:${versionId}`,
        examVersionId: versionId,
        revision: 1,
        rules: scoringRules,
        dynamicRules: [],
        contentHash: await computeExamVersionManifestHash({ rules: scoringRules, dynamicRules: [] }),
      } });
      await tx.webbExamVersion.update({
        where: { id: versionId },
        data: { answerKeyRevisionId: `key:${versionId}`, scoringRevisionId: `scoring:${versionId}` },
      });
      const offerName = `${product.name} · ชุด ${examSet.name}`;
      await tx.webbOffer.create({ data: {
        id: offerId,
        productId: product.id,
        code: `trial-${id}`,
        name: offerName,
        description: `ชุดทดลอง ${examSet.name}`,
        price: 0,
        payPrice: 0,
        status: "DRAFT",
        requiredParts: parts.map((part) => part.id),
      } });
      await tx.webbOfferSet.create({ data: {
        offerId,
        examSetId,
        examVersionId: versionId,
        versionBindingStatus: "KNOWN",
        position: 0,
      } });
      await tx.webbAuditLog.create({ data: {
        time: new Date().toISOString(), actor: access.userId,
        action: "Created WebB Trial Exam Set", target: `${product.code}:${examSet.id}`,
      } });
      return { productId: product.id, offerId, examSetId: examSet.id, name: examSet.name, parts };
    }, { isolationLevel: "Serializable" });
    return Response.json({ ok: true, data: created }, { status: 201 });
  } catch (error) {
    if (error instanceof Error && error.message === "TRIAL_PRODUCT_NOT_READY") return Response.json({ ok: false, error: "เลือกสินค้า Trial ที่เปิดใช้งานและเผยแพร่แล้ว" }, { status: 409 });
    if (error instanceof Error && error.message === "TRIAL_SOURCE_SET_REQUIRES_PARTS") return Response.json({ ok: false, error: "ชุดต้นแบบต้องมี Part จากฐานข้อมูลอย่างน้อย 1 รายการ" }, { status: 422 });
    if (typeof error === "object" && error !== null && "code" in error && (error.code === "P2002" || error.code === "P2034")) return Response.json({ ok: false, error: "ข้อมูลชุดทดลองชนกัน กรุณาลองใหม่" }, { status: 409 });
    return Response.json({ ok: false, error: "เพิ่มชุดทดลองใน WebB ไม่สำเร็จ กรุณาลองใหม่" }, { status: 503 });
  }
}
