import { createHash } from "node:crypto";
import type { Prisma } from "@prisma/client";
import { projectWebbAttemptForStudent, validateStudentAnswerSnapshot } from "@/server/webb/student-runtime-contract";
import { getPublishedVersionDurationSeconds } from "@/server/webb/exam-duration-contract";
import { buildWebbAttemptDeadline } from "@/server/webb/exam-attempt-deadline";
import { parseExamVersionManifest, verifyExamVersionManifestHash } from "@/components/webb/student/exam-version-contract";
import { validateAdminExamPartSettings } from "@/components/webb/admin/admin-exam-part-settings-contract";
import type { LiveQuestion } from "@/components/webb/student/live-exam-runtime-contract";
import { parseStructuredQuestion } from "@/server/webb/exam-authoring-contract";
import { validatePersistedQuestionBindings } from "@/components/webb/student/exam-version-contract";

export const trialAttemptInclude = {
  examVersion: { include: { questions: true, parts: { include: { answerSlots: true } } } },
} satisfies Prisma.WebbTrialAttemptInclude;

export async function buildTrialRuntime(attempt: Prisma.WebbTrialAttemptGetPayload<{ include: typeof trialAttemptInclude }>) {
  if (!attempt.examVersion) throw new Error("TRIAL_VERSION_NOT_FOUND");
  const manifest = parseExamVersionManifest(attempt.examVersion.manifest);
  const storedSnapshot = attempt.contentSnapshot && typeof attempt.contentSnapshot === "object" && !Array.isArray(attempt.contentSnapshot)
    ? attempt.contentSnapshot as Record<string, unknown> : null;
  const snapshotExam = storedSnapshot?.exam && typeof storedSnapshot.exam === "object" && !Array.isArray(storedSnapshot.exam)
    ? storedSnapshot.exam as Record<string, unknown> : null;
  const runtime = (snapshotExam
    ? {
        attempt: {
          ...projectWebbAttemptForStudent(attempt),
          durationSeconds: attempt.durationSeconds,
          deadlineAt: attempt.deadlineAt.toISOString(),
        },
        exam: {
          ...snapshotExam,
          versionId: attempt.examVersionId,
          manifestHash: attempt.manifestHash,
          durationSeconds: attempt.durationSeconds,
          deadlineAt: attempt.deadlineAt.toISOString(),
        },
      }
    : await buildDynamicTrialRuntime(attempt, attempt.examVersion, manifest)) as {
      attempt: ReturnType<typeof projectWebbAttemptForStudent> & { durationSeconds: number; deadlineAt: string };
      exam: { versionId: string; manifestHash: string; questions: LiveQuestion[]; [key: string]: unknown };
    };
  const answers = attempt.answersJson && typeof attempt.answersJson === "object" && !Array.isArray(attempt.answersJson)
    ? attempt.answersJson as Record<string, unknown> : {};
  return {
    ...runtime,
    exam: {
      ...runtime.exam,
      artifacts: snapshotExam
        ? Array.isArray(snapshotExam.artifacts) ? snapshotExam.artifacts : []
        : manifest?.artifacts.map(({ id, partId }) => ({ id, partId })) ?? [],
    },
    answers: validateStudentAnswerSnapshot(runtime.exam.questions, answers),
  };
}

