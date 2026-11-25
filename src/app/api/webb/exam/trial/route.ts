import { z } from "zod";
import { getWebbStudentIdentity, isSameOriginMutation } from "@/server/webb/student-auth";
import { webbPrisma } from "@/server/webb/prisma";
import { buildTrialRuntime, createTrialActiveKey, createTrialEntryKey, trialAttemptInclude } from "@/server/webb/trial-attempt-service";
import { getWebbAttemptDeadlineState } from "@/server/webb/exam-attempt-deadline";
import { createGuestTrialActiveKey, resolveTrialAttemptOwner } from "@/server/webb/trial-guest-session";

export const runtime = "nodejs";
const querySchema = z.object({
  product: z.string().regex(/^[A-Za-z0-9_-]{1,64}$/),
  set: z.string().min(1).max(120),
  entryId: z.string().uuid().optional(),
});

export async function POST(request: Request) {
  if (!isSameOriginMutation(request)) return Response.json({ ok: false, error: "คำขอไม่ถูกต้อง" }, { status: 403 });
  const identity = await getWebbStudentIdentity(request);
  const { setCookie } = resolveTrialAttemptOwner(request, identity?.student.id, true);
  const headers = new Headers({ "Cache-Control": "private, no-store" });
  if (setCookie) headers.set("Set-Cookie", setCookie);
  return Response.json({ ok: true, data: null }, { headers });
}

export async function GET(request: Request) {
  const identity = await getWebbStudentIdentity(request);
  const owner = resolveTrialAttemptOwner(request, identity?.student.id).owner;
  if (!owner) return Response.json({ ok: false, error: "Trial session required" }, { status: 401 });
  const url = new URL(request.url);
  const parsed = querySchema.safeParse({
    product: url.searchParams.get("product") ?? "",
    set: url.searchParams.get("set") ?? "A",
    entryId: url.searchParams.get("entryId") ?? undefined,
  });
  if (!parsed.success) return Response.json({ ok: false, error: "ข้อมูลข้อสอบทดลองไม่ถูกต้อง" }, { status: 400 });
  const activeKey = owner.studentId
    ? createTrialActiveKey(owner.studentId, parsed.data.product, parsed.data.set)
    : createGuestTrialActiveKey(owner.guestSessionHash!, parsed.data.product, parsed.data.set);
  try {
    const attempt = await webbPrisma.webbTrialAttempt.findFirst({
      where: { activeKey, ...owner, ...(parsed.data.entryId ? { entryKey: createTrialEntryKey(activeKey, parsed.data.entryId) } : {}) },
      include: trialAttemptInclude,
    });
    if (!attempt) return url.searchParams.get("optional") === "1"
      ? Response.json({ ok: true, data: null }, { headers: { "Cache-Control": "private, no-store" } })
      : Response.json({ ok: false, error: "ไม่พบรอบสอบทดลองที่กำลังทำ" }, { status: 404 });
    if (attempt.status !== "in_progress") return Response.json({ ok: false, error: "รอบสอบทดลองนี้สิ้นสุดแล้ว" }, { status: 409 });
    if (getWebbAttemptDeadlineState(attempt.status, attempt.deadlineAt, new Date()) === "expired") {
      if (url.searchParams.get("optional") === "1") {
        return Response.json({ ok: true, data: null }, { headers: { "Cache-Control": "private, no-store" } });
      }
      await webbPrisma.webbTrialAttempt.updateMany({
        where: { id: attempt.id, ...owner, status: "in_progress", updatedAt: attempt.updatedAt },
        data: { status: "expired", expiredAt: new Date(), activeKey: null },
      });
      return Response.json({ ok: false, error: "หมดเวลาสอบทดลองแล้ว; ระบบเก็บคำตอบที่บันทึกล่าสุดไว้" }, { status: 409 });
    }
    const data = await buildTrialRuntime(attempt);
    return Response.json({ ok: true, data }, { headers: { "Cache-Control": "private, no-store" } });
  } catch {
    return Response.json({ ok: false, error: "โหลดข้อสอบทดลองจากระบบไม่สำเร็จ" }, { status: 503 });
  }
}
