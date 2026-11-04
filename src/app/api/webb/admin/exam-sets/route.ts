import { randomUUID } from "node:crypto";
import { authorizeWebbAdmin } from "@/server/webb/permissions";
import { webbPrisma } from "@/server/webb/prisma";
import { hasWebbSameOrigin } from "@/server/webb/request-security";

export const runtime = "nodejs";

type CreateExamSetInput = {
  name?: unknown;
  familyId?: unknown;
  subjectId?: unknown;
};

const text = (value: unknown): value is string => typeof value === "string" && !!value.trim();

export async function POST(request: Request) {
  if (!hasWebbSameOrigin(request)) return Response.json({ ok: false, error: "Invalid request origin" }, { status: 403 });
  const access = await authorizeWebbAdmin("catalog.create");
  if (!access.ok) return Response.json({ ok: false, error: access.error }, { status: access.status });

  const body = await request.json().catch(() => null) as CreateExamSetInput | null;
  const name = text(body?.name) ? body.name.trim() : "";
  const familyId = text(body?.familyId) ? body.familyId.trim() : "";
  const subjectId = text(body?.subjectId) ? body.subjectId.trim() : "";
  if (!body || !name || name.length > 120 || Boolean(familyId) === Boolean(subjectId)) {
    return Response.json({ ok: false, error: "ข้อมูล Exam Set ไม่ถูกต้อง" }, { status: 400 });
  }

  try {
    const examSet = await webbPrisma.$transaction(async (tx) => {
      if (familyId) {
        const family = await tx.webbExamFamily.findUnique({ where: { id: familyId }, select: { id: true } });
        if (!family) throw new Error("WEBB_EXAM_SET_FAMILY_NOT_FOUND");
      } else {
        const subject = await tx.webbSubject.findUnique({ where: { id: subjectId }, select: { id: true } });
        if (!subject) throw new Error("WEBB_EXAM_SET_SUBJECT_NOT_FOUND");
      }

      const parent = familyId ? { familyId } : { subjectId };
      const last = await tx.webbExamSet.findFirst({
        where: parent,
        orderBy: [{ position: "desc" }, { id: "desc" }],
        select: { position: true },
      });
      const position = (last?.position ?? 0) + 1;
      return tx.webbExamSet.create({
        data: {
          id: randomUUID(),
          code: `set-${randomUUID()}`,
          name,
          ...parent,
          position,
        },
      });
    }, { isolationLevel: "Serializable" });
    return Response.json({ ok: true, data: examSet }, { status: 201 });
  } catch (error) {
    if (error instanceof Error && error.message === "WEBB_EXAM_SET_FAMILY_NOT_FOUND") {
      return Response.json({ ok: false, error: "ไม่พบหมวดวิชาที่เลือก" }, { status: 404 });
    }
    if (error instanceof Error && error.message === "WEBB_EXAM_SET_SUBJECT_NOT_FOUND") {
      return Response.json({ ok: false, error: "ไม่พบวิชาที่เลือก" }, { status: 404 });
    }
    if (typeof error === "object" && error !== null && "code" in error && (error.code === "P2002" || error.code === "P2034")) {
      return Response.json({ ok: false, error: "ลำดับชุดสอบเปลี่ยนระหว่างบันทึก กรุณาโหลดข้อมูลใหม่" }, { status: 409 });
    }
    return Response.json({ ok: false, error: "สร้าง Exam Set ไม่สำเร็จ กรุณาลองใหม่" }, { status: 503 });
  }
}
