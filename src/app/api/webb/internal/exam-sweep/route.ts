import { timingSafeEqual } from "node:crypto";
import { sweepWebbAttempts } from "@/server/webb/exam-attempt-sweep";

export const runtime = "nodejs";

export async function POST(request: Request) {
  const secret = process.env.WEBB_EXAM_SWEEP_TOKEN;
  const supplied = request.headers.get("authorization")?.replace(/^Bearer /i, "") ?? "";
  if (!secret || !supplied || Buffer.byteLength(supplied) !== Buffer.byteLength(secret) ||
    !timingSafeEqual(Buffer.from(supplied), Buffer.from(secret))) {
    return Response.json({ ok: false, error: "Unauthorized" }, { status: 401 });
  }
  try {
    const result = await sweepWebbAttempts();
    return Response.json({ ok: result.failures.length === 0, data: result }, {
      status: result.failures.length ? 503 : 200,
      headers: { "Cache-Control": "no-store" },
    });
  } catch (error) {
    console.error("[WebB Exam Sweep] Read failed", error);
    return Response.json({ ok: false, error: "Exam sweep failed" }, { status: 503 });
  }
}
