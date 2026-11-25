/** Persistence operations for mock exam attempts. Keys remain compatible with older sessions. */
import type { ExamVersionSnapshot } from "./exam-version-snapshot";

export type MockExamAttempt = {
  attemptId?: string;
  retryRequestId?: string;
  version?: string;
  examSnapshot?: ExamVersionSnapshot;
  status?: "available" | "authorized" | "in-progress" | "submitted" | "timeout" | "interrupted";
  startedAt?: number;
  deadlineAt?: number;
  score?: number;
  answeredCount?: number;
  answers?: Record<string, string | string[]>;
};
export function saveExamAttempt(key: string, attempt: MockExamAttempt): string | undefined {
  let previous: MockExamAttempt | null = null;
  try { previous = JSON.parse(window.localStorage.getItem(key) || "null"); } catch { /* Existing malformed state is replaced. */ }
  const attemptId = attempt.attemptId || previous?.attemptId || (attempt.status === "in-progress" ? `webb-attempt:${globalThis.crypto?.randomUUID?.() || `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`}` : undefined);
  const retryRequestId = attempt.retryRequestId || previous?.retryRequestId;
  const version = attempt.version || previous?.version;
  const examSnapshot = attempt.examSnapshot || previous?.examSnapshot;
  window.localStorage.setItem(key, JSON.stringify({ ...attempt, ...(attemptId ? { attemptId } : {}), ...(retryRequestId ? { retryRequestId } : {}), ...(version ? { version } : {}), ...(examSnapshot ? { examSnapshot } : {}) }));
  return attemptId;
}
export function saveExamAnswers(key: string, answers: Record<number, string | string[]>): void {
  window.localStorage.setItem(key, JSON.stringify(answers));
}
export function migrateLegacyExamState(legacyKey: string, key: string): void {
  const raw = window.localStorage.getItem(legacyKey);
  if (raw) window.localStorage.setItem(key, raw);
}
export function readExamStart(key: string): number {
  return Number(window.localStorage.getItem(key));
}
export function saveExamStart(key: string, startedAt: number): void {
  if (!window.localStorage.getItem(key)) window.localStorage.setItem(key, String(startedAt));
}
export function clearExamState(...keys: string[]): void {
  keys.forEach((key) => window.localStorage.removeItem(key));
}
