import test from "node:test";
import assert from "node:assert/strict";
import { isValidWebbSolutionVideoChoice } from "@/server/webb/solutions-contract";
import { parseSolutionVideoRange } from "@/server/webb/solution-video-range";
import { solutionVideoSource } from "@/components/webb/student/solution-video-utils";
import { uploadAdminSolutionVideoApi } from "@/components/webb/admin/webb-admin-api";
import { SOLUTION_VIDEO_PART_BYTES } from "@/components/webb/solution-video-upload-contract";

const sha256 = "a".repeat(64);

test("Solution video accepts exactly one URL or uploaded source", () => {
  assert.equal(isValidWebbSolutionVideoChoice({ videoUrl: "https://example.com/video.mp4" }), true);
  assert.equal(isValidWebbSolutionVideoChoice({ videoUrl: "http://example.com/video.mp4" }), false);
  assert.equal(isValidWebbSolutionVideoChoice({ kind: "Video", videoUrl: "" }), false);
  assert.equal(isValidWebbSolutionVideoChoice({ kind: "PDF", videoUrl: "" }), true);
  assert.equal(isValidWebbSolutionVideoChoice({ videoUrl: "", videoObjectId: sha256, videoSha256: sha256, videoMimeType: "video/mp4", videoName: "lesson.mp4" }), true);
  assert.equal(isValidWebbSolutionVideoChoice({ videoUrl: "https://example.com/video.mp4", videoObjectId: sha256, videoSha256: sha256, videoMimeType: "video/mp4", videoName: "lesson.mp4" }), false);
  assert.equal(isValidWebbSolutionVideoChoice({ videoObjectId: sha256, videoSha256: "b".repeat(64), videoMimeType: "video/mp4", videoName: "lesson.mp4" }), false);
});

test("Student player accepts only the protected local video route", () => {
  const route = "/api/webb/student/solutions/11111111-1111-4111-8111-111111111111/video";
  assert.deepEqual(solutionVideoSource(route), { kind: "file", src: route });
  assert.equal(solutionVideoSource("/api/webb/student/solutions/../video"), null);
  assert.equal(solutionVideoSource("/uploads/lesson.mp4"), null);
});

test("Video ranges support browser seeking and reject invalid requests", () => {
  assert.deepEqual(parseSolutionVideoRange("bytes=0-99", 1000), { start: 0, end: 99 });
  assert.deepEqual(parseSolutionVideoRange("bytes=900-", 1000), { start: 900, end: 999 });
  assert.deepEqual(parseSolutionVideoRange("bytes=-100", 1000), { start: 900, end: 999 });
  assert.equal(parseSolutionVideoRange("bytes=1000-", 1000), false);
  assert.equal(parseSolutionVideoRange("bytes=0-1,10-11", 1000), false);
});

test("retrying a video save resumes from the first unconfirmed part", async (t) => {
  const byteLength = SOLUTION_VIDEO_PART_BYTES + 3;
  const file = new File([], "lesson.webm", { type: "video/webm" });
  const slices: Array<[number, number]> = [];
  Object.defineProperty(file, "size", { value: byteLength });
  t.mock.method(file, "slice", (start: number, end: number) => {
    slices.push([start, end]);
    return new Blob();
  });
  const parts: Array<string | null> = [];
  const uploadIds = new Set<string | null>();
  const progress: number[] = [];
  t.mock.method(globalThis, "fetch", async (input: string) => {
    const params = new URL(input, "http://localhost").searchParams;
    parts.push(params.get("part"));
    uploadIds.add(params.get("uploadId"));
    if (parts.length === 2) return Response.json({ ok: false, error: "session expired" }, { status: 401 });
    if (parts.length === 3) return Response.json({ ok: false }, { status: 503 });
    return Response.json({ ok: true, data: { id: sha256 } });
  });

  await assert.rejects(uploadAdminSolutionVideoApi("solution-id", file, (value) => progress.push(value)), /session expired/);
  const saved = await uploadAdminSolutionVideoApi("solution-id", file, (value) => progress.push(value));
  assert.equal(saved.id, sha256);
  assert.equal(uploadIds.size, 1);
  assert.deepEqual(parts, ["0", "1", "1", "1", null]);
  assert.deepEqual(slices, [[0, SOLUTION_VIDEO_PART_BYTES], [SOLUTION_VIDEO_PART_BYTES, byteLength], [SOLUTION_VIDEO_PART_BYTES, byteLength]]);
  assert.deepEqual(progress, [0, 99, 99, 100]);
});
