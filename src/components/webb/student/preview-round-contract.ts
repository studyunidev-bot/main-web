import type { WebBExamPreviewSection } from "../WebBExam";
import type { ExamAnswer } from "./exam-scoring";

export type PreviewKind = "paid" | "trial";
export type PreviewAnswers = Record<number, ExamAnswer>;
export type PreviewRoundAction =
  | { roundId: string; action: "check" }
  | { roundId: string; action: "save" | "submit"; revision: number; answers: PreviewAnswers }
  | { roundId: string; action: "test-expiry" | "test-warning"; revision: number };
export type PreviewRound = {
  id: string;
  examVersionId: string;
  startedAt: string;
  deadlineAt: string;
  finishedAt: string | null;
  serverNow: string;
  durationSeconds: number;
  warningMinutes: number;
  status: "in_progress" | "submitted" | "expired" | "superseded";
  revision: number;
  answers: PreviewAnswers;
  sections: WebBExamPreviewSection[];
};
