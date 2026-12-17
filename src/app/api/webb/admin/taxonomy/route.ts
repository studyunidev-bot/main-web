import { familyImageBody, readCatalogImagePatch, receiveCatalogImageChunk } from "@/server/webb/catalog-image-upload";
import { UploadChunkError } from "@/server/webb/staged-admin-upload";
import { randomUUID } from "node:crypto";
import type { Prisma } from "@prisma/client";
import { z } from "zod";
import { authorizeWebbAdmin } from "@/server/webb/permissions";
import { hasWebbSameOrigin } from "@/server/webb/request-security";
import { webbPrisma } from "@/server/webb/prisma";
import { OFFICIAL_EXAM_FAMILY_BLUEPRINTS, resolveExamFamilyDescription } from "@/components/webb/admin/official-exam-family-blueprints";
import { SUBJECT_CATALOG_FAMILY_CODES } from "@/components/webb/catalog-family-list";
import { ALEVEL_DURATION_SETTING_KEY, purchaseDisplaySettingsSchema, ExamDurationSettingsError, displayQuestionCountInput, examFamilyDisplaySettingKey, paidDurationInput, paidDurationSettingKey, readPaidDurationTargets, savePaidDuration, subjectDisplayQuestionCountKey, validateTgatDurationChange } from "@/server/webb/tgat-exam-settings";
import { readSubjectGroupRoots, subjectGroupRootKey } from "@/server/webb/subject-group-root";

const visibility = z.enum(["DRAFT", "COMING_SOON", "AVAILABLE", "HIDDEN", "RETIRED"]);
const taxonomyName = z.string().trim().min(1).max(120);
const taxonomyCode = z.string().trim().min(2).max(40).regex(/^[a-zA-Z0-9_-]+$/);
const taxonomyId = z.string().trim().min(1).max(128);
const subjectCatalogFamily = { code: { in: [...SUBJECT_CATALOG_FAMILY_CODES, "A-LEVEL"], mode: "insensitive" as const } };
const subjectCount = { _count: { select: { examSets: true } } } as const;
const taxonomyFields = { code: taxonomyCode, name: taxonomyName, description: z.string().trim().max(1000).default(""), position: z.number().int().min(0).default(0), visibility };
const familyInput = z.object({
  ...taxonomyFields,
  visibility: visibility.optional(),
  homeSubtitle: z.string().trim().max(240).default(""),
  purchaseDisplay: purchaseDisplaySettingsSchema.optional(),
  alevelDurationMinutes: paidDurationInput.optional(),
  homeCoverImage: z.string().max(11_200_000).nullable().default(null)
    .refine((value) => value === null || /^data:image\/webp;base64,[A-Za-z0-9+/]*={0,2}$/.test(value), "Image must be a compressed WebP data URL"),
}).strict();
const groupInput = z.object({ ...taxonomyFields, familyId: z.string().min(1) }).strict();
const subjectInput = z.object({ ...taxonomyFields, familyId: z.string().min(1), subjectGroupId: z.string().min(1).nullable().default(null) }).strict();
const mutationSchema = z.discriminatedUnion("entity", [
  z.object({ entity: z.literal("family"), id: z.string().optional(), data: familyInput }).strict(),
  z.object({ entity: z.literal("familyPublication"), id: taxonomyId, data: z.object({}).strict() }).strict(),
  z.object({ entity: z.literal("group"), id: z.string().optional(), data: groupInput }).strict(),
  z.object({ entity: z.literal("subject"), id: z.string().optional(), data: subjectInput }).strict(),
  z.object({ entity: z.literal("subjectName"), id: taxonomyId, data: z.object({
    name: taxonomyName.optional(), code: taxonomyCode.optional(), durationMinutes: paidDurationInput.optional(),
    questionCount: displayQuestionCountInput.optional(),
  }).strict().refine(({ name, durationMinutes, questionCount }) => name !== undefined || durationMinutes !== undefined || questionCount !== undefined) }).strict(),
  z.object({ entity: z.literal("subjectVisibility"), id: taxonomyId, data: z.object({ visibility: z.enum(["HIDDEN", "DRAFT"]) }).strict() }).strict(),
  z.object({ entity: z.literal("officialExamBlueprints"), data: z.object({}).strict() }).strict(),
]);

