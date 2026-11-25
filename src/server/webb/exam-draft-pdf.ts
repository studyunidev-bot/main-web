import { z } from "zod";
import { MAX_EXAM_ARTIFACT_BYTES } from "@/components/webb/exam-artifact-core.mjs";

const draftPdfSchema = z.object({
  ref: z.object({
    id: z.string(),
    partId: z.string(),
    objectKey: z.string(),
    objectVersion: z.string(),
    sha256: z.string().regex(/^[a-f0-9]{64}$/),
  }),
  byteLength: z.number().int().min(1).max(MAX_EXAM_ARTIFACT_BYTES),
});

export function draftExamPdfKey(examSetId: string, partId: string) {
  return `exam-part-draft-pdf:${examSetId}:${partId}`;
}

export function parseDraftExamPdf(value: unknown, partId: string) {
  const draft = draftPdfSchema.safeParse(value);
  if (!draft.success) return null;
  const { ref } = draft.data;
  return ref.partId === partId &&
    ref.id === `dev-artifact-${encodeURIComponent(partId)}-${ref.sha256}` &&
    ref.objectKey === `devfs://${ref.sha256}` && ref.objectVersion === ref.sha256
    ? draft.data : null;
}
