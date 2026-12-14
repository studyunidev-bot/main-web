import { createHash, randomUUID } from "node:crypto";
import { Prisma } from "@prisma/client";
import { z } from "zod";
import { computeExamVersionManifestHash, parseExamVersionManifest } from "@/components/webb/student/exam-version-contract";
import { authorizeWebbAdmin } from "@/server/webb/permissions";
import { webbPrisma } from "@/server/webb/prisma";
import { hasWebbSameOrigin } from "@/server/webb/request-security";
import { isSerializationConflict } from "@/server/webb/order-idempotency-core";
import { computePartAwareVersionContentHash } from "@/server/webb/version-part-settings";

export const runtime = "nodejs";

const idSchema = z.string().trim().min(1).max(128);
const nameSchema = z.string().trim().min(1).max(120);
const standaloneProductCodePrefix = "webb-trial-set-";
const createSchema = z.union([
  z.object({ productId: idSchema, sourceSetId: idSchema, name: nameSchema }).strict(),
  z.object({
    requestId: z.uuid(),
    name: nameSchema,
    source: z.discriminatedUnion("kind", [
      z.object({ kind: z.literal("template"), setId: idSchema }).strict(),
      z.object({
        kind: z.enum(["family", "subject"]),
        id: idSchema,
        parts: z.array(z.object({
          code: z.string().trim().min(1).max(64).regex(/^[a-zA-Z0-9_-]+$/),
          title: z.string().trim().min(1).max(200),
        }).strict()).min(1).refine((parts) => new Set(parts.map(({ code }) => code.toLowerCase())).size === parts.length),
      }).strict(),
    ]).optional(),
  }).strict(),
]);

function hash(value: string) {
  return createHash("sha256").update(value).digest("hex");
}

function isConflict(error: unknown) {
  return isSerializationConflict(error) || error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002";
}