async function requireAvailableSubjectCode(tx: Prisma.TransactionClient, familyId: string, code: string, id?: string) {
  const duplicate = await tx.webbSubject.findFirst({ where: {
    familyId, ...(id ? { id: { not: id } } : {}), code: { equals: code, mode: "insensitive" },
  }, select: { id: true } });
  if (duplicate) throw new Error("WEBB_TAXONOMY_SUBJECT_CODE_EXISTS");
}

async function readTaxonomy(db: typeof webbPrisma, filters: { familyId?: string; visibility?: z.infer<typeof visibility>; q?: string }) {
  const matches = filters.q ? [
    { code: { contains: filters.q, mode: "insensitive" as const } },
    { name: { contains: filters.q, mode: "insensitive" as const } },
    { description: { contains: filters.q, mode: "insensitive" as const } },
  ] : undefined;
  const childWhere = { ...(filters.visibility ? { visibility: filters.visibility } : {}), ...(matches ? { OR: matches } : {}) };
  const query = filters.q?.toLowerCase();
  const matchingDefaults = query
    ? OFFICIAL_EXAM_FAMILY_BLUEPRINTS.filter((entry) => entry.description.toLowerCase().includes(query))
        .map(({ code, legacyDescription }) => ({ code, description: legacyDescription }))
    : [];
  const families = await db.webbExamFamily.findMany({
    where: {
      ...(filters.familyId ? { id: filters.familyId } : {}),
      ...(filters.visibility ? { visibility: filters.visibility } : {}),
      ...(matches ? { OR: [...matches, ...matchingDefaults, { groups: { some: childWhere } }, { subjects: { some: childWhere } }] } : {}),
    },
    include: {
      groups: { where: childWhere, orderBy: [{ position: "asc" }, { name: "asc" }] },
      subjects: { where: childWhere, include: subjectCount, orderBy: [{ position: "asc" }, { name: "asc" }] },
    },
    orderBy: [{ position: "asc" }, { name: "asc" }],
  });
  const roots = await readSubjectGroupRoots(db, families.filter((family) => family.code.toUpperCase() === "TPAT")
    .flatMap((family) => family.groups.map((group) => group.id)));
  return families.map((family) => ({
    ...family,
    description: resolveExamFamilyDescription(family.code, family.description),
    groups: family.groups.map((group) => {
      const rootSubjectId = roots.get(group.id);
      return rootSubjectId ? { ...group, rootSubjectId } : group;
    }),
  }));
}

export async function GET(request: Request) {
  const access = await authorizeWebbAdmin("catalog.read");
  if (!access.ok) return Response.json({ ok: false, error: access.error }, { status: access.status });
  const params = new URL(request.url).searchParams;
  const familyId = params.get("familyId")?.trim() || undefined;
  const q = params.get("q")?.trim() || undefined;
  const rawVisibility = params.get("visibility");
  const parsedVisibility = rawVisibility ? visibility.safeParse(rawVisibility) : null;
  if ((q && q.length > 120) || (rawVisibility && !parsedVisibility?.success)) {
    return Response.json({ ok: false, error: "Invalid taxonomy filter" }, { status: 400 });
  }
  try {
    return Response.json({ ok: true, data: await readTaxonomy(webbPrisma, {
      ...(familyId ? { familyId } : {}), ...(q ? { q } : {}),
      ...(parsedVisibility?.success ? { visibility: parsedVisibility.data } : {}),
    }) }, { headers: { "Cache-Control": "private, no-store" } });
  } catch {
    return Response.json({ ok: false, error: "WebB taxonomy store unavailable; verify approved taxonomy migration" }, { status: 503 });
  }
}

