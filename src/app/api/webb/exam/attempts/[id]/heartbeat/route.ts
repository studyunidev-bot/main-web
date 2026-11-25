import { getWebbStudentIdentity, isSameOriginMutation } from "@/server/webb/student-auth";
import { webbPrisma } from "@/server/webb/prisma";

export const runtime = "nodejs";

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  if (!isSameOriginMutation(request)) return Response.json({ ok: false, error: "คำขอไม่ถูกต้อง" }, { status: 403 });
  const identity = await getWebbStudentIdentity(request);
  if (!identity) return Response.json({ ok: false, error: "Authentication required" }, { status: 401 });
  const { id } = await context.params;
  try {
    // A heartbeat must not change updatedAt: answer saves use it as their revision.
    const changed = await webbPrisma.$executeRaw`
      UPDATE "webb_attempts" AS a SET "lastSeenAt" = NOW()
      FROM "webb_purchases" AS p, "webb_orders" AS o
      WHERE a.id = ${id} AND a."purchaseId" = p.id AND p."orderId" = o.id
        AND p."studentId" = ${identity.student.id} AND o.status = 'PAID'
        AND a.status = 'in_progress'
        AND NOT EXISTS (SELECT 1 FROM "webb_purchase_revocations" AS r WHERE r."purchaseId" = p.id)
    `;
    if (changed !== 1) return Response.json({ ok: false, error: "รอบสอบสิ้นสุดแล้ว" }, { status: 409 });
    return Response.json({ ok: true, data: null }, { headers: { "Cache-Control": "private, no-store" } });
  } catch {
    return Response.json({ ok: false, error: "ไม่สามารถตรวจการเชื่อมต่อรอบสอบได้" }, { status: 503 });
  }
}