export async function POST(request: Request) {
  if (!hasWebbSameOrigin(request)) return Response.json({ ok: false, error: "Invalid request origin" }, { status: 403 });
  const access = await authorizeWebbAdmin("catalog.create");
  if (!access.ok) return Response.json({ ok: false, error: access.error }, { status: access.status });
  const parsed = createSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return Response.json({ ok: false, error: "กรอกชื่อชุดทดลอง 1–120 ตัวอักษร และตรวจรูปแบบข้อมูลที่ส่ง" }, { status: 400 });
  const input = parsed.data;
  const requestHash = "requestId" in input ? hash(`${access.userId}:${input.requestId}`) : null;
  const auditId = requestHash ? `trial-create:${requestHash}` : undefined;
  const fingerprint = requestHash ? hash(JSON.stringify(input)) : null;
  const resourceKey = requestHash?.slice(0, 48) ?? randomUUID();
  const code = `trial-${resourceKey}`;

  const create = () => webbPrisma.$transaction(async (tx) => {
    if (auditId) {
      const audit = await tx.webbAuditLog.findUnique({ where: { id: auditId } });
      if (audit) {
        if (!audit.target.endsWith(`:${fingerprint}`)) throw new Error("TRIAL_REQUEST_CHANGED");
        const offer = await tx.webbOffer.findUnique({
          where: { code }, select: { id: true, productId: true, examSets: { select: {
            examSet: { select: { id: true, name: true, parts: { orderBy: { position: "asc" } } } },
          } } },
        });
        const set = offer?.examSets[0]?.examSet;
        if (!offer || !set) throw new Error("TRIAL_REQUEST_REMOVED");
        return { replayed: true, productId: offer.productId, offerId: offer.id, examSetId: set.id, name: set.name, parts: set.parts };
      }
    }

    const source = "source" in input ? input.source : null;
    const standalone = "requestId" in input && !source;
    const templateId = "sourceSetId" in input ? input.sourceSetId : source?.kind === "template" ? source.setId : null;
    const template = templateId ? await tx.webbExamSet.findUnique({
      where: { id: templateId }, include: { parts: { orderBy: { position: "asc" } } },
    }) : null;
    if (templateId && (!template?.isActive || !template.parts.length)) throw new Error("TRIAL_SOURCE_SET_REQUIRES_PARTS");

    let familyId = template?.familyId ?? null;
    let subjectId = template?.subjectId ?? null;
    let sourceParts: { code: string; title: string; position: number }[] = template?.parts ?? [];
    if ("productId" in input) sourceParts = sourceParts.slice(0, 1);
    if (source && source.kind !== "template") {
      if (source.kind === "family") {
        const family = await tx.webbExamFamily.findUnique({ where: { id: source.id }, select: { id: true, visibility: true } });
        if (!family || family.visibility === "RETIRED") throw new Error("TRIAL_TAXONOMY_NOT_FOUND");
        familyId = family.id;
      } else {
        const subject = await tx.webbSubject.findUnique({
          where: { id: source.id },
          select: { id: true, visibility: true, family: { select: { visibility: true } } },
        });
        if (!subject || subject.visibility === "RETIRED" || subject.family.visibility === "RETIRED") throw new Error("TRIAL_TAXONOMY_NOT_FOUND");
        subjectId = subject.id;
      }
      sourceParts = source.parts.map((part, index) => ({ ...part, position: index + 1 }));
    }
    if (source && !familyId && !subjectId) throw new Error("TRIAL_TAXONOMY_NOT_FOUND");
    if (standalone) sourceParts = [{ code: "EXAM", title: "ข้อสอบ", position: 1 }];

    const existingProduct = standalone ? null : "productId" in input
      ? await tx.webbProduct.findUnique({ where: { id: input.productId } })
      : await tx.webbProduct.findFirst({
        where: {
          isTrial: true, isActive: true, isPublished: true,
          NOT: { code: { startsWith: standaloneProductCodePrefix } },
        },
        orderBy: [{ createdAt: "asc" }, { id: "asc" }],
      });
    const product = existingProduct ?? ("productId" in input ? null : await tx.webbProduct.create({
      data: {
        code: standalone ? `${standaloneProductCodePrefix}${resourceKey}` : "webb-trial",
        name: standalone ? input.name : "ชุดทดลองสอบ",
        isTrial: true,
        isPublished: true,
      },
    }));
    if (!product?.isTrial || !product.isActive || !product.isPublished) throw new Error("TRIAL_PRODUCT_NOT_READY");
    if ((standalone || source) && await tx.webbOfferSet.findFirst({
      where: {
        offer: standalone ? { product: { isTrial: true } } : { productId: product.id },
        examSet: { name: { equals: input.name, mode: "insensitive" } },
      },
      select: { offerId: true },
    })) throw new Error("TRIAL_SET_NAME_EXISTS");

    const examSetId = randomUUID();
    const offerId = randomUUID();
    const lastSet = await tx.webbExamSet.findFirst({
      where: standalone ? { offers: { some: { offer: { product: { isTrial: true } } } } }
        : familyId ? { familyId } : { subjectId },
      orderBy: [{ position: "desc" }, { id: "desc" }],
      select: { position: true },
    });
    const examSet = await tx.webbExamSet.create({ data: {
      id: examSetId, code, name: input.name, familyId, subjectId,
      position: (lastSet?.position ?? 0) + 1,
      legacyVersionLabel: "Draft",
      isActive: true,
    } });
    const parts = await Promise.all(sourceParts.map(({ code, title, position }) => tx.webbExamPart.create({ data: {
      id: randomUUID(), examSetId, code, title, position,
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
    const offerName = "productId" in input ? `${product.name} · ชุด ${examSet.name}` : examSet.name;
    await tx.webbOffer.create({ data: {
      id: offerId,
      productId: product.id,
      code,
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
      ...(auditId ? { id: auditId } : {}),
      time: new Date().toISOString(), actor: access.userId,
      action: "Created WebB Trial Exam Set",
      target: fingerprint ? `${product.code}:${examSet.id}:${fingerprint}` : `${product.code}:${examSet.id}`,
    } });
    return { replayed: false, productId: product.id, offerId, examSetId: examSet.id, name: examSet.name, parts };
  }, { isolationLevel: "Serializable" });

  try {
    const { replayed, ...data } = await create().catch((error: unknown) => {
      if (!isConflict(error)) throw error;
      return create();
    });
    return Response.json({ ok: true, data }, { status: replayed ? 200 : 201 });
  } catch (error) {
    if (error instanceof Error && error.message === "TRIAL_PRODUCT_NOT_READY") return Response.json({ ok: false, error: "เลือกสินค้า Trial ที่เปิดใช้งานและเผยแพร่แล้ว" }, { status: 409 });
    if (error instanceof Error && error.message === "TRIAL_SOURCE_SET_REQUIRES_PARTS") return Response.json({ ok: false, error: "ชุดต้นแบบต้องเปิดใช้งานและมีพาร์ทอย่างน้อย 1 รายการ" }, { status: 422 });
    if (error instanceof Error && error.message === "TRIAL_TAXONOMY_NOT_FOUND") return Response.json({ ok: false, error: "ไม่พบหมวดหรือวิชาที่ใช้สร้างชุดทดลองได้" }, { status: 422 });
    if (error instanceof Error && error.message === "TRIAL_SET_NAME_EXISTS") return Response.json({ ok: false, error: "มีชุดทดลองชื่อนี้แล้ว กรุณาใช้ชื่ออื่น" }, { status: 409 });
    if (error instanceof Error && error.message === "TRIAL_REQUEST_CHANGED") return Response.json({ ok: false, error: "คำขอนี้ใช้สร้างชุดทดลองจากข้อมูลอื่นแล้ว" }, { status: 409 });
    if (error instanceof Error && error.message === "TRIAL_REQUEST_REMOVED") return Response.json({ ok: false, error: "ชุดทดลองจากคำขอนี้ถูกลบแล้ว" }, { status: 410 });
    if (isConflict(error)) return Response.json({ ok: false, error: "ข้อมูลชุดทดลองชนกัน กรุณาลองใหม่" }, { status: 409 });
    return Response.json({ ok: false, error: "เพิ่มชุดทดลองใน WebB ไม่สำเร็จ กรุณาลองใหม่" }, { status: 503 });
  }
}