async function writeTaxonomy(value: unknown, update: boolean, actor: string, canPublish: boolean) {
  const parsed = mutationSchema.safeParse(value);
  if (!parsed.success) throw new TypeError("Invalid taxonomy payload");
  const { entity, data } = parsed.data;
  if (!update && (entity === "subjectName" || entity === "subjectVisibility" || entity === "familyPublication")) throw new TypeError("Updates require PATCH");
  if (!update && entity === "family" && !data.visibility) throw new TypeError("Family visibility is required");
  if (entity === "officialExamBlueprints" && update) throw new TypeError("Official taxonomy blueprints can only be added with POST");
  if (entity !== "officialExamBlueprints" && update && !parsed.data.id) throw new TypeError("Entity id is required for update");
  if (entity !== "officialExamBlueprints" && !update && parsed.data.id) throw new TypeError("Entity id cannot be supplied when creating");
  const id = entity === "officialExamBlueprints" ? undefined : parsed.data.id;
  return webbPrisma.$transaction(async (tx) => {
    if (entity === "familyPublication") {
      const family = await tx.webbExamFamily.findFirst({
        where: { id: parsed.data.id, code: { equals: "TGAT", mode: "insensitive" } },
        select: { id: true, visibility: true },
      });
      if (!family) throw new Error("WEBB_TGAT_FAMILY_NOT_FOUND");
      if (family.visibility === "AVAILABLE") return family;
      if (family.visibility !== "DRAFT" && family.visibility !== "COMING_SOON") {
        throw new Error("WEBB_TGAT_FAMILY_NOT_PUBLISHABLE");
      }
      const saved = await tx.webbExamFamily.update({
        where: { id: family.id }, data: { visibility: "AVAILABLE" }, select: { id: true, visibility: true },
      });
      await tx.webbAuditLog.create({ data: {
        time: new Date().toISOString(), actor, action: "Published WebB TGAT catalog family", target: family.id,
      } });
      return saved;
    }
    if (entity === "subjectName" || entity === "subjectVisibility") {
      const subject = await tx.webbSubject.findUnique({
        where: { id: id!, family: subjectCatalogFamily },
        include: { ...subjectCount, family: { select: { code: true } }, subjectGroup: { select: { id: true, code: true } } },
      });
      if (!subject) throw new Error("WEBB_TAXONOMY_SUBJECT_NOT_FOUND");
      const { family, subjectGroup, ...row } = subject;
      let payload;
      let action;
      if (entity === "subjectName") {
        if (data.durationMinutes !== undefined || data.questionCount !== undefined) {
          const targets = await readPaidDurationTargets(tx, subject.familyId);
          const target = targets?.find(({ subjectId }) => subjectId === subject.id);
          if (!target) throw new ExamDurationSettingsError(404, data.questionCount === undefined
            ? "ไม่พบวิชาสำหรับตั้งเวลาสอบ" : "ไม่พบวิชาสำหรับตั้งจำนวนข้อ");
          if (data.durationMinutes !== undefined) {
            await savePaidDuration(tx, { key: target.key, familyId: subject.familyId, durationMinutes: data.durationMinutes, actor, canPublish });
          }
          if (data.questionCount !== undefined) {
            if (!canPublish) throw new ExamDurationSettingsError(403, "ไม่มีสิทธิ์เปลี่ยนจำนวนข้อที่แสดง");
            const settingKey = subjectDisplayQuestionCountKey(subject.id);
            const existing = await tx.webbSystemSetting.findUnique({ where: { settingKey }, select: { value: true } });
            if (existing?.value !== data.questionCount) {
              const values = { value: data.questionCount, updatedById: actor };
              await tx.webbSystemSetting.upsert({ where: { settingKey }, create: { settingKey, ...values }, update: values });
              await tx.webbAuditLog.create({ data: { time: new Date().toISOString(), actor, action: "Updated WebB subject display question count", target: settingKey } });
            }
          }
        }
        const code = data.code ?? subject.code;
        const name = data.name ?? subject.name;
        if (code === subject.code && name === subject.name) return row;
        if (code !== subject.code) {
          await requireAvailableSubjectCode(tx, subject.familyId, code, subject.id);
          if (family.code.toUpperCase() === "TPAT" && subjectGroup?.code.toUpperCase() === subject.code.toUpperCase()) {
            const settingKey = subjectGroupRootKey(subjectGroup.id);
            await tx.webbSystemSetting.createMany({
              data: [{ settingKey, value: subject.id, updatedById: actor }], skipDuplicates: true,
            });
          }
        }
        payload = { code, name };
        action = code === subject.code ? "Renamed WebB exam subject" : "Updated WebB exam subject code and name";
      } else {
        if (subject.visibility === data.visibility) return row;
        if (subject.visibility === "RETIRED" || (data.visibility === "DRAFT" && subject.visibility !== "HIDDEN")) {
          throw new Error("WEBB_TAXONOMY_SUBJECT_VISIBILITY_CHANGED");
        }
        payload = { visibility: data.visibility };
        action = data.visibility === "HIDDEN" ? "Hid WebB exam subject" : "Restored WebB exam subject to draft";
      }
      const saved = await tx.webbSubject.update({ where: { id: subject.id }, data: payload, include: subjectCount });
      await tx.webbAuditLog.create({ data: {
        time: new Date().toISOString(), actor, action, target: subject.id,
      } });
      return saved;
    }
    if (entity === "officialExamBlueprints") {
      const created: { families: number; groups: number; subjects: number } = { families: 0, groups: 0, subjects: 0 };
      for (const [familyPosition, blueprint] of OFFICIAL_EXAM_FAMILY_BLUEPRINTS.entries()) {
        const existingFamily = await tx.webbExamFamily.findUnique({ where: { code: blueprint.code }, select: { id: true } });
        const family = existingFamily
          ? existingFamily
          : await tx.webbExamFamily.create({ data: {
            id: randomUUID(), code: blueprint.code, name: blueprint.name,
            description: blueprint.description, position: familyPosition + 2, visibility: "DRAFT",
          }, select: { id: true } });
        if (!existingFamily) created.families += 1;
        for (const [groupPosition, groupBlueprint] of blueprint.groups.entries()) {
          const existingGroup = await tx.webbSubjectGroup.findUnique({
            where: { familyId_code: { familyId: family.id, code: groupBlueprint.code } }, select: { id: true },
          });
          const group = existingGroup
            ? existingGroup
            : await tx.webbSubjectGroup.create({ data: {
              id: randomUUID(), familyId: family.id, code: groupBlueprint.code,
              name: groupBlueprint.name, description: groupBlueprint.description,
              position: groupPosition + 1, visibility: "DRAFT",
            }, select: { id: true } });
          if (!existingGroup) created.groups += 1;
          for (const [subjectPosition, subjectBlueprint] of groupBlueprint.subjects.entries()) {
            const existingSubject = await tx.webbSubject.findUnique({
              where: { familyId_code: { familyId: family.id, code: subjectBlueprint.code } }, select: { id: true },
            });
            if (existingSubject) continue;
            await tx.webbSubject.create({ data: {
              id: randomUUID(), familyId: family.id, subjectGroupId: group.id,
              code: subjectBlueprint.code, name: subjectBlueprint.name,
              description: subjectBlueprint.description, position: subjectPosition + 1, visibility: "DRAFT",
            } });
            created.subjects += 1;
          }
        }
        for (const [subjectPosition, subjectBlueprint] of blueprint.subjects.entries()) {
          const existingSubject = await tx.webbSubject.findUnique({
            where: { familyId_code: { familyId: family.id, code: subjectBlueprint.code } }, select: { id: true },
          });
          if (existingSubject) continue;
          await tx.webbSubject.create({ data: {
            id: randomUUID(), familyId: family.id, subjectGroupId: null,
            code: subjectBlueprint.code, name: subjectBlueprint.name,
            description: subjectBlueprint.description, position: subjectPosition + 1, visibility: "DRAFT",
          } });
          created.subjects += 1;
        }
      }
      await tx.webbAuditLog.create({ data: {
        time: new Date().toISOString(), actor,
        action: "Created missing official WebB exam taxonomy as Draft",
        target: "TPAT,ALEVEL,NETSAT",
      } });
      return created;
    }
    if (entity === "group" || entity === "subject") {
      const family = await tx.webbExamFamily.findUnique({ where: { id: data.familyId }, select: { id: true } });
      if (!family) throw new Error("WEBB_TAXONOMY_FAMILY_NOT_FOUND");
    }
    if (entity === "subject" && data.subjectGroupId) {
      const group = await tx.webbSubjectGroup.findFirst({ where: { id: data.subjectGroupId, familyId: data.familyId }, select: { id: true } });
      if (!group) throw new Error("WEBB_TAXONOMY_GROUP_NOT_FOUND");
    }
    let saved;
    if (entity === "family") {
      const { purchaseDisplay, alevelDurationMinutes, ...familyData } = data;
      const payload = { ...familyData, description: data.description || null };
      const previous = update ? await tx.webbExamFamily.findUnique({
        where: { id: id! }, select: { code: true, visibility: true },
      }) : null;
      const isTgat = payload.code.toUpperCase() === "TGAT";
      if (previous && (previous.code.toUpperCase() === "TGAT") !== isTgat && !canPublish) {
        throw new ExamDurationSettingsError(403, "ไม่มีสิทธิ์เปลี่ยนประเภทที่ใช้เวลาสอบกลาง TGAT");
      }
      if (isTgat && payload.visibility && payload.visibility !== (previous?.visibility ?? "DRAFT") && !canPublish) {
        throw new Error("WEBB_TGAT_FAMILY_PUBLISH_FORBIDDEN");
      }
      saved = update
        ? await tx.webbExamFamily.update({ where: { id: id! }, data: payload })
        : await tx.webbExamFamily.create({ data: { id: randomUUID(), ...payload } });
      if (alevelDurationMinutes !== undefined) {
        if (!previous || paidDurationSettingKey({ family: previous }) !== ALEVEL_DURATION_SETTING_KEY ||
          paidDurationSettingKey({ family: saved }) !== ALEVEL_DURATION_SETTING_KEY) {
          throw new TypeError("ตั้งเวลาสอบกลางได้เฉพาะหมวด A-Level");
        }
        await savePaidDuration(tx, { key: ALEVEL_DURATION_SETTING_KEY, familyId: saved.id, durationMinutes: alevelDurationMinutes, actor, canPublish });
      }
      if (purchaseDisplay) {
        const key = examFamilyDisplaySettingKey(saved);
        let display = purchaseDisplay;
        if (purchaseDisplay.durationMinutes === undefined) {
          if (!SUBJECT_CATALOG_FAMILY_CODES.includes(payload.code.toUpperCase().replaceAll("-", ""))) throw new TypeError("กรุณาระบุเวลาสอบและจำนวนข้อ");
          const previousDisplay = await tx.webbSystemSetting.findUnique({ where: { settingKey: key }, select: { value: true } });
          const previous = purchaseDisplaySettingsSchema.safeParse(previousDisplay?.value);
          if (previous.success) display = { ...previous.data, ...purchaseDisplay };
        } else if (isTgat) {
          await validateTgatDurationChange(tx, purchaseDisplay.durationMinutes, canPublish);
        }
        await tx.webbSystemSetting.upsert({ where: { settingKey: key }, create: { settingKey: key, value: display, updatedById: actor }, update: { value: display, updatedById: actor } });
      }
    } else if (entity === "group") {
      const { familyId, ...fields } = data;
      const payload = { ...fields, description: fields.description || null };
      saved = update
        ? await tx.webbSubjectGroup.update({ where: { id: id!, familyId }, data: payload })
        : await tx.webbSubjectGroup.create({ data: { id: randomUUID(), familyId, ...payload } });
    } else {
      const { familyId, ...fields } = data;
      const payload = { ...fields, description: fields.description || null };
      if (!update) await requireAvailableSubjectCode(tx, familyId, fields.code);
      saved = update
        ? await tx.webbSubject.update({ where: { id: id!, familyId }, data: payload })
        : await tx.webbSubject.create({ data: { id: randomUUID(), familyId, ...payload }, include: subjectCount });
    }
    await tx.webbAuditLog.create({ data: { time: new Date().toISOString(), actor, action: `${update ? "Updated" : "Created"} WebB ${entity}`, target: saved.id } });
    return saved;
  }, { isolationLevel: "Serializable" });
}

