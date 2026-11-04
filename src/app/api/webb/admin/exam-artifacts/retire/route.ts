import { z } from "zod";
import { hasWebbSameOrigin } from "@/server/webb/request-security";
import { authorizeWebbAdmin } from "@/server/webb/permissions";
import { artifactRetirementDecision } from "@/server/webb/artifact-lifecycle-contract";
import { webbPrisma } from "@/server/webb/prisma";

const schema = z.object({ examVersionId: z.string().trim().min(1).max(120), artifactId: z.string().trim().min(1).max(512), reason: z.string().trim().min(3).max(1000) }).strict();

export async function POST(request: Request) {
  if (!hasWebbSameOrigin(request)) return Response.json({ ok: false, error: "Invalid request origin" }, { status: 403 });
  const access = await authorizeWebbAdmin("exam.artifacts.write");
  if (!access.ok) return Response.json({ ok: false, error: access.error }, { status: access.status });
  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return Response.json({ ok: false, error: "Invalid artifact retirement request" }, { status: 400 });
  try {
    const result = await webbPrisma.$transaction(async (tx) => {
      const version = await tx.webbExamVersion.findUnique({
        where: { id: parsed.data.examVersionId },
        include: { artifacts: { where: { artifactId: parsed.data.artifactId } } },
      });
      const artifact = version?.artifacts[0];
      const prior = artifact ? await tx.webbArtifactRetirement.findUnique({
        where: { examVersionId_artifactId: { examVersionId: parsed.data.examVersionId, artifactId: parsed.data.artifactId } },
      }) : null;
      const decision = artifactRetirementDecision({ published: version?.status === "PUBLISHED", exists: Boolean(artifact), alreadyRetired: Boolean(prior) });
      if (decision === "deny") throw new Error("ARTIFACT_NOT_RETIRABLE");
      if (decision === "replay") return { retirement: prior!, replayed: true };
      const retirement = await tx.webbArtifactRetirement.create({ data: {
        examVersionId: parsed.data.examVersionId, artifactId: parsed.data.artifactId,
        actorId: access.userId, reason: parsed.data.reason,
      } });
      await tx.webbAuditLog.create({ data: {
        time: new Date().toISOString(), actor: access.userId,
        action: "Retire Published Exam Artifact", target: `${parsed.data.examVersionId}:${parsed.data.artifactId}`,
      } });
      return { retirement, replayed: false };
    }, { isolationLevel: "Serializable" });
    return Response.json({ ok: true, data: result.retirement, replayed: result.replayed }, { status: result.replayed ? 200 : 201, headers: { "Cache-Control": "private, no-store" } });
  } catch (error) {
    if (error instanceof Error && error.message === "ARTIFACT_NOT_RETIRABLE") return Response.json({ ok: false, error: "Artifact เผยแพร่หรืออ้างอิงไม่ถูกต้อง" }, { status: 409 });
    if (typeof error === "object" && error !== null && "code" in error && error.code === "P2034") return Response.json({ ok: false, error: "Artifact เปลี่ยนระหว่างดำเนินการ กรุณาลองใหม่" }, { status: 409 });
    return Response.json({ ok: false, error: "Unable to retire WebB artifact" }, { status: 503 });
  }
}