async function buildDynamicTrialRuntime(
  attempt: Prisma.WebbTrialAttemptGetPayload<{ include: typeof trialAttemptInclude }>,
  version: Prisma.WebbTrialAttemptGetPayload<{ include: typeof trialAttemptInclude }>['examVersion'],
  manifest: ReturnType<typeof parseExamVersionManifest>,
) {
  if (!manifest) throw new Error("STUDENT_VERSION_BINDING_INVALID");
  const expectedManifestStatus = version.status === "PUBLISHED" ? "published" : version.status === "DRAFT" ? "draft" : "unsupported";
  if (attempt.status !== "in_progress" || attempt.examVersionId !== version.id || attempt.manifestHash !== version.manifestHash ||
    !["DRAFT", "PUBLISHED"].includes(version.status) || manifest.status !== expectedManifestStatus ||
    manifest.examVersionId !== version.id || manifest.manifestHash !== version.manifestHash ||
    !await verifyExamVersionManifestHash(manifest) ||
    (attempt.answerKeyRevisionId !== null && version.answerKeyRevisionId !== attempt.answerKeyRevisionId) ||
    (attempt.scoringRevisionId !== null && version.scoringRevisionId !== attempt.scoringRevisionId)) {
    throw new Error("STUDENT_VERSION_BINDING_INVALID");
  }
  const durationSeconds = attempt.durationSeconds;
  if (durationSeconds !== attempt.durationSeconds || !attempt.deadlineAt ||
    buildWebbAttemptDeadline(attempt.startedAt, durationSeconds).getTime() !== attempt.deadlineAt.getTime()) throw new Error("STUDENT_DURATION_INVALID");
  const snapshots = manifest.parts ?? [];
  if (!snapshots.length) throw new Error("STUDENT_CONTENT_INVALID");
  const versionParts = new Map(version.parts.map((part) => [part.partId, part]));
  const bindingIssues = validatePersistedQuestionBindings(manifest.questionMap, version.questions, version.id, version.revision);
  if (bindingIssues.length) throw new Error("STUDENT_CONTENT_INVALID");
  const structuredQuestions = new Map(manifest.questionMap.map((reference) => {
    const row = version.questions.find((item) => item.id === reference.questionId)!;
    const question = parseStructuredQuestion({ id: row.id, partId: row.partId, ordinal: reference.ordinal, content: row.content });
    return [row.id, question] as const;
  }));
  const partsWithHiddenMultipleAnswerLabels = new Set<string>();
  const questions: LiveQuestion[] = snapshots.flatMap((snapshot) => {
    const part = versionParts.get(snapshot.partId);
    if (!part || (snapshot.contentMode === "pdf" ? part.contentMode !== "PDF" : part.contentMode !== "STRUCTURED")) throw new Error("STUDENT_CONTENT_INVALID");
    if (snapshot.contentMode === "structured") {
      const partQuestions = manifest.questionMap.filter((question) => question.partId === snapshot.partId);
      if (!partQuestions.length) return [];
      return partQuestions.map((reference) => {
        const question = structuredQuestions.get(reference.questionId)!;
        return { id: question.id, partId: question.partId, ordinal: reference.ordinal, content: question.content as LiveQuestion["content"] };
      });
    }
    if (!manifest.artifacts.some((artifact) => artifact.partId === snapshot.partId)) return [];
    const settings = validateAdminExamPartSettings(part.metadataSnapshot);
    if (!settings) throw new Error("STUDENT_CONTENT_INVALID");
    if (settings.hideMultipleAnswerLabels) partsWithHiddenMultipleAnswerLabels.add(snapshot.partId);
    const slots = part.answerSlots.slice().sort((left, right) => left.ordinal - right.ordinal);
    return Array.from({ length: settings.questionCount }, (_, index) => {
      const slot = slots.find((item) => item.ordinal === index + 1);
      const responseType = slot?.responseType ?? (settings.answers?.[index]?.type || settings.responseMode);
      return {
        id: slot?.id || `${snapshot.partId}:trial-slot-${index + 1}`,
        partId: snapshot.partId,
        ordinal: settings.questionStart + index,
        content: {
          schemaVersion: 1 as const,
          prompt: "ตอบจากเอกสารข้อสอบ",
          responseType: responseType === "multiple"
            ? "multiple" as const
            : responseType === "linked"
              ? "linked" as const
              : "single" as const,
          choices: Array.from({ length: settings.choiceCount }, (_, choiceIndex) => ({ id: String(choiceIndex + 1), text: `ตัวเลือก ${choiceIndex + 1}` })),
        },
      };
    });
  });
  return {
    attempt: { ...projectWebbAttemptForStudent(attempt), durationSeconds, deadlineAt: attempt.deadlineAt.toISOString() },
    exam: { versionId: version.id, manifestHash: version.manifestHash,
      parts: snapshots.map((snapshot) => ({
        partId: snapshot.partId, title: snapshot.title, ordinal: snapshot.ordinal, contentMode: snapshot.contentMode,
        ...(partsWithHiddenMultipleAnswerLabels.has(snapshot.partId) ? { hideMultipleAnswerLabels: true } : {}),
      })),
      questions },
  };
}

export function resolveTrialDuration(version: {
  parts: Array<{ metadataSnapshot: unknown }>;
  durationMinutesSnapshot: number | null;
}, examSetDurationMinutes?: number | null) {
  if (examSetDurationMinutes !== null && examSetDurationMinutes !== undefined) {
    if (!Number.isInteger(examSetDurationMinutes) || examSetDurationMinutes < 1) throw new Error("STUDENT_DURATION_INVALID");
    return examSetDurationMinutes * 60;
  }
  const durationSeconds = getPublishedVersionDurationSeconds(version.parts, version.durationMinutesSnapshot);
  if (durationSeconds === null) throw new Error("STUDENT_DURATION_INVALID");
  return durationSeconds;
}

export function createTrialActiveKey(studentId: string, productCode: string, setName: string) {
  return `${studentId}:${productCode}:${setName}`;
}

export function createTrialEntryKey(activeKey: string, entryId: string) {
  return createHash("sha256").update(JSON.stringify([activeKey, entryId])).digest("hex");
}

export function trialDeadline(startedAt: Date, durationSeconds: number) {
  return buildWebbAttemptDeadline(startedAt, durationSeconds);
}
