import { z } from "zod";
import { getWebbStudentIdentity, isSameOriginMutation } from "@/server/webb/student-auth";
import { projectStudentExamResult } from "@/server/webb/student-result-view";

import { finalizeWebbAttempt } from "@/server/webb/finalize-attempt";

export const runtime = "nodejs";

const linkedValue = z.union([z.string().max(20_000), z.array(z.string().max(2_000)).max(100)]);
const answerValue = z.union([z.string().max(20_000), z.number().finite(), z.array(z.string().max(2_000)).max(100), z.record(z.string().max(128), linkedValue)]);
const schema = z.object({ answers: z.record(z.string().min(1).max(200), answerValue), finishReason: z.enum(["SUBMIT", "EXIT"]).optional() }).strict();

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  if (!isSameOriginMutation(request)) return Response.json({ ok: false, error: "คำขอไม่ถูกต้อง" }, { status: 403 });
  const identity = await getWebbStudentIdentity(request);
  if (!identity) return Response.json({ ok: false, error: "Authentication required" }, { status: 401 });
  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return Response.json({ ok: false, error: "รูปแบบคำตอบไม่ถูกต้อง" }, { status: 400 });
  if (parsed.data.finishReason === "EXIT") {
    return Response.json({ ok: false, code: "EXAM_CAN_RESUME", error: "ออกจากหน้าสอบได้และกลับมาทำต่อก่อนหมดเวลา" }, { status: 409, headers: { "Cache-Control": "private, no-store" } });
  }
  const { id: attemptId } = await context.params;
  try {
    const result = await finalizeWebbAttempt({ attemptId, studentId: identity.student.id, answers: parsed.data.answers, reason: parsed.data.finishReason || "SUBMIT" });
    if (!result.result) return Response.json({ ok: false, error: "ไม่พบผลสอบ" }, { status: 409 });
    return Response.json({ ok: true, data: projectStudentExamResult(result.result), replayed: result.replayed }, { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) {
    if (error instanceof Error && error.message === "ATTEMPT_VERSION_REPLACED") {
      return Response.json({ ok: false, code: error.message, error: "มีข้อสอบฉบับใหม่แล้ว กรุณาเริ่มสอบจากสิทธิ์เดิมอีกครั้ง" }, { status: 409, headers: { "Cache-Control": "private, no-store" } });
    }
    const errors: Record<string, [number, string]> = {
      ATTEMPT_NOT_FOUND: [404, "ไม่พบรอบสอบ"],
      ATTEMPT_NOT_ACTIVE: [409, "รอบสอบนี้ส่งคำตอบแล้วหรือไม่ได้กำลังสอบ"],
      STUDENT_VERSION_BINDING_INVALID: [409, "สิทธิ์สอบไม่ตรงกับพาร์ทในเวอร์ชันข้อสอบ"],
      VERSION_REVISION_MISMATCH: [409, "Version, Answer Key หรือ Scoring Revision ไม่ตรงกับรอบสอบ"],
      VERSION_CONTENT_MISMATCH: [409, "Question Snapshot ไม่ตรงกับ Published Exam Version"],
      ANSWER_QUESTION_MISMATCH: [400, "พบคำตอบที่ไม่ได้อยู่ใน Exam Version นี้"],
      VERSIONED_SCORING_BINDING_INVALID: [409, "Answer Key หรือ Scoring Rules ของ Version ยังไม่ครบ"],
      PART_ANSWER_KEY_INVALID: [409, "เฉลยรายข้อของพาร์ทยังไม่ครบหรือคะแนนรายข้อไม่ถูกต้อง กรุณาให้ผู้ดูแลตรวจสอบก่อนส่งผลสอบ"],
      TGAT3_SCORING_REVISION_INVALID: [409, "TGAT3 Scoring Revision ไม่ถูกต้อง"],
      SCORING_REVISION_INVALID: [409, "Scoring Revision ไม่ถูกต้อง"],
      SCORING_RESULT_INVALID: [409, "ไม่สามารถคำนวณผลคะแนนจาก Revision นี้ได้"],
      STUDENT_DURATION_INVALID: [409, "รอบสอบนี้ไม่มี Deadline ที่ยืนยันได้"],
      SCORING_ALGORITHM_UNSUPPORTED: [409, "Scoring Algorithm หรือ Version นี้ยังไม่รองรับ"],
      QUESTION_RESPONSE_CONTRACT_INVALID: [409, "Response Contract ของข้อสอบไม่ถูกต้อง"],
      ANSWER_RESPONSE_INVALID: [400, "รูปแบบคำตอบไม่ตรงกับ Response Type ของข้อสอบ"],
      MANUAL_REVIEW_REQUIRES_RESULT_STATE: [409, "ข้อสอบ Manual Grading ยังไม่มีสถานะผลสอบที่รองรับ"],
    };
    if (error instanceof Error && errors[error.message]) {
      const [status, message] = errors[error.message];
      return Response.json({ ok: false, error: message }, { status });
    }
    if (typeof error === "object" && error !== null && "code" in error && error.code === "P2034") {
      return Response.json({ ok: false, error: "รอบสอบถูกส่งจากคำขออื่นแล้ว กรุณาโหลดผลล่าสุด" }, { status: 409 });
    }
    if (typeof error === "object" && error !== null && "code" in error && error.code === "P2002") {
      return Response.json({ ok: false, error: "มีผลสอบสำหรับรอบนี้แล้ว" }, { status: 409 });
    }
    return Response.json({ ok: false, error: "ไม่สามารถบันทึกคำตอบและผลสอบได้ในขณะนี้" }, { status: 503 });
  }
}