async function mutate(request: Request, update: boolean) {
  if (!hasWebbSameOrigin(request)) return Response.json({ ok: false, error: "Invalid request origin" }, { status: 403 });
  const access = await authorizeWebbAdmin(update ? "catalog.update" : "catalog.create");
  if (!access.ok) return Response.json({ ok: false, error: access.error }, { status: access.status });
  try {
    const body = update ? await readCatalogImagePatch(request, access.userId, familyImageBody) : await request.json().catch(() => null);
    const requiresPublishCheck = body?.entity === "family" || body?.entity === "familyPublication" || (body?.entity === "subjectName" &&
      (body.data?.durationMinutes !== undefined || body.data?.questionCount !== undefined));
    const canPublish = requiresPublishCheck && (await authorizeWebbAdmin("exam.publish")).ok;
    if (body?.entity === "familyPublication" && !canPublish) {
      return Response.json({ ok: false, error: "ไม่มีสิทธิ์เผยแพร่หมวด TGAT" }, { status: 403 });
    }
    const data = await writeTaxonomy(body, update, access.userId, canPublish);
    return Response.json({ ok: true, data }, { status: update ? 200 : 201 });
  } catch (error) {
    if (error instanceof UploadChunkError) return Response.json({ ok: false, error: error.message }, { status: error.status });
    if (error instanceof ExamDurationSettingsError) return Response.json({ ok: false, error: error.message }, { status: error.status });
    if (error instanceof TypeError) return Response.json({ ok: false, error: error.message }, { status: 400 });
    if (error instanceof Error && error.message === "WEBB_TGAT_FAMILY_NOT_FOUND") return Response.json({ ok: false, error: "ไม่พบหมวด TGAT" }, { status: 404 });
    if (error instanceof Error && error.message === "WEBB_TGAT_FAMILY_NOT_PUBLISHABLE") return Response.json({ ok: false, error: "เผยแพร่ได้เฉพาะหมวดฉบับร่างหรือเร็ว ๆ นี้ กรุณาโหลดสถานะล่าสุด" }, { status: 409 });
    if (error instanceof Error && error.message === "WEBB_TGAT_FAMILY_PUBLISH_FORBIDDEN") return Response.json({ ok: false, error: "ไม่มีสิทธิ์เปลี่ยนสถานะเผยแพร่หมวด TGAT" }, { status: 403 });
    if (error instanceof Error && error.message === "WEBB_TAXONOMY_SUBJECT_NOT_FOUND") return Response.json({ ok: false, error: "ไม่พบวิชาย่อย" }, { status: 404 });
    if (error instanceof Error && error.message === "WEBB_TAXONOMY_SUBJECT_CODE_EXISTS") return Response.json({ ok: false, error: "รหัสวิชานี้ซ้ำกับวิชาในประเภทสอบเดียวกัน" }, { status: 409 });
    if (error instanceof Error && error.message === "WEBB_TAXONOMY_SUBJECT_VISIBILITY_CHANGED") return Response.json({ ok: false, error: "สถานะวิชาเปลี่ยนแล้ว กรุณาโหลดข้อมูลล่าสุด" }, { status: 409 });
    if (error instanceof Error && error.message === "WEBB_TAXONOMY_FAMILY_NOT_FOUND") return Response.json({ ok: false, error: "Family not found" }, { status: 422 });
    if (error instanceof Error && error.message === "WEBB_TAXONOMY_GROUP_NOT_FOUND") return Response.json({ ok: false, error: "Subject group does not belong to this family" }, { status: 422 });
    if (typeof error === "object" && error !== null && "code" in error && error.code === "P2025") return Response.json({ ok: false, error: "Taxonomy entity not found" }, { status: 404 });
    if (typeof error === "object" && error !== null && "code" in error && error.code === "P2002") return Response.json({ ok: false, error: "Taxonomy code already exists in this scope" }, { status: 409 });
    if (typeof error === "object" && error !== null && "code" in error && error.code === "P2034") return Response.json({ ok: false, error: "ข้อมูลถูกแก้ไขพร้อมกัน กรุณาลองอีกครั้ง" }, { status: 409 });
    return Response.json({ ok: false, error: "Unable to persist WebB taxonomy; verify approved taxonomy migration" }, { status: 503 });
  }
}

