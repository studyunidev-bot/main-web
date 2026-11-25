export type AttemptRuntimeRecord = {
  id: string;
  attemptRef: string;
  status: string;
  startedAt: Date;
  submittedAt: Date | null;
  updatedAt: Date;
  durationSeconds?: number | null;
  deadlineAt?: Date | null;
  expiredAt?: Date | null;
  examVersionId: string | null;
  manifestHash: string | null;
  answerKeyRevisionId: string | null;
  scoringRevisionId: string | null;
  versionBindingStatus: string;
};

/** Student-safe attempt view. Revision IDs and scoring snapshots stay server-side. */
export function projectWebbAttemptForStudent(attempt: AttemptRuntimeRecord) {
  return {
    id: attempt.id,
    attemptRef: attempt.attemptRef,
    status: attempt.status,
    startedAt: attempt.startedAt.toISOString(),
    submittedAt: attempt.submittedAt?.toISOString() ?? null,
    updatedAt: attempt.updatedAt.toISOString(),
    durationSeconds: attempt.durationSeconds ?? null,
    deadlineAt: attempt.deadlineAt?.toISOString() ?? null,
    expiredAt: attempt.expiredAt?.toISOString() ?? null,
    examVersionId: attempt.examVersionId,
    manifestHash: attempt.manifestHash,
    versionBindingStatus: attempt.versionBindingStatus,
  };
}
