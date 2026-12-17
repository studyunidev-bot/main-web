import test from "node:test";
import assert from "node:assert/strict";
import { isValidWebbSolutionVideoChoice } from "@/server/webb/solutions-contract";
import { parseSolutionVideoRange } from "@/server/webb/solution-video-range";
import { readSolutionDetails, solutionSocialLinks, solutionVideoSource } from "@/components/webb/student/solution-video-utils";
import { uploadAdminSolutionVideoApi, type SolutionVideoUploadProgress } from "@/components/webb/admin/webb-admin-api";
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

test("solution details include only authored text and configured HTTPS channels", () => {
  const empty = readSolutionDetails({ tutor: "  ", duration: null });
  assert.ok(Object.values(empty).every((value) => value === ""));
  assert.deepEqual(solutionSocialLinks(empty), []);

  const details = readSolutionDetails({ summary: " A ", tutorBio: "B", lineUrl: "https://example.org/tutor", facebookUrl: "http://example.org" });
  assert.equal(details.summary, "A");
  assert.equal(details.tutorBio, "B");
  assert.equal(details.tutor, "");
  assert.deepEqual(solutionSocialLinks(details), [{ label: "LINE", href: "https://example.org/tutor" }]);
});

test("Video ranges support browser seeking and reject invalid requests", () => {
  assert.deepEqual(parseSolutionVideoRange("bytes=0-99", 1000), { start: 0, end: 99 });
  assert.deepEqual(parseSolutionVideoRange("bytes=900-", 1000), { start: 900, end: 999 });
  assert.deepEqual(parseSolutionVideoRange("bytes=-100", 1000), { start: 900, end: 999 });
  assert.equal(parseSolutionVideoRange("bytes=1000-", 1000), false);
  assert.equal(parseSolutionVideoRange("bytes=0-1,10-11", 1000), false);
});

test("video save reports progress within each part and retries from the last confirmed byte", async (t) => {
  const partLength = SOLUTION_VIDEO_PART_BYTES;
  const byteLength = partLength * 2.5;
  const file = new File([], "lesson.webm", { type: "video/webm" });
  const slices: Array<[number, number]> = [];
  Object.defineProperty(file, "size", { value: byteLength });
  t.mock.method(file, "slice", (start: number, end: number) => {
    slices.push([start, end]);
    return new Blob();
  });
  const parts: Array<string | null> = [];
  const uploadIds = new Set<string | null>();
  const progress: SolutionVideoUploadProgress[] = [];
  let time = 0;
  t.mock.method(performance, "now", () => time);
  const recordRequest = (input: string) => {
    const params = new URL(input, "http://localhost").searchParams;
    parts.push(params.get("part"));
    uploadIds.add(params.get("uploadId"));
  };

  class VideoPartRequest {
    url = "";
    status = 200;
    response: { ok: boolean; error?: string } = { ok: true };
    upload: { onprogress?: (event: { loaded: number }) => void } = {};
    onload?: () => void;
    open(method: string, url: string) {
      assert.equal(method, "PUT");
      this.url = url;
    }
    setRequestHeader(name: string, value: string) {
      assert.equal(name, "Content-Type");
      assert.equal(value, "application/octet-stream");
    }
    send() {
      recordRequest(this.url);
      const lastPart = parts.at(-1) === "2";
      const size = lastPart ? partLength / 2 : partLength;
      time += 4_000;
      this.upload.onprogress?.({ loaded: size / 2 });
      time += 4_000;
      this.upload.onprogress?.({ loaded: size });
      if (lastPart) assert.deepEqual(progress.at(-1), { percent: 99, remainingSeconds: null });
      if (parts.length === 2) {
        this.status = 401;
        this.response = { ok: false, error: "session expired" };
      }
      if (parts.length === 3) {
        this.status = 503;
        this.response = { ok: false };
      }
      this.onload?.();
    }
  }
  const originalRequest = Object.getOwnPropertyDescriptor(globalThis, "XMLHttpRequest");
  Object.defineProperty(globalThis, "XMLHttpRequest", { configurable: true, value: VideoPartRequest });
  t.after(() => {
    if (originalRequest) Object.defineProperty(globalThis, "XMLHttpRequest", originalRequest);
    else Reflect.deleteProperty(globalThis, "XMLHttpRequest");
  });
  t.mock.method(globalThis, "fetch", async (input: string, init: RequestInit) => {
    assert.equal(init.method, "POST");
    assert.deepEqual(progress.at(-1), { percent: 100, remainingSeconds: null });
    recordRequest(input);
    return Response.json({ ok: true, data: { id: sha256 } });
  });

  await assert.rejects(uploadAdminSolutionVideoApi("solution-id", file, (value) => progress.push(value)), /session expired/);
  const saved = await uploadAdminSolutionVideoApi("solution-id", file, (value) => progress.push(value));
  assert.equal(saved.id, sha256);
  assert.equal(uploadIds.size, 1);
  assert.deepEqual(parts, ["0", "1", "1", "1", "2", null]);
  assert.deepEqual(slices, [[0, partLength], [partLength, 2 * partLength], [partLength, 2 * partLength], [2 * partLength, byteLength]]);
  assert.deepEqual(progress.map(({ percent }) => percent), [0, 20, 40, 60, 80, 40, 60, 80, 40, 60, 80, 90, 99, 100]);
  assert.deepEqual(progress[1], { percent: 20, remainingSeconds: 16 });
  assert.deepEqual(progress[8], { percent: 40, remainingSeconds: null });
});
