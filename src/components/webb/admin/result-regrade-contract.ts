import { z } from "zod";

const identifier = z.string().trim().min(1).max(128);
const operationId = z.uuid();
const previewHash = z.string().regex(/^[a-f0-9]{64}$/);
const reason = z.string().trim().min(1).max(500);
const categoryWeights = z.record(identifier, z.record(identifier, z.number().positive().max(100_000)));
const apply = z.object({ examVersionId: identifier, reason, categoryWeights });
const undo = z.object({ examVersionId: identifier, reason, regradeId: operationId });

export const webbResultRegradeVersionSchema = identifier;
export const webbResultRegradeRequestSchema = z.discriminatedUnion("action", [
  apply.extend({ action: z.literal("preview") }).strict(),
  apply.extend({ action: z.literal("apply"), operationId, previewHash }).strict(),
  undo.extend({ action: z.literal("preview-undo") }).strict(),
  undo.extend({ action: z.literal("undo"), operationId, previewHash }).strict(),
]);

export type WebbResultRegradeRequest = z.infer<typeof webbResultRegradeRequestSchema>;
export type WebbResultRegradeVersion = { id: string; label: string };
export type WebbResultRegradePart = {
  partId: string;
  title: string;
  maxScore: number;
  categories: { id: string; title: string; maxScore?: number }[];
};
export type WebbResultRegradeBlocker = { message: string; resultId?: string; attemptRef?: string };
export type WebbResultRegradeSettings = {
  blockers: WebbResultRegradeBlocker[];
  parts: WebbResultRegradePart[];
  latestRegrade: { id: string; createdAt: string; reason: string } | null;
};
export type WebbResultRegradeScore = {
  totalScore: number;
  maxScore: number;
  rankPosition: number | null;
  rankTotal: number | null;
};
export type WebbResultRegradePreview = {
  blockers: WebbResultRegradeBlocker[];
  previewHash: string | null;
  updated: number;
  rows: {
    resultId: string;
    attemptRef: string;
    before: WebbResultRegradeScore;
    after: WebbResultRegradeScore;
  }[];
};
export type WebbResultRegradeReceipt = { id: string; updated: number; replayed: boolean };
