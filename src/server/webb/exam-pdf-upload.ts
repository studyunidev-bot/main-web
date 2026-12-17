import "server-only";
import { createHash, randomUUID } from "node:crypto";
import { link, mkdir, readdir, readFile, rm, stat, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { z } from "zod";
import { MAX_EXAM_ARTIFACT_BYTES } from "@/components/webb/exam-artifact-core.mjs";
import { EXAM_PDF_CHUNK_BYTES } from "@/components/webb/admin/exam-pdf-upload";
import { examArtifactDirectory } from "./artifact-storage";

export const examPdfUpload = z.object({
  uploadId: z.uuid(),
  byteLength: z.coerce.number().int().positive().max(MAX_EXAM_ARTIFACT_BYTES),
});
type Upload = z.infer<typeof examPdfUpload> & { userId: string; examSetId: string; partId: string };

function directory(upload: Upload) {
  const key = createHash("sha256").update(JSON.stringify([
    upload.userId, upload.examSetId, upload.partId, upload.uploadId, upload.byteLength,
  ])).digest("hex");
  return join(examArtifactDirectory(), ".exam-pdf-uploads", key);
}

export class ExamPdfChunkError extends Error {
  constructor(message: string, readonly status: 400 | 409 | 413) { super(message); }
}

let lastSweep = 0;
async function expireAbandonedUploads() {
  const now = Date.now();
  if (now - lastSweep < 60 * 60_000) return;
  lastSweep = now;
  const root = join(examArtifactDirectory(), ".exam-pdf-uploads");
  for (const entry of await readdir(root, { withFileTypes: true })) {
    if (!entry.isDirectory() || !/^[a-f0-9]{64}$/.test(entry.name)) continue;
    const path = join(root, entry.name);
    const info = await stat(path).catch((error: NodeJS.ErrnoException) => {
      if (error.code !== "ENOENT") throw error;
      return null;
    });
    if (info && now - info.mtimeMs > 24 * 60 * 60_000) await rm(path, { recursive: true, force: true });
  }
}

export async function stageExamPdfChunk(upload: Upload, index: number, body: ReadableStream<Uint8Array>) {
  const expected = Math.min(EXAM_PDF_CHUNK_BYTES, upload.byteLength - index * EXAM_PDF_CHUNK_BYTES);
  if (!Number.isSafeInteger(index) || index < 0 || expected <= 0) throw new ExamPdfChunkError("ลำดับส่วนของ PDF ไม่ถูกต้อง", 400);
  const reader = body.getReader();
  const bytes = Buffer.alloc(expected);
  let offset = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (value.byteLength > expected - offset) {
        await reader.cancel();
        throw new ExamPdfChunkError("ส่วนของ PDF ใหญ่เกินกำหนด", 413);
      }
      bytes.set(value, offset);
      offset += value.byteLength;
    }
  } finally { reader.releaseLock(); }
  if (offset !== expected) throw new ExamPdfChunkError("ขนาดส่วนของ PDF ไม่ครบ", 400);
  const dir = directory(upload);
  await mkdir(dir, { recursive: true, mode: 0o700 });
  if (index === 0) await expireAbandonedUploads();
  const path = join(dir, String(index));
  const temporary = join(dir, randomUUID());
  try {
    await writeFile(temporary, bytes, { flag: "wx", mode: 0o600 });
    await link(temporary, path).catch(async (error: NodeJS.ErrnoException) => {
      if (error.code !== "EEXIST") throw error;
      if (!(await readFile(path)).equals(bytes)) throw new ExamPdfChunkError("ส่วนของ PDF ไม่ตรงกับไฟล์ที่ส่งไว้", 409);
    });
  } finally { await rm(temporary, { force: true }); }
}

export async function readStagedExamPdf(upload: Upload, fileName: string) {
  const dir = directory(upload);
  const bytes = new Uint8Array(upload.byteLength);
  for (let offset = 0; offset < bytes.length; offset += EXAM_PDF_CHUNK_BYTES) {
    const chunk = await readFile(join(dir, String(offset / EXAM_PDF_CHUNK_BYTES))).catch((error: NodeJS.ErrnoException) => {
      if (error.code === "ENOENT") throw new ExamPdfChunkError("ได้รับ PDF ไม่ครบ กรุณาเลือกไฟล์แล้วบันทึกอีกครั้ง", 409);
      throw error;
    });
    if (chunk.length !== Math.min(EXAM_PDF_CHUNK_BYTES, bytes.length - offset)) throw new ExamPdfChunkError("ขนาดส่วนของ PDF ไม่ครบ", 409);
    bytes.set(chunk, offset);
  }
  return new File([bytes], fileName, { type: "application/pdf" });
}

export function discardExamPdfUpload(upload: Upload) {
  return rm(directory(upload), { recursive: true, force: true });
}
