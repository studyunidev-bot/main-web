import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { ADMIN_UPLOAD_CHUNK_BYTES } from "../../src/components/webb/admin/admin-upload-size";
import { discardStagedUpload, readStagedBytes, stageUploadChunk } from "../../src/server/webb/staged-admin-upload";

test("staged exam PDF pieces are scoped to one editor, set, part and upload", async () => {
  const dir = await mkdtemp(join(tmpdir(), "webb-exam-pdf-"));
  const storageKey = process.env.NODE_ENV === "production" ? "WEBB_UAT_ARTIFACTS_DIR" : "WEBB_DEVELOPMENT_ARTIFACTS_DIR";
  const previous = process.env[storageKey];
  process.env[storageKey] = dir;
  const head = new Blob([new Uint8Array(ADMIN_UPLOAD_CHUNK_BYTES)]);
  const tail = new Blob(["final bytes"]);
  const upload = { uploadId: randomUUID(), byteLength: head.size + tail.size, userId: "admin", kind: "exam-pdf" as const, scope: ["set", "part"] };
  try {
    await stageUploadChunk(upload, 0, head.stream());
    await stageUploadChunk(upload, 0, head.stream());
    await assert.rejects(readStagedBytes(upload), { status: 409 });
    await assert.rejects(stageUploadChunk(upload, 1, new Blob(["short"]).stream()), { status: 400 });
    await assert.rejects(stageUploadChunk(upload, 1, head.stream()), { status: 413 });
    await stageUploadChunk(upload, 1, tail.stream());
    await assert.rejects(stageUploadChunk(upload, 1, new Blob(["other bytes"]).stream()), { status: 409 });
    for (const mismatch of [{ userId: "other" }, { scope: ["other", "part"] }, { scope: ["set", "other"] }, { uploadId: randomUUID() }]) {
      await assert.rejects(readStagedBytes({ ...upload, ...mismatch }), { status: 409 });
    }
    const pdf = await readStagedBytes(upload);
    assert.deepEqual(pdf.buffer, await new Blob([head, tail]).arrayBuffer());
    await discardStagedUpload(upload);
    await assert.rejects(readStagedBytes(upload), { status: 409 });
  } finally {
    if (previous === undefined) delete process.env[storageKey];
    else process.env[storageKey] = previous;
    await rm(dir, { recursive: true, force: true });
  }
});
