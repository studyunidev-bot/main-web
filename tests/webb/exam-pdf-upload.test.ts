import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { EXAM_PDF_CHUNK_BYTES } from "../../src/components/webb/admin/exam-pdf-upload";
import { discardExamPdfUpload, readStagedExamPdf, stageExamPdfChunk } from "../../src/server/webb/exam-pdf-upload";

test("staged exam PDF pieces are scoped to one editor, set, part and upload", async () => {
  const dir = await mkdtemp(join(tmpdir(), "webb-exam-pdf-"));
  const storageKey = process.env.NODE_ENV === "production" ? "WEBB_UAT_ARTIFACTS_DIR" : "WEBB_DEVELOPMENT_ARTIFACTS_DIR";
  const previous = process.env[storageKey];
  process.env[storageKey] = dir;
  const head = new Blob([new Uint8Array(EXAM_PDF_CHUNK_BYTES)]);
  const tail = new Blob(["final bytes"]);
  const upload = { uploadId: randomUUID(), byteLength: head.size + tail.size, userId: "admin", examSetId: "set", partId: "part" };
  try {
    await stageExamPdfChunk(upload, 0, head.stream());
    await stageExamPdfChunk(upload, 0, head.stream());
    await assert.rejects(readStagedExamPdf(upload, "test.pdf"), { status: 409 });
    await assert.rejects(stageExamPdfChunk(upload, 1, new Blob(["short"]).stream()), { status: 400 });
    await assert.rejects(stageExamPdfChunk(upload, 1, head.stream()), { status: 413 });
    await stageExamPdfChunk(upload, 1, tail.stream());
    await assert.rejects(stageExamPdfChunk(upload, 1, new Blob(["other bytes"]).stream()), { status: 409 });
    for (const mismatch of [{ userId: "other" }, { examSetId: "other" }, { partId: "other" }, { uploadId: randomUUID() }]) {
      await assert.rejects(readStagedExamPdf({ ...upload, ...mismatch }, "test.pdf"), { status: 409 });
    }
    const pdf = await readStagedExamPdf(upload, "test.pdf");
    assert.equal(pdf.name, "test.pdf");
    assert.deepEqual(await pdf.arrayBuffer(), await new Blob([head, tail]).arrayBuffer());
    await discardExamPdfUpload(upload);
    await assert.rejects(readStagedExamPdf(upload, "test.pdf"), { status: 409 });
  } finally {
    if (previous === undefined) delete process.env[storageKey];
    else process.env[storageKey] = previous;
    await rm(dir, { recursive: true, force: true });
  }
});