export async function POST(request: Request) { return mutate(request, false); }
export async function PATCH(request: Request) { return mutate(request, true); }

export async function DELETE(request: Request) {
  if (!hasWebbSameOrigin(request)) return Response.json({ ok: false, error: "Invalid request origin" }, { status: 403 });
  const access = await authorizeWebbAdmin("catalog.update");
  if (!access.ok) return Response.json({ ok: false, error: access.error }, { status: access.status });
  const params = new URL(request.url).searchParams;
  const target = z.object({ familyId: taxonomyId, subjectId: taxonomyId }).safeParse({
    familyId: params.get("familyId"), subjectId: params.get("subjectId"),
  });
  if (!target.success) return Response.json({ ok: false, error: "ข้อมูลวิชาย่อยไม่ถูกต้อง" }, { status: 400 });
  const { familyId, subjectId } = target.data;
  const blocked = () => Response.json({ ok: false, error: "วิชานี้มีชุดสอบผูกอยู่ ให้ซ่อนวิชาเพื่อเก็บข้อมูลชุดสอบและประวัติเดิม" }, { status: 409 });

  try {
    const outcome = await webbPrisma.$transaction(async (tx) => {
      const family = await tx.webbExamFamily.findFirst({ where: { id: familyId, ...subjectCatalogFamily }, select: { id: true } });
      if (!family) return "missing";
      const subject = await tx.webbSubject.findUnique({ where: { id: subjectId }, include: subjectCount });
      if (!subject) return "deleted";
      if (subject.familyId !== familyId) return "missing";
      if (subject._count.examSets) return "blocked";

      await tx.webbSubject.delete({ where: { id: subjectId, familyId } });
      await tx.webbSystemSetting.deleteMany({ where: { settingKey: subjectDisplayQuestionCountKey(subject.id) } });
      if (subject.subjectGroupId) {
        await tx.webbSystemSetting.deleteMany({ where: { settingKey: subjectGroupRootKey(subject.subjectGroupId), value: { equals: subject.id } } });
      }
      await tx.webbAuditLog.create({ data: {
        time: new Date().toISOString(), actor: access.userId, action: "Deleted WebB exam subject", target: subjectId,
      } });
      return "deleted";
    }, { isolationLevel: "Serializable" });
    if (outcome === "missing") return Response.json({ ok: false, error: "ไม่พบวิชาย่อยในประเภทสอบนี้" }, { status: 404 });
    if (outcome === "blocked") return blocked();
    return Response.json({ ok: true, data: { id: subjectId } });
  } catch (error) {
    if (typeof error === "object" && error !== null && "code" in error) {
      if (error.code === "P2003") return blocked();
      if (error.code === "P2034" || error.code === "P2025") return Response.json({ ok: false, error: "ข้อมูลวิชาเปลี่ยนแล้ว กรุณาโหลดข้อมูลล่าสุด" }, { status: 409 });
    }
    return Response.json({ ok: false, error: "ลบวิชาย่อยไม่สำเร็จ กรุณาลองใหม่" }, { status: 503 });
  }
}

export async function PUT(request: Request) {
  return receiveCatalogImageChunk(request, familyImageBody);
}
