import { randomUUID } from "node:crypto";
import { z } from "zod";
import { authorizeWebbAdmin } from "@/server/webb/permissions";
import { hasWebbSameOrigin } from "@/server/webb/request-security";
import { webbPrisma } from "@/server/webb/prisma";
import { OFFICIAL_EXAM_FAMILY_BLUEPRINTS } from "@/components/webb/admin/official-exam-family-blueprints";
import { SUBJECT_CATALOG_FAMILY_CODES } from "@/components/webb/catalog-family-list";
import { examDisplaySettingsSchema, ExamDurationSettingsError, examFamilyDisplaySettingKey, validateTgatDurationChange } from "@/server/webb/tgat-exam-settings";

const visibility = z.enum(["DRAFT", "COMING_SOON", "AVAILABLE", "HIDDEN", "RETIRED"]);
const taxonomyName = z.string().trim().min(1).max(120);
const taxonomyFields = { code: z.string().trim().min(2).max(40).regex(/^[a-zA-Z0-9_-]+$/), name: taxonomyName, description: z.string().trim().max(1000).default(""), position: z.number().int().min(0).default(0), visibility };
const familyInput = z.object({
  ...taxonomyFields,
  homeSubtitle: z.string().trim().max(240).default(""),
  purchaseDisplay: examDisplaySettingsSchema.optional(),
  homeCoverImage: z.string().max(11_200_000).nullable().default(null)
    .refine((value) => value === null || /^data:image\/webp;base64,[A-Za-z0-9+/]*={0,2}$/.test(value), "Image must be a compressed WebP data URL"),
}).strict();
const groupInput = z.object({ ...taxonomyFields, familyId: z.string().min(1) }).strict();
const subjectInput = z.object({ ...taxonomyFields, familyId: z.string().min(1), subjectGroupId: z.string().min(1).nullable().default(null) }).strict();
const mutationSchema = z.discriminatedUnion("entity", [
  z.object({ entity: z.literal("family"), id: z.string().optional(), data: familyInput }).strict(),
  z.object({ entity: z.literal("group"), id: z.string().optional(), data: groupInput }).strict(),
  z.object({ entity: z.literal("subject"), id: z.string().optional(), data: subjectInput }).strict(),
  z.object({ entity: z.literal("subjectName"), id: z.string().trim().min(1).max(128), data: z.object({ name: taxonomyName }).strict() }).strict(),
  z.object({ entity: z.literal("officialExamBlueprints"), data: z.object({}).strict() }).strict(),
]);

