import "server-only";
import { createHash } from "node:crypto";
import { mkdir, readFile, stat, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { assertReadableWebbPdf, InvalidWebbPdfError } from "./pdf-validation";

export const MAX_SOLUTION_PDF_BYTES = 50 * 1024 * 1024;

function digest(bytes: Uint8Array) {
  return createHash("sha256").update(bytes).digest("hex");
}

function storagePath(sha256: string) {
  if (!/^[a-f0-9]{64}$/.test(sha256)) throw new Error("Solution PDF identifier is invalid");
  const root = process.env.NODE_ENV === "production"
    ? process.env.WEBB_UAT_SOLUTION_ARTIFACTS_DIR
    : process.env.WEBB_DEVELOPMENT_SOLUTION_ARTIFACTS_DIR || join(process.cwd(), ".local", "webb-solution-artifacts");
  if (!root) throw new Error("Solution PDF storage is not configured");
  return { root, path: join(root, `${sha256}.pdf`) };
}

export async function storeSolutionPdf(file: File) {
  if (file.size <= 0 || file.size > MAX_SOLUTION_PDF_BYTES || file.type !== "application/pdf") {
    throw new Error("PDF file is invalid or exceeds 50 MiB");
  }
  const bytes = new Uint8Array(await file.arrayBuffer());
  await assertReadableWebbPdf(bytes);
  const sha256 = digest(bytes);
  const { root, path } = storagePath(sha256);
  await mkdir(root, { recursive: true, mode: 0o700 });
  try {
    await writeFile(path, bytes, { flag: "wx", mode: 0o600 });
  } catch (cause) {
    if (typeof cause !== "object" || cause === null || !("code" in cause) || cause.code !== "EEXIST") throw cause;
    const existing = await readFile(path);
    if (digest(existing) !== sha256) throw new Error("Stored solution PDF failed integrity verification");
  }
  return { id: sha256, sha256, fileName: file.name.replace(/[\u0000-\u001f\u007f/\\"]/g, "_").slice(0, 180) || "solution.pdf", byteLength: file.size };
}

export async function readSolutionPdf(sha256: string) {
  const { path } = storagePath(sha256);
  let bytes: Buffer;
  try { bytes = await readFile(path); }
  catch (cause) {
    if (typeof cause === "object" && cause !== null && "code" in cause && cause.code === "ENOENT") return null;
    throw cause;
  }
  if (digest(bytes) !== sha256 || new TextDecoder().decode(bytes.subarray(0, 5)) !== "%PDF-" || bytes.length > MAX_SOLUTION_PDF_BYTES) return null;
  return new Blob([new Uint8Array(bytes)], { type: "application/pdf" });
}

export async function isValidSolutionPdfReference(content: Record<string, unknown>): Promise<boolean> {
  const { pdfSha256, pdfObjectId } = content;
  if (pdfSha256 === undefined && pdfObjectId === undefined) return true;
  if (typeof pdfSha256 !== "string" || !/^[a-f0-9]{64}$/.test(pdfSha256) || pdfObjectId !== pdfSha256) return false;

  const file = await readSolutionPdf(pdfSha256);
  if (!file) return false;
  try {
    await assertReadableWebbPdf(new Uint8Array(await file.arrayBuffer()));
    return true;
  } catch (error) {
    if (error instanceof InvalidWebbPdfError) return false;
    throw error;
  }
}

export async function hasStoredSolutionPdf(sha256: string) {
  try {
    const file = await stat(storagePath(sha256).path);
    return file.isFile() && file.size > 0 && file.size <= MAX_SOLUTION_PDF_BYTES;
  } catch {
    return false;
  }
}
