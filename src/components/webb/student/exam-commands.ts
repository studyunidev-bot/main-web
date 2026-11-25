import type { MockExamAttempt } from "./mock-exam-state";
import type { ExamVersionSnapshot } from "./exam-version-snapshot";

type Answers = Record<number, string | string[]>;
export type ExamCommandContext = {
  expectedAttemptId?: string;
  resultKey: string; answerKey: string; startedKey: string;
  productId: string; productName: string; examSet: string; purchaseRef?: string; purchaseId?: string; retryRequestId?: string;
  version?: string;
  examSnapshot?: ExamVersionSnapshot;
  answers: Answers; answeredCount: number;
};
type ExamOperations = {
  readAttempt?: (key: string) => MockExamAttempt | null;
  saveAttempt: (key: string, attempt: MockExamAttempt) => string | undefined;
  clearState: (...keys: string[]) => void;
  score: (answers: Answers, productId: string, set: string, pinnedAnswerKey?: string[]) => number;
  setPurchaseStatus: (productId: string, status: "in-progress" | "submitted", increment: boolean, ref?: string, id?: string) => boolean;
  updateAdmin: (productId: string, status: "กำลังสอบ" | "ส่งแล้ว", score: string, set: string, attemptId?: string) => void;
  recordRanking: (productId: string, score: number, set: string, attemptId?: string, version?: string) => void;
  currentEmail: () => string | undefined;
  email: (address: string, subject: string, body: string, id?: string) => void;
};
export function createExamCommands(operations: ExamOperations) {
  return {
    startAuthorized(context: ExamCommandContext, now: number) {
      const existing = operations.readAttempt?.(context.resultKey);
      if (context.purchaseId && existing) {
        if (existing.status === "in-progress") return;
        if (existing.status !== "authorized" && existing.status !== "available") throw new Error("สิทธิ์สอบเปลี่ยนแล้ว กรุณาโหลดหน้าใหม่");
        if (existing.retryRequestId !== context.retryRequestId) throw new Error("สิทธิ์สอบเปลี่ยนแล้ว กรุณาโหลดหน้าใหม่");
      }
      if (!operations.setPurchaseStatus(context.productId, "in-progress", true, context.purchaseRef, context.purchaseId)) throw new Error("ไม่สามารถบันทึกสิทธิ์สอบได้ กรุณาลองอีกครั้ง");
      const attemptId = operations.saveAttempt(context.resultKey, { status: "in-progress", startedAt: now, ...(context.version ? { version: context.version } : {}), ...(context.examSnapshot ? { examSnapshot: context.examSnapshot } : {}), ...(context.retryRequestId ? { retryRequestId: context.retryRequestId } : {}) });
      operations.clearState(context.answerKey);
      operations.updateAdmin(context.productId, "กำลังสอบ", "—", context.examSet, attemptId);
    },
    finish(context: ExamCommandContext, status: "submitted" | "timeout", options?: { suppressEmail?: boolean }) {
      const existing = operations.readAttempt?.(context.resultKey);
      if (context.purchaseId && operations.readAttempt) {
        if (!existing || existing.attemptId !== context.expectedAttemptId) throw new Error("รอบสอบเปลี่ยนแล้ว กรุณาโหลดหน้าใหม่");
        if (existing.status !== "submitted" && existing.status !== "timeout" && existing.status !== "in-progress") throw new Error("รอบสอบนี้ยังไม่เริ่ม");
      }
      const completed = existing?.status === "submitted" || existing?.status === "timeout";
      const examSnapshot = existing?.examSnapshot || context.examSnapshot;
      const score = completed && typeof existing.score === "number" ? existing.score : operations.score(context.answers, context.productId, context.examSet, examSnapshot?.answerKey);
      const finalStatus = completed ? existing.status : status;
      if (!operations.setPurchaseStatus(context.productId, "submitted", false, context.purchaseRef, context.purchaseId)) throw new Error("ไม่สามารถบันทึกสิทธิ์สอบได้ กรุณาตรวจสอบสิทธิ์และลองอีกครั้ง");
      const attemptId = completed ? existing.attemptId : operations.saveAttempt(context.resultKey, { answers: context.answers, answeredCount: context.answeredCount, score, status, ...(examSnapshot ? { examSnapshot } : {}) });
      operations.updateAdmin(context.productId, "ส่งแล้ว", `${score}/100`, context.examSet, attemptId);
      const version = existing?.version || context.version;
      if (version) operations.recordRanking(context.productId, score, context.examSet, attemptId, version);
      else operations.recordRanking(context.productId, score, context.examSet, attemptId);
      const address = operations.currentEmail();
      if (address && !options?.suppressEmail) operations.email(address,
        finalStatus === "timeout" ? `หมดเวลาสอบ ${context.productName}` : `ส่งข้อสอบ ${context.productName} สำเร็จ`,
        finalStatus === "timeout" ? "ระบบส่งคำตอบล่าสุดของคุณแล้ว · ดูผลสอบและวิดีโอเฉลยได้ในบัญชีผู้เรียน (อีเมลนี้เป็นการจำลอง)" : `ระบบบันทึกคำตอบ ${completed ? existing.answeredCount : context.answeredCount} ข้อแล้ว · ดูผลสอบและวิดีโอเฉลยได้ในบัญชีผู้เรียน (อีเมลนี้เป็นการจำลอง)`, attemptId ? `submission:${attemptId}` : undefined);
    },
  };
}
