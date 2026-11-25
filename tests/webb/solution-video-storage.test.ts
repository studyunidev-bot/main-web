import assert from "node:assert/strict";
import { createHash, randomUUID } from "node:crypto";
import { mkdtemp, readdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import * as storage from "../../src/server/webb/solution-video-storage";
import { MAX_SOLUTION_VIDEO_BYTES, SOLUTION_VIDEO_PART_BYTES, solutionVideoPartLength } from "../../src/components/webb/solution-video-upload-contract";

test("a stored video serves only the requested bytes and checks integrity after a file change", async () => {
  const previous = process.env.WEBB_SOLUTION_VIDEO_DIR;
  const root = await mkdtemp(join(tmpdir(), "webb-video-test-"));
  process.env.WEBB_SOLUTION_VIDEO_DIR = root;
  try {
    const bytes = new Uint8Array([0, 0, 0, 12, 102, 116, 121, 112, 0, 0, 0, 0, 13, 14, 15]);
    const upload = new File([bytes], "sample.mp4", { type: "video/mp4" });
    const [saved, retry] = await Promise.all([storage.storeSolutionVideo(upload), storage.storeSolutionVideo(upload)]);
    assert.deepEqual(retry, saved);
    assert.deepEqual(await readdir(root), [`${saved.sha256}.mp4`]);
    const video = await storage.openSolutionVideo(saved.sha256, saved.mimeType);
    assert.ok(video);
    assert.equal(video.size, bytes.length);
    const body = video.stream({ start: 12, end: 13 });
    assert.deepEqual(new Uint8Array(await new Response(body).arrayBuffer()), bytes.slice(12, 14));

    await writeFile(join(root, `${saved.sha256}.mp4`), new Uint8Array([...bytes.slice(0, -1), 0]));
    assert.equal(await storage.openSolutionVideo(saved.sha256, saved.mimeType), null);
  } finally {
    if (previous === undefined) delete process.env.WEBB_SOLUTION_VIDEO_DIR;
    else process.env.WEBB_SOLUTION_VIDEO_DIR = previous;
    await rm(root, { recursive: true, force: true });
  }
});

test("chunks stay under the request ceiling and cover the whole 2 GB file", () => {
  assert.ok(SOLUTION_VIDEO_PART_BYTES < 100_000_000);
  assert.equal(MAX_SOLUTION_VIDEO_BYTES, 2_000_000_000);
  const partCount = Math.ceil(MAX_SOLUTION_VIDEO_BYTES / SOLUTION_VIDEO_PART_BYTES);
  assert.equal(Array.from({ length: partCount }, (_, part) => solutionVideoPartLength(MAX_SOLUTION_VIDEO_BYTES, part)!).reduce((total, size) => total + size), MAX_SOLUTION_VIDEO_BYTES);
  assert.equal(solutionVideoPartLength(MAX_SOLUTION_VIDEO_BYTES, partCount), null);
  assert.equal(solutionVideoPartLength(MAX_SOLUTION_VIDEO_BYTES + 1, 0), null);
});

test("video parts are bounded, isolated by Admin, retryable, and joined before playback", async () => {
  const previous = process.env.WEBB_SOLUTION_VIDEO_DIR;
  const root = await mkdtemp(join(tmpdir(), "webb-video-parts-test-"));
  process.env.WEBB_SOLUTION_VIDEO_DIR = root;
  try {
    const header = Buffer.from([0, 0, 0, 12, 102, 116, 121, 112, 0, 0, 0, 0]);
    const block = Buffer.alloc(1024 * 1024, 7);
    header.copy(block);
    const hash = createHash("sha256");
    const body = new ReadableStream<Uint8Array>({
      start(controller) {
        for (let offset = 0; offset < SOLUTION_VIDEO_PART_BYTES; offset += block.length) {
          const bytes = block.subarray(0, Math.min(block.length, SOLUTION_VIDEO_PART_BYTES - offset));
          hash.update(bytes);
          controller.enqueue(bytes);
        }
        controller.close();
      },
    });
    const tail = Buffer.from([42, 17, 3]);
    const upload = { uploadId: randomUUID(), solutionId: "solution-a", userId: "admin-a", byteLength: SOLUTION_VIDEO_PART_BYTES + tail.length, mimeType: "video/mp4" as const };
    await storage.writeSolutionVideoPart(upload, 0, body);
    await assert.rejects(storage.completeSolutionVideoUpload(upload, "lesson.mp4"), /ไม่ครบ/);
    await assert.rejects(storage.writeSolutionVideoPart(upload, 1, new Blob([tail.subarray(0, 2)]).stream()), /ขนาด/);
    await assert.rejects(storage.writeSolutionVideoPart(upload, 1, new Blob([tail, tail]).stream()), /ขนาด/);
    await storage.writeSolutionVideoPart(upload, 1, new Blob([tail]).stream());
    await storage.writeSolutionVideoPart(upload, 1, new Blob([tail]).stream());
    await assert.rejects(storage.completeSolutionVideoUpload({ ...upload, userId: "other-admin" }, "lesson.mp4"), /ไม่ครบ/);
    await assert.rejects(storage.completeSolutionVideoUpload({ ...upload, solutionId: "other-solution" }, "lesson.mp4"), /ไม่ครบ/);

    const [saved, replay] = await Promise.all([
      storage.completeSolutionVideoUpload(upload, "lesson.mp4"),
      storage.completeSolutionVideoUpload(upload, "lesson.mp4"),
    ]);
    assert.deepEqual(replay, saved);
    assert.equal(saved.sha256, hash.update(tail).digest("hex"));
    assert.equal(saved.byteLength, upload.byteLength);
    assert.deepEqual(await readdir(join(root, ".video-uploads", (await readdir(join(root, ".video-uploads")))[0])), ["complete.json"]);
    const video = await storage.openSolutionVideo(saved.sha256, saved.mimeType);
    assert.ok(video);
    const boundary = video.stream({ start: SOLUTION_VIDEO_PART_BYTES - 1, end: SOLUTION_VIDEO_PART_BYTES + 1 });
    assert.deepEqual(new Uint8Array(await new Response(boundary).arrayBuffer()), Uint8Array.from([7, 42, 17]));
  } finally {
    if (previous === undefined) delete process.env.WEBB_SOLUTION_VIDEO_DIR;
    else process.env.WEBB_SOLUTION_VIDEO_DIR = previous;
    await rm(root, { recursive: true, force: true });
  }
});
