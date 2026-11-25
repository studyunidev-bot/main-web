import { randomUUID } from "node:crypto";
import { authorizeWebbAdmin } from "@/server/webb/permissions";
import { parseAnswerSlotInput } from "@/server/webb/answer-slot-contract";
import { hasWebbSameOrigin } from "@/server/webb/request-security";
import { webbPrisma } from "@/server/webb/prisma";
import { appendDraftContentAuthor } from "@/server/webb/draft-content-authorship";

export const runtime = "nodejs";

function errorStatus(error: unknown) {
  return typeof error === "object" && error !== null && "status" in error && typeof error.status === "number" ? error.status : 503;
}

function isConflict(error: unknown) {
  return typeof error === "object" && error !== null && "code" in error &&
    (error.code === "P2002" || error.code === "P2034");
}

export async function GET(request: Request) {
  const access = await authorizeWebbAdmin("catalog.read");
  if (!access.ok) return Response.json({ ok: false, error: access.error }, { status: access.status });
  const query = new URL(request.url).searchParams;
  const examVersionId = query.get("examVersionId")?.trim();
  const partId = query.get("partId")?.trim();
  if (!examVersionId || !partId) return Response.json({ ok: false, error: "Exam Version ID and Part ID are required" }, { status: 400 });
  try {
    const versionPart = await webbPrisma.webbExamVersionPart.findFirst({
      where: { examVersionId, partId, examVersion: { status: "DRAFT", publishedAt: null }, contentMode: "PDF" },
      select: { id: true },
    });
    if (!versionPart) return Response.json({ ok: false, error: "Draft PDF Part was not found in this Exam Version" }, { status: 404 });
    const data = await webbPrisma.webbExamAnswerSlot.findMany({
      where: { examVersionId, partId }, orderBy: { ordinal: "asc" },
      select: { id: true, examVersionId: true, partId: true, slotKey: true, ordinal: true, responseType: true, createdAt: true },
    });
    return Response.json({ ok: true, data }, { headers: { "Cache-Control": "private, no-store" } });
  } catch {
    return Response.json({ ok: false, error: "Unable to read WebB Answer Slots" }, { status: 503 });
  }
}

export async function POST(request: Request) {
  if (!hasWebbSameOrigin(request)) return Response.json({ ok: false, error: "Invalid request origin" }, { status: 403 });
  const access = await authorizeWebbAdmin("catalog.update");
  if (!access.ok) return Response.json({ ok: false, error: access.error }, { status: access.status });
  const body = await request.json().catch(() => null) as Record<string, unknown> | null;
  const examVersionId = typeof body?.examVersionId === "string" ? body.examVersionId.trim() : "";
  const partId = typeof body?.partId === "string" ? body.partId.trim() : "";
  if (!examVersionId || !partId) return Response.json({ ok: false, error: "Exam Version ID and Part ID are required" }, { status: 400 });
  let input;
  try { input = parseAnswerSlotInput({ slotKey: body?.slotKey, ordinal: body?.ordinal, responseType: body?.responseType }); }
  catch (error) { return Response.json({ ok: false, error: error instanceof TypeError ? error.message : "Invalid Answer Slot" }, { status: 400 }); }
  try {
    const saved = await webbPrisma.$transaction(async (tx) => {
      const part = await tx.webbExamVersionPart.findFirst({
        where: { examVersionId, partId, examVersion: { status: "DRAFT", publishedAt: null }, contentMode: "PDF" },
        select: { id: true },
      });
      if (!part) throw Object.assign(new Error("Draft PDF Part was not found in this Exam Version"), { status: 404 });
      const saved = await tx.webbExamAnswerSlot.create({ data: { id: randomUUID(), examVersionId, partId, ...input } });
      await tx.webbAuditLog.create({ data: {
        time: new Date().toISOString(), actor: access.userId,
        action: "Created WebB Answer Slot", target: saved.id,
      } });
      await appendDraftContentAuthor(tx, examVersionId, access.userId);
      return saved;
    }, { isolationLevel: "Serializable" });
    return Response.json({ ok: true, data: saved }, { status: 201 });
  } catch (error) {
    if (isConflict(error)) return Response.json({ ok: false, error: "Answer Slot key or ordinal already exists; reload and retry" }, { status: 409 });
    const status = errorStatus(error);
    return Response.json({ ok: false, error: error instanceof Error ? error.message : "Unable to create WebB Answer Slot" }, { status });
  }
}

