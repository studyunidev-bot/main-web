import { createHash } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { createExamArtifactRef } from "../../components/webb/exam-artifact-core.mjs";
import type { ExamArtifactStorage } from "../../components/webb/exam-artifact-storage";
import type { ExamArtifactRef } from "../../components/webb/student/exam-version-contract";
import { assertReadableWebbPdf } from "./pdf-validation";

function sha256(bytes: Uint8Array): string {
  return createHash("sha256").update(bytes).digest("hex");
}

function isAlreadyStored(error: unknown): boolean {
  return typeof error === "object" && error !== null && "code" in error && error.code === "EEXIST";
}

/** Local Development filesystem adapter. Production must inject an immutable object-store adapter. */
export class FileSystemExamArtifactStorage implements ExamArtifactStorage {
  private readonly rootDirectory: string;

  constructor(rootDirectory: string) {
    this.rootDirectory = rootDirectory;
  }

  async store(file: Blob, partId: string, fileName?: string): Promise<ExamArtifactRef> {
    const base = await createExamArtifactRef(file, partId, fileName);
    const bytes = new Uint8Array(await file.arrayBuffer());
    if (sha256(bytes) !== base.sha256) throw new Error("PDF hash changed while storing artifact");
    await assertReadableWebbPdf(bytes);
    const ref = Object.freeze({ ...base, objectKey: `devfs://${base.sha256}`, objectVersion: base.sha256 });
    await mkdir(this.rootDirectory, { recursive: true, mode: 0o700 });
    const path = join(this.rootDirectory, `${base.sha256}.pdf`);

    try {
      await writeFile(path, bytes, { flag: "wx", mode: 0o600 });
    } catch (error) {
      if (!isAlreadyStored(error)) throw error;
      const stored = await readFile(path);
      if (sha256(stored) !== base.sha256) throw new Error("Existing immutable artifact hash mismatch");
    }
    return ref;
  }

  async read(ref: ExamArtifactRef): Promise<Blob | null> {
    if (!/^[a-f0-9]{64}$/.test(ref.sha256)
      || ref.objectKey !== `devfs://${ref.sha256}`
      || ref.objectVersion !== ref.sha256
      || !ref.id.endsWith(`-${ref.sha256}`)) return null;

    let bytes: Buffer;
    try {
      bytes = await readFile(join(this.rootDirectory, `${ref.sha256}.pdf`));
    } catch (error) {
      if (typeof error === "object" && error !== null && "code" in error && error.code === "ENOENT") return null;
      throw error;
    }
    if (sha256(bytes) !== ref.sha256 || bytes.toString("ascii", 0, 5) !== "%PDF-") return null;
    return new Blob([new Uint8Array(bytes)], { type: "application/pdf" });
  }

  async readForPublication(ref: ExamArtifactRef): Promise<Blob | null> {
    const file = await this.read(ref);
    if (file) await assertReadableWebbPdf(new Uint8Array(await file.arrayBuffer()));
    return file;
  }
}

export function examArtifactDirectory() {
  if (process.env.NODE_ENV === "production") {
    const uatDirectory = process.env.WEBB_UAT_ARTIFACTS_DIR;
    if (!uatDirectory) throw new Error("WebB UAT Artifact Storage is not configured");
    return uatDirectory;
  }
  return process.env.WEBB_DEVELOPMENT_ARTIFACTS_DIR || join(process.cwd(), ".local", "webb-artifacts");
}

export function createDevelopmentExamArtifactStorage(): FileSystemExamArtifactStorage {
  return new FileSystemExamArtifactStorage(examArtifactDirectory());
}
