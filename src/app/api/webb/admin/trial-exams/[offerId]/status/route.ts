import { z } from "zod";
import { authorizeWebbAdmin } from "@/server/webb/permissions";
import { webbPrisma } from "@/server/webb/prisma";
import { hasWebbSameOrigin } from "@/server/webb/request-security";
import { isSerializationConflict } from "@/server/webb/order-idempotency-core";
import { TrialExamStatusError, setTrialExamStatus } from "@/server/webb/admin-trial-exam-status";

export const runtime = "nodejs";
const schema = z.object({
  status: z.enum(["ACTIVE", "INACTIVE", "RETIRED", "RESTORE"]),
  examSetId: z.string().trim().min(1).max(128).optional(),
}).strict();

export async function PATCH(request: Request, { params }: { params: Promise<{ offerId: string }> }) {
  if (!hasWebbSameOrigin(request)) return Response.json({ ok: false, error: "Invalid request origin" }, { status: 403 });
  const access = await authorizeWebbAdmin("catalog.update");
  if (!access.ok) return Response.json({ ok: false, error: access.error }, { status: access.status });
  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return Response.json({ ok: false, error: "สถานะชุดทดลองไม่ถูกต้อง" }, { status: 400 });
  const { offerId } = await params;

  try {
    const data = await webbPrisma.$transaction(
      (tx) => setTrialExamStatus(tx, { ...parsed.data, offerId, actor: access.userId }),
      { isolationLevel: "Serializable", timeout: 15000 },
    );
    return Response.json({ ok: true, data });
  } catch (error) {
    if (error instanceof TrialExamStatusError) return Response.json({ ok: false, error: error.message }, { status: error.status });
    if (isSerializationConflict(error)) {
      return Response.json({ ok: false, error: "ชุดทดลองถูกเปลี่ยนพร้อมกัน กรุณาตรวจรายการล่าสุด" }, { status: 409 });
    }
    return Response.json({ ok: false, error: "เปลี่ยนสถานะชุดทดลองไม่สำเร็จ" }, { status: 503 });
  }
}
