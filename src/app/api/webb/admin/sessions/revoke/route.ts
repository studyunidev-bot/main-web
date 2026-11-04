import { z } from "zod";
import { getWebbAdminSessionAccess } from "@/server/webb/permissions";
import { hasWebbSameOrigin } from "@/server/webb/request-security";
import { webbPrisma } from "@/server/webb/prisma";

const schema = z.object({ userId: z.string().trim().min(1).max(120), reason: z.string().trim().min(3).max(1000) }).strict();

export async function POST(request: Request) {
  if (!hasWebbSameOrigin(request)) return Response.json({ ok: false, error: "Invalid request origin" }, { status: 403 });
  if (process.env.WEBB_ADMIN_SESSION_REVOCATION_ENABLED !== "true") return Response.json({ ok: false, error: "WebB session revocation requires the approved additive migration and enablement" }, { status: 503 });
  const session = await getWebbAdminSessionAccess();
  if (!session.ok) return Response.json({ ok: false, error: session.error }, { status: session.status });
  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return Response.json({ ok: false, error: "Invalid WebB session revocation request" }, { status: 400 });
  try {
    const root = await webbPrisma.webbAdminMembership.findFirst({
      where: { userId: session.userId, isActive: true, role: { key: "super-admin", isActive: true } }, select: { id: true },
    });
    if (!root) return Response.json({ ok: false, error: "WebB Super Admin permission required" }, { status: 403 });
    const target = await webbPrisma.webbAdminMembership.findFirst({
      where: { userId: parsed.data.userId, isActive: true, role: { isActive: true } }, select: { id: true },
    });
    if (!target) return Response.json({ ok: false, error: "Active WebB Admin identity not found" }, { status: 404 });

    const revokedBeforeEpochSeconds = Math.floor(Date.now() / 1000) + 1;
    const data = await webbPrisma.$transaction(async (tx) => {
      const prior = await tx.webbAdminSessionRevocation.findUnique({ where: { userId: parsed.data.userId } });
      const cutoff = Math.max(revokedBeforeEpochSeconds, prior?.revokedBeforeEpochSeconds ?? 0);
      const revocation = await tx.webbAdminSessionRevocation.upsert({
        where: { userId: parsed.data.userId },
        create: { userId: parsed.data.userId, revokedBeforeEpochSeconds: cutoff, revokedById: session.userId, reason: parsed.data.reason },
        update: { revokedBeforeEpochSeconds: cutoff, revokedById: session.userId, reason: parsed.data.reason },
      });
      await tx.webbAuditLog.create({ data: {
        time: new Date().toISOString(), actor: session.userId,
        action: `Revoke WebB Admin sessions: ${parsed.data.reason}`, target: parsed.data.userId,
      } });
      return revocation;
    }, { isolationLevel: "Serializable" });
    return Response.json({ ok: true, data: { userId: data.userId, revokedBeforeEpochSeconds: data.revokedBeforeEpochSeconds, scope: "WebB API authorization only" } }, { headers: { "Cache-Control": "private, no-store" } });
  } catch {
    return Response.json({ ok: false, error: "WebB session revocation store unavailable" }, { status: 503 });
  }
}
