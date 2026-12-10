import { randomUUID } from "node:crypto";
import { authorizeWebbAdmin } from "@/server/webb/permissions";
import { webbPrisma } from "@/server/webb/prisma";
import { hasWebbSameOrigin } from "@/server/webb/request-security";

export const runtime = "nodejs";

type CreateExamSetInput = {
  name?: unknown;
  familyId?: unknown;
  subjectId?: unknown;
  durationMinutes?: unknown;
  isActive?: unknown;
};

const text = (value: unknown): value is string => typeof value === "string" && !!value.trim();

export async function POST(request: Request) {
  if (!hasWebbSameOrigin(request)) return Response.json({ ok: false, error: "Invalid request origin" }, { status: 403 });
  const access = await authorizeWebbAdmin("catalog.create");
  if (!access.ok) return Response.json({ ok: false, error: access.error }, { status: access.status });

  const body = await request.json().catch(() => null) as CreateExamSetInput | null;
  const name = text(body?.name) ? body.name.trim() : "";
  const rawFamilyId = text(body?.familyId) ? body.familyId.trim() : "";
  const rawSubjectId = text(body?.subjectId) ? body.subjectId.trim() : "";
  const durationMinutes = typeof body?.durationMinutes === "number" && Number.isInteger(body.durationMinutes) && body.durationMinutes > 0
    ? body.durationMinutes
    : 180;
  const isActive = typeof body?.isActive === "boolean" ? body.isActive : true;

  if (!body || !name || name.length > 120 || Boolean(rawFamilyId) === Boolean(rawSubjectId)) {
    return Response.json({ ok: false, error: "ข้อมูล Exam Set ไม่ถูกต้อง" }, { status: 400 });
  }

  try {
    const examSet = await webbPrisma.$transaction(async (tx) => {
      let resolvedFamilyId: string | null = null;
      let resolvedSubjectId: string | null = null;

      if (rawFamilyId) {
        const family = await tx.webbExamFamily.findFirst({
          where: {
            OR: [
              { id: rawFamilyId },
              { code: rawFamilyId.toUpperCase() },
              { code: rawFamilyId.toLowerCase() },
            ],
          },
          select: { id: true, code: true },
        });
        if (!family) throw new Error("WEBB_EXAM_SET_FAMILY_NOT_FOUND");
        resolvedFamilyId = family.id;
      } else {
        const identity = { id: true, code: true } as const;
        const subject = await tx.webbSubject.findUnique({ where: { id: rawSubjectId }, select: identity }) ?? await tx.webbSubject.findFirst({
          where: {
            OR: [
              { code: rawSubjectId.toUpperCase() },
              { code: rawSubjectId.toLowerCase() },
            ],
          },
          select: identity,
        });
        if (!subject) throw new Error("WEBB_EXAM_SET_SUBJECT_NOT_FOUND");
        resolvedSubjectId = subject.id;
      }

      const parent = resolvedFamilyId ? { familyId: resolvedFamilyId } : { subjectId: resolvedSubjectId! };

      const existingDuplicate = await tx.webbExamSet.findFirst({
        where: {
          ...parent,
          name: { equals: name, mode: "insensitive" },
        },
        select: { id: true },
      });
      if (existingDuplicate) {
        throw new Error("WEBB_EXAM_SET_NAME_EXISTS");
      }

      const last = await tx.webbExamSet.findFirst({
        where: parent,
        orderBy: [{ position: "desc" }, { id: "desc" }],
        select: { position: true },
      });
      const position = (last?.position ?? 0) + 1;

      const generatedCode = `set-${randomUUID()}`;
      const newSetId = randomUUID();

      const created = await tx.webbExamSet.create({
        data: {
          id: newSetId,
          code: generatedCode,
          name,
          durationMinutes,
          isActive,
          ...parent,
          position,
        },
      });

      await tx.webbAuditLog.create({
        data: {
          time: new Date().toISOString(),
          actor: access.userId,
          action: "Created WebB Exam Set",
          target: newSetId,
        },
      });

      return created;
    }, { isolationLevel: "Serializable" });

    return Response.json({ ok: true, data: examSet }, { status: 201 });
  } catch (error) {
    if (error instanceof Error && error.message === "WEBB_EXAM_SET_FAMILY_NOT_FOUND") {
      return Response.json({ ok: false, error: "ไม่พบหมวดวิชาที่เลือก" }, { status: 404 });
    }
    if (error instanceof Error && error.message === "WEBB_EXAM_SET_SUBJECT_NOT_FOUND") {
      return Response.json({ ok: false, error: "ไม่พบวิชาที่เลือก" }, { status: 404 });
    }
    if (error instanceof Error && error.message === "WEBB_EXAM_SET_NAME_EXISTS") {
      return Response.json({ ok: false, error: `ชื่อชุดสอบ "${name}" มีอยู่แล้วในหมวด/วิชานี้` }, { status: 409 });
    }
    if (typeof error === "object" && error !== null && "code" in error && (error.code === "P2002" || error.code === "P2034")) {
      return Response.json({ ok: false, error: "ชื่อหรือรหัสชุดสอบซ้ำกับรายการอื่นในระบบ หรือลำดับชุดสอบเปลี่ยนระหว่างบันทึก" }, { status: 409 });
    }
    return Response.json({ ok: false, error: "สร้าง Exam Set ไม่สำเร็จ กรุณาลองใหม่" }, { status: 503 });
  }
}
