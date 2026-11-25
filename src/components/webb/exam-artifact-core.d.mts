import type { ExamArtifactRef } from "./student/exam-version-contract";

export function createExamArtifactRef(file: Blob, partId: string, fileName?: string): Promise<ExamArtifactRef>;
export const MAX_EXAM_ARTIFACT_BYTES: number;
export function sha256ArrayBuffer(bytes: ArrayBuffer): Promise<string>;