async function readTaxonomy(db: typeof webbPrisma, filters: { familyId?: string; visibility?: z.infer<typeof visibility>; q?: string }) {
  const matches = filters.q ? [
    { code: { contains: filters.q, mode: "insensitive" as const } },
    { name: { contains: filters.q, mode: "insensitive" as const } },
    { description: { contains: filters.q, mode: "insensitive" as const } },
  ] : undefined;
  const childWhere = { ...(filters.visibility ? { visibility: filters.visibility } : {}), ...(matches ? { OR: matches } : {}) };
  return db.webbExamFamily.findMany({
    where: {
      ...(filters.familyId ? { id: filters.familyId } : {}),
      ...(filters.visibility ? { visibility: filters.visibility } : {}),
      ...(matches ? { OR: [...matches, { groups: { some: childWhere } }, { subjects: { some: childWhere } }] } : {}),
    },
    include: {
      groups: { where: childWhere, orderBy: [{ position: "asc" }, { name: "asc" }] },
      subjects: { where: childWhere, orderBy: [{ position: "asc" }, { name: "asc" }] },
    },
    orderBy: [{ position: "asc" }, { name: "asc" }],
  });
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
  if (entity === "officialExamBlueprints" && update) throw new TypeError("Official taxonomy blueprints can only be added with POST");
  if (entity !== "officialExamBlueprints" && update && !parsed.data.id) throw new TypeError("Entity id is required for update");
  if (entity !== "officialExamBlueprints" && !update && parsed.data.id) throw new TypeError("Entity id cannot be supplied when creating");
  const id = entity === "officialExamBlueprints" ? undefined : parsed.data.id;
  return webbPrisma.$transaction(async (tx) => {
    if (entity === "subjectName") {
      const subject = await tx.webbSubject.findUnique({
        where: { id: id!, family: { code: { in: [...SUBJECT_CATALOG_FAMILY_CODES, "A-LEVEL"], mode: "insensitive" } } },
      });
      if (!subject) throw new Error("WEBB_TAXONOMY_SUBJECT_NOT_FOUND");
      if (subject.name === data.name) return subject;
      const saved = await tx.webbSubject.update({ where: { id: subject.id }, data: { name: data.name } });
      await tx.webbAuditLog.create({ data: {
        time: new Date().toISOString(), actor, action: "Renamed WebB exam subject", target: subject.id,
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
      const { purchaseDisplay, ...familyData } = data;
      const payload = { ...familyData, description: data.description || null };
      const previous = update ? await tx.webbExamFamily.findUnique({ where: { id: id! }, select: { code: true } }) : null;
      const isTgat = payload.code.toUpperCase() === "TGAT";
      if (previous && (previous.code.toUpperCase() === "TGAT") !== isTgat && !canPublish) {
        throw new ExamDurationSettingsError(403, "ไม่มีสิทธิ์เปลี่ยนประเภทที่ใช้เวลาสอบกลาง TGAT");
      }
      saved = update
        ? await tx.webbExamFamily.update({ where: { id: id! }, data: payload })
        : await tx.webbExamFamily.create({ data: { id: randomUUID(), ...payload } });
      if (purchaseDisplay) {
        const key = examFamilyDisplaySettingKey(saved);
        if (isTgat) await validateTgatDurationChange(tx, purchaseDisplay.durationMinutes, canPublish);
        await tx.webbSystemSetting.upsert({ where: { settingKey: key }, create: { settingKey: key, value: purchaseDisplay, updatedById: actor }, update: { value: purchaseDisplay, updatedById: actor } });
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
      saved = update
        ? await tx.webbSubject.update({ where: { id: id!, familyId }, data: payload })
        : await tx.webbSubject.create({ data: { id: randomUUID(), familyId, ...payload } });
    }
    await tx.webbAuditLog.create({ data: { time: new Date().toISOString(), actor, action: `${update ? "Updated" : "Created"} WebB ${entity}`, target: saved.id } });
    return saved;
  }, { isolationLevel: "Serializable" });
}

async function mutate(request: Request, update: boolean) {
  if (!hasWebbSameOrigin(request)) return Response.json({ ok: false, error: "Invalid request origin" }, { status: 403 });
  const access = await authorizeWebbAdmin(update ? "catalog.update" : "catalog.create");
  if (!access.ok) return Response.json({ ok: false, error: access.error }, { status: access.status });
  const body = await request.json().catch(() => null);
  try {
    const canPublish = body?.entity === "family" && (await authorizeWebbAdmin("exam.publish")).ok;
    const data = await writeTaxonomy(body, update, access.userId, canPublish);
    return Response.json({ ok: true, data }, { status: update ? 200 : 201 });
  } catch (error) {
    if (error instanceof ExamDurationSettingsError) return Response.json({ ok: false, error: error.message }, { status: error.status });
    if (error instanceof TypeError) return Response.json({ ok: false, error: error.message }, { status: 400 });
    if (error instanceof Error && error.message === "WEBB_TAXONOMY_SUBJECT_NOT_FOUND") return Response.json({ ok: false, error: "ไม่พบวิชาย่อย" }, { status: 404 });
    if (error instanceof Error && error.message === "WEBB_TAXONOMY_FAMILY_NOT_FOUND") return Response.json({ ok: false, error: "Family not found" }, { status: 422 });
    if (error instanceof Error && error.message === "WEBB_TAXONOMY_GROUP_NOT_FOUND") return Response.json({ ok: false, error: "Subject group does not belong to this family" }, { status: 422 });
    if (typeof error === "object" && error !== null && "code" in error && error.code === "P2025") return Response.json({ ok: false, error: "Taxonomy entity not found" }, { status: 404 });
    if (typeof error === "object" && error !== null && "code" in error && error.code === "P2002") return Response.json({ ok: false, error: "Taxonomy code already exists in this scope" }, { status: 409 });
    return Response.json({ ok: false, error: "Unable to persist WebB taxonomy; verify approved taxonomy migration" }, { status: 503 });
  }
}

export async function POST(request: Request) { return mutate(request, false); }
export async function PATCH(request: Request) { return mutate(request, true); }
