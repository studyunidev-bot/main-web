import "server-only";
import { createHash, randomUUID } from "node:crypto";
import { link, mkdir, readdir, readFile, rm, stat, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { z } from "zod";
import { ADMIN_UPLOAD_CHUNK_BYTES } from "@/components/webb/admin/admin-upload-size";
import { examArtifactDirectory } from "./artifact-storage";

export function uploadMetadata(maxBytes: number) {
  return z.object({ uploadId: z.uuid(), byteLength: z.coerce.number().int().positive().max(maxBytes) });
}
export type StagedUpload = {
  uploadId: string; byteLength: number; userId: string;
  kind: "exam-pdf" | "catalog-image"; scope: readonly string[];
};

function uploadRoot(kind: StagedUpload["kind"]) {
  return join(examArtifactDirectory(), kind === "exam-pdf" ? ".exam-pdf-uploads" : ".catalog-image-uploads");
}

function directory(upload: StagedUpload) {
  const key = createHash("sha256").update(JSON.stringify([
    upload.userId, ...upload.scope, upload.uploadId, upload.byteLength,
  ])).digest("hex");
  return join(uploadRoot(upload.kind), key);
}

export class UploadChunkError extends Error {
  constructor(message: string, readonly status: 400 | 409 | 413) { super(message); }
}

const lastSweep = new Map<string, number>();
async function expireAbandonedUploads(kind: StagedUpload["kind"]) {
  const now = Date.now();
  if (now - (lastSweep.get(kind) ?? 0) < 60 * 60_000) return;
  lastSweep.set(kind, now);
  const root = uploadRoot(kind);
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

export async function stageUploadChunk(upload: StagedUpload, index: number, body: ReadableStream<Uint8Array>) {
  const expected = Math.min(ADMIN_UPLOAD_CHUNK_BYTES, upload.byteLength - index * ADMIN_UPLOAD_CHUNK_BYTES);
  if (!Number.isSafeInteger(index) || index < 0 || expected <= 0) throw new UploadChunkError("ลำดับส่วนของไฟล์ไม่ถูกต้อง", 400);
  const reader = body.getReader();
  const bytes = Buffer.alloc(expected);
  let offset = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (value.byteLength > expected - offset) {
        await reader.cancel();
        throw new UploadChunkError("ส่วนของไฟล์ใหญ่เกินกำหนด", 413);
      }
      bytes.set(value, offset);
      offset += value.byteLength;
    }
  } finally { reader.releaseLock(); }
  if (offset !== expected) throw new UploadChunkError("ขนาดส่วนของไฟล์ไม่ครบ", 400);
  const dir = directory(upload);
  await mkdir(dir, { recursive: true, mode: 0o700 });
  if (index === 0) await expireAbandonedUploads(upload.kind);
  const path = join(dir, String(index));
  const temporary = join(dir, randomUUID());
  try {
    await writeFile(temporary, bytes, { flag: "wx", mode: 0o600 });
    await link(temporary, path).catch(async (error: NodeJS.ErrnoException) => {
      if (error.code !== "EEXIST") throw error;
      if (!(await readFile(path)).equals(bytes)) throw new UploadChunkError("ส่วนของไฟล์ไม่ตรงกับไฟล์ที่ส่งไว้", 409);
    });
  } finally { await rm(temporary, { force: true }); }
}

export async function readStagedBytes(upload: StagedUpload) {
  const dir = directory(upload);
  const bytes = new Uint8Array(upload.byteLength);
  for (let offset = 0; offset < bytes.length; offset += ADMIN_UPLOAD_CHUNK_BYTES) {
    const chunk = await readFile(join(dir, String(offset / ADMIN_UPLOAD_CHUNK_BYTES))).catch((error: NodeJS.ErrnoException) => {
      if (error.code === "ENOENT") throw new UploadChunkError("ได้รับไฟล์ไม่ครบ กรุณาเลือกไฟล์แล้วบันทึกอีกครั้ง", 409);
      throw error;
    });
    if (chunk.length !== Math.min(ADMIN_UPLOAD_CHUNK_BYTES, bytes.length - offset)) throw new UploadChunkError("ขนาดส่วนของไฟล์ไม่ครบ", 409);
    bytes.set(chunk, offset);
  }
  return bytes;
}

export function discardStagedUpload(upload: StagedUpload) {
  return rm(directory(upload), { recursive: true, force: true });
}