export async function PATCH(request: Request) {
  if (!hasWebbSameOrigin(request)) return Response.json({ ok: false, error: "Invalid request origin" }, { status: 403 });
  const access = await authorizeWebbAdmin("catalog.update");
  if (!access.ok) return Response.json({ ok: false, error: access.error }, { status: access.status });
  const body = await request.json().catch(() => null) as Record<string, unknown> | null;
  const id = typeof body?.id === "string" ? body.id.trim() : "";
  const examVersionId = typeof body?.examVersionId === "string" ? body.examVersionId.trim() : "";
  const partId = typeof body?.partId === "string" ? body.partId.trim() : "";
  if (!id || !examVersionId || !partId) return Response.json({ ok: false, error: "Answer Slot, Exam Version, and Part IDs are required" }, { status: 400 });
  let input;
  try { input = parseAnswerSlotInput({ slotKey: body?.slotKey, ordinal: body?.ordinal, responseType: body?.responseType }); }
  catch (error) { return Response.json({ ok: false, error: error instanceof TypeError ? error.message : "Invalid Answer Slot" }, { status: 400 }); }
  try {
    const saved = await webbPrisma.$transaction(async (tx) => {
      const part = await tx.webbExamVersionPart.findFirst({
        where: { examVersionId, partId, examVersion: { status: "DRAFT", publishedAt: null }, contentMode: "PDF" },
        select: { id: true },
      });
      if (!part) throw Object.assign(new Error("Draft PDF Part was not found in this Exam Version"), { status: 404 });
      const existing = await tx.webbExamAnswerSlot.findFirst({ where: { id, examVersionId, partId }, select: { id: true } });
      if (!existing) throw Object.assign(new Error("Answer Slot was not found in this Version and Part"), { status: 404 });
      const saved = await tx.webbExamAnswerSlot.update({ where: { id }, data: input });
      await tx.webbAuditLog.create({ data: {
        time: new Date().toISOString(), actor: access.userId,
        action: "Updated WebB Answer Slot", target: saved.id,
      } });
      await appendDraftContentAuthor(tx, examVersionId, access.userId);
      return saved;
    }, { isolationLevel: "Serializable" });
    return Response.json({ ok: true, data: saved });
  } catch (error) {
    if (isConflict(error)) return Response.json({ ok: false, error: "Answer Slot key or ordinal already exists; reload and retry" }, { status: 409 });
    const status = errorStatus(error);
    return Response.json({ ok: false, error: error instanceof Error ? error.message : "Unable to update WebB Answer Slot" }, { status });
  }
}

export async function DELETE(request: Request) {
  if (!hasWebbSameOrigin(request)) return Response.json({ ok: false, error: "Invalid request origin" }, { status: 403 });
  const access = await authorizeWebbAdmin("catalog.update");
  if (!access.ok) return Response.json({ ok: false, error: access.error }, { status: access.status });
  const body = await request.json().catch(() => null) as Record<string, unknown> | null;
  const id = typeof body?.id === "string" ? body.id.trim() : "";
  const examVersionId = typeof body?.examVersionId === "string" ? body.examVersionId.trim() : "";
  const partId = typeof body?.partId === "string" ? body.partId.trim() : "";
  const deleteAll = body?.all === true || id === "all";
  if ((!deleteAll && !id) || !examVersionId || !partId) return Response.json({ ok: false, error: "Answer Slot, Exam Version, and Part IDs are required" }, { status: 400 });
  try {
    const data = await webbPrisma.$transaction(async (tx) => {
      const part = await tx.webbExamVersionPart.findFirst({
        where: { examVersionId, partId, examVersion: { status: "DRAFT", publishedAt: null }, contentMode: "PDF" },
        select: { id: true },
      });
      if (!part) throw Object.assign(new Error("Draft PDF Part was not found in this Exam Version"), { status: 404 });
      if (deleteAll) {
        const result = await tx.webbExamAnswerSlot.deleteMany({ where: { examVersionId, partId } });
        await tx.webbAuditLog.create({ data: {
          time: new Date().toISOString(), actor: access.userId,
          action: "Deleted All WebB Answer Slots", target: `${examVersionId}:${partId}:${result.count}`,
        } });
        await appendDraftContentAuthor(tx, examVersionId, access.userId);
        return { count: result.count };
      }
      const result = await tx.webbExamAnswerSlot.deleteMany({ where: { id, examVersionId, partId } });
      if (result.count !== 1) throw Object.assign(new Error("Answer Slot was not found in this Version and Part"), { status: 404 });
      await tx.webbAuditLog.create({ data: {
        time: new Date().toISOString(), actor: access.userId,
        action: "Deleted WebB Answer Slot", target: id,
      } });
      await appendDraftContentAuthor(tx, examVersionId, access.userId);
      return { id };
    }, { isolationLevel: "Serializable" });
    return Response.json({ ok: true, data });
  } catch (error) {
    if (isConflict(error)) return Response.json({ ok: false, error: "Answer Slot changed concurrently; reload and retry" }, { status: 409 });
    const status = errorStatus(error);
    return Response.json({ ok: false, error: error instanceof Error ? error.message : "Unable to delete WebB Answer Slot" }, { status });
  }
}
