import "server-only";
import { createHash, randomUUID } from "node:crypto";
import { createReadStream, createWriteStream, type BigIntStats } from "node:fs";
import { link, mkdir, open, readdir, readFile, rename, rm, stat, writeFile, type FileHandle } from "node:fs/promises";
import { join } from "node:path";
import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";
import {
  MAX_SOLUTION_VIDEO_BYTES,
  SOLUTION_VIDEO_PART_BYTES,
  SOLUTION_VIDEO_UPLOAD_TTL_MS,
  solutionVideoPartLength,
  type SolutionVideoMimeType,
} from "@/components/webb/solution-video-upload-contract";

export const MAX_LEGACY_SOLUTION_VIDEO_BYTES = 100 * 1024 * 1024;
const videoTypes = { "video/mp4": "mp4", "video/webm": "webm" } as const;
export type { SolutionVideoMimeType };
const verifiedVideos = new Map<string, Promise<boolean>>();
const MAX_CACHED_VALIDATIONS = 64;
const finalizingUploads = new Map<string, Promise<SolutionVideoArtifact>>();
let lastUploadSweep = 0;

type SolutionVideoUpload = {
  uploadId: string;
  solutionId: string;
  userId: string;
  byteLength: number;
  mimeType: SolutionVideoMimeType;
};

type SolutionVideoArtifact = ReturnType<typeof solutionVideoArtifact>;

export class SolutionVideoUploadError extends Error {
  constructor(message: string, readonly status: 400 | 409 | 413) { super(message); }
}

function digest(bytes: Uint8Array) {
  return createHash("sha256").update(bytes).digest("hex");
}

function storageRoot() {
  const root = process.env.WEBB_SOLUTION_VIDEO_DIR || (process.env.NODE_ENV !== "production"
    ? join(process.cwd(), ".local", "webb-solution-videos") : "");
  if (!root) throw new Error("Solution video storage is not configured");
  return root;
}

function storagePath(sha256: string, mimeType: SolutionVideoMimeType) {
  if (!/^[a-f0-9]{64}$/.test(sha256)) throw new Error("Solution video identifier is invalid");
  return join(storageRoot(), `${sha256}.${videoTypes[mimeType]}`);
}

function matchesVideoType(bytes: Uint8Array, mimeType: SolutionVideoMimeType) {
  return mimeType === "video/mp4"
    ? bytes.length >= 12 && new TextDecoder().decode(bytes.subarray(4, 8)) === "ftyp"
    : bytes.length >= 4 && bytes[0] === 0x1a && bytes[1] === 0x45 && bytes[2] === 0xdf && bytes[3] === 0xa3;
}

function solutionVideoArtifact(sha256: string, mimeType: SolutionVideoMimeType, fileName: string, byteLength: number) {
  return {
    id: sha256,
    sha256,
    mimeType,
    fileName: fileName.replace(/[\u0000-\u001f\u007f/\\"]/g, "_").slice(0, 180) || `solution.${videoTypes[mimeType]}`,
    byteLength,
  };
}

export async function storeSolutionVideo(file: File) {
  if (file.size <= 0 || file.size > MAX_LEGACY_SOLUTION_VIDEO_BYTES || !Object.hasOwn(videoTypes, file.type)) {
    throw new Error("Video file must be MP4 or WebM and at most 100 MiB");
  }
  const mimeType = file.type as SolutionVideoMimeType;
  const bytes = new Uint8Array(await file.arrayBuffer());
  if (!matchesVideoType(bytes, mimeType)) throw new Error("Uploaded file is not a valid MP4 or WebM video");
  const sha256 = digest(bytes);
  const path = storagePath(sha256, mimeType);
  if (!(await isStoredSolutionVideoAvailable(sha256, mimeType))) {
    const root = storageRoot();
    await mkdir(root, { recursive: true, mode: 0o700 });
    const stagingPath = join(root, `.${randomUUID()}.upload`);
    try {
      await writeFile(stagingPath, bytes, { flag: "wx", mode: 0o600 });
      // Concurrent uploads for this key have the same bytes. Publish only complete files.
      await rename(stagingPath, path);
    } finally {
      await rm(stagingPath, { force: true });
    }
  }
  return solutionVideoArtifact(sha256, mimeType, file.name, file.size);
}

function hasFileError(cause: unknown, code: string) {
  return typeof cause === "object" && cause !== null && "code" in cause && cause.code === code;
}

function uploadDirectory(upload: SolutionVideoUpload) {
  const key = createHash("sha256").update(JSON.stringify([
    upload.userId, upload.solutionId, upload.uploadId, upload.byteLength, upload.mimeType,
  ])).digest("hex");
  return join(storageRoot(), ".video-uploads", key);
}

async function expireVideoUploads() {
  const now = Date.now();
  if (now - lastUploadSweep < 60 * 60 * 1000) return;
  lastUploadSweep = now;
  const root = join(storageRoot(), ".video-uploads");
  await mkdir(root, { recursive: true, mode: 0o700 });
  for (const entry of await readdir(root, { withFileTypes: true })) {
    if (!entry.isDirectory() || !/^[a-f0-9]{64}$/.test(entry.name)) continue;
    const path = join(root, entry.name);
    const age = await stat(path).then((info) => now - info.mtimeMs, (cause) => {
      if (hasFileError(cause, "ENOENT")) return 0;
      throw cause;
    });
    if (age >= SOLUTION_VIDEO_UPLOAD_TTL_MS) await rm(path, { recursive: true, force: true });
  }
}

async function readCompletedUpload(directory: string): Promise<SolutionVideoArtifact | null> {
  try { return JSON.parse(await readFile(join(directory, "complete.json"), "utf8")); }
  catch (cause) {
    if (hasFileError(cause, "ENOENT")) return null;
    throw cause;
  }
}

export async function writeSolutionVideoPart(upload: SolutionVideoUpload, part: number, body: ReadableStream<Uint8Array>) {
  const expected = solutionVideoPartLength(upload.byteLength, part);
  if (!expected) throw new SolutionVideoUploadError("หมายเลขส่วนหรือขนาดวิดีโอไม่ถูกต้อง", 400);
  const directory = uploadDirectory(upload);
  if (part === 0) await expireVideoUploads();
  await mkdir(directory, { recursive: true, mode: 0o700 });
  if (await readCompletedUpload(directory)) return;
  const path = join(directory, String(part));
  const staging = join(directory, randomUUID());
  try {
    const present = await stat(path).then(() => true, (cause) => {
      if (hasFileError(cause, "ENOENT")) return false;
      throw cause;
    });
    if (present) return;
    let received = 0;
    const source = Readable.fromWeb(body as Parameters<typeof Readable.fromWeb>[0]);
    await pipeline(source, async function* (chunks: AsyncIterable<Buffer>) {
      for await (const chunk of chunks) {
        received += chunk.length;
        if (received > expected) throw new SolutionVideoUploadError("ชิ้นส่วนวิดีโอมีขนาดเกินกำหนด", 413);
        yield chunk;
      }
    }, createWriteStream(staging, { flags: "wx", mode: 0o600 }));
    if (received !== expected) throw new SolutionVideoUploadError("ขนาดชิ้นส่วนวิดีโอไม่ตรงกับไฟล์ที่เลือก", 400);
    if (!(await readCompletedUpload(directory))) {
      await link(staging, path).catch((cause) => { if (!hasFileError(cause, "EEXIST")) throw cause; });
    }
  } finally {
    await rm(staging, { force: true });
  }
}

async function assembleVideoUpload(upload: SolutionVideoUpload, directory: string, fileName: string) {
  const existing = await readCompletedUpload(directory);
  if (existing) return existing;
  const partCount = Math.ceil(upload.byteLength / SOLUTION_VIDEO_PART_BYTES);
  const parts = Array.from({ length: partCount }, (_, part) => join(directory, String(part)));
  const staging = join(directory, randomUUID());
  const receipt = join(directory, `${randomUUID()}.json`);
  try {
    for (let part = 0; part < parts.length; part++) {
      if ((await stat(parts[part])).size !== solutionVideoPartLength(upload.byteLength, part)) {
        throw new SolutionVideoUploadError("ชิ้นส่วนวิดีโอไม่ครบ กรุณาอัปโหลดอีกครั้ง", 409);
      }
    }
    const first = await open(parts[0], "r");
    try {
      const header = Buffer.alloc(12);
      const { bytesRead } = await first.read(header);
      if (!matchesVideoType(header.subarray(0, bytesRead), upload.mimeType)) {
        throw new SolutionVideoUploadError("ไฟล์ที่เลือกไม่ใช่วิดีโอ MP4 หรือ WebM ที่ถูกต้อง", 400);
      }
    } finally { await first.close(); }
    const hash = createHash("sha256");
    await pipeline(async function* () {
      for (const path of parts) {
        for await (const chunk of createReadStream(path)) {
          hash.update(chunk);
          yield chunk;
        }
      }
    }, createWriteStream(staging, { flags: "wx", mode: 0o600 }));
    const sha256 = hash.digest("hex");
    const path = storagePath(sha256, upload.mimeType);
    await rename(staging, path);
    const version = fileVersion(await stat(path, { bigint: true }));
    cacheValidation(`${sha256}:${upload.mimeType}:${version}`, Promise.resolve(true));
    const artifact = solutionVideoArtifact(sha256, upload.mimeType, fileName, upload.byteLength);
    await writeFile(receipt, JSON.stringify(artifact), { flag: "wx", mode: 0o600 });
    const receiptPath = join(directory, "complete.json");
    await link(receipt, receiptPath).catch((cause) => { if (!hasFileError(cause, "EEXIST")) throw cause; });
    await Promise.all(parts.map((part) => rm(part, { force: true })));
    return (await readCompletedUpload(directory)) ?? artifact;
  } catch (cause) {
    const completed = await readCompletedUpload(directory);
    if (completed) return completed;
    if (hasFileError(cause, "ENOENT")) throw new SolutionVideoUploadError("ชิ้นส่วนวิดีโอไม่ครบ กรุณาอัปโหลดอีกครั้ง", 409);
    throw cause;
  } finally {
    await Promise.all([rm(staging, { force: true }), rm(receipt, { force: true })]);
  }
}

export function completeSolutionVideoUpload(upload: SolutionVideoUpload, fileName: string) {
  const directory = uploadDirectory(upload);
  const pending = finalizingUploads.get(directory);
  if (pending) return pending;
  const completion = assembleVideoUpload(upload, directory, fileName).finally(() => finalizingUploads.delete(directory));
  finalizingUploads.set(directory, completion);
  return completion;
}

function fileVersion(stats: BigIntStats) {
  return `${stats.dev}:${stats.ino}:${stats.size}:${stats.mtimeNs}:${stats.ctimeNs}`;
}

function cacheValidation(key: string, validation: Promise<boolean>) {
  verifiedVideos.set(key, validation);
  if (verifiedVideos.size > MAX_CACHED_VALIDATIONS) {
    const oldest = verifiedVideos.keys().next().value;
    if (oldest) verifiedVideos.delete(oldest);
  }
}

async function verifyFile(file: FileHandle, version: string, sha256: string, mimeType: SolutionVideoMimeType) {
  const header = Buffer.alloc(12);
  const { bytesRead } = await file.read(header, 0, header.length, 0);
  if (!matchesVideoType(header.subarray(0, bytesRead), mimeType)) return false;
  const hash = createHash("sha256");
  for await (const chunk of file.createReadStream({ start: 0, autoClose: false })) hash.update(chunk);
  return hash.digest("hex") === sha256 && fileVersion(await file.stat({ bigint: true })) === version;
}

export async function openSolutionVideo(sha256: string, mimeType: SolutionVideoMimeType) {
  const path = storagePath(sha256, mimeType);
  let file: FileHandle;
  try { file = await open(path, "r"); }
  catch (cause) {
    if (typeof cause === "object" && cause !== null && "code" in cause && cause.code === "ENOENT") return null;
    throw cause;
  }
  let verified = false;
  try {
    const stats = await file.stat({ bigint: true });
    if (!stats.isFile() || stats.size > BigInt(MAX_SOLUTION_VIDEO_BYTES)) return null;
    const version = fileVersion(stats);
    const key = `${sha256}:${mimeType}:${version}`;
    let validation = verifiedVideos.get(key);
    if (!validation) {
      // Share the hash check across requests for the same file version.
      const pending = verifyFile(file, version, sha256, mimeType);
      const evict = () => { if (verifiedVideos.get(key) === pending) verifiedVideos.delete(key); };
      void pending.then((valid) => { if (!valid) evict(); }, evict);
      validation = pending;
      cacheValidation(key, pending);
    }
    verified = await validation;
    if (!verified) return null;
    return {
      size: Number(stats.size),
      close: () => file.close(),
      stream: (range?: { start: number; end: number } | null) =>
        Readable.toWeb(file.createReadStream(range ?? { start: 0 })) as ReadableStream<Uint8Array>,
    };
  } finally {
    if (!verified) await file.close();
  }
}

export async function isStoredSolutionVideoAvailable(sha256: string, mimeType: SolutionVideoMimeType) {
  const file = await openSolutionVideo(sha256, mimeType);
  if (!file) return false;
  await file.close();
  return true;
}

export async function hasStoredSolutionVideo(sha256: string, mimeType: SolutionVideoMimeType) {
  try {
    const file = await stat(storagePath(sha256, mimeType));
    return file.isFile() && file.size > 0 && file.size <= MAX_SOLUTION_VIDEO_BYTES;
  } catch {
    return false;
  }
}
