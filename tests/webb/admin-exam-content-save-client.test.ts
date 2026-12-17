import assert from "node:assert/strict";
import { test } from "node:test";
import { saveAndActivateAdminExamContentApi } from "../../src/components/webb/admin/webb-admin-api";
import type { AdminExamPartSettings } from "../../src/components/webb/admin/admin-exam-part-settings-contract";

const settings: AdminExamPartSettings = {
  questionCount: 1,
  questionStart: 1,
  durationMinutes: 15,
  choiceCount: 4,
  scoreMaximum: 1,
  responseMode: "single",
  answers: [{ type: "single", value: "1", score: 1 }],
};

test("a failed or invalid version lookup never sends a content save", async (t) => {
  const fetch = t.mock.method(globalThis, "fetch", async () => new Response());
  for (const status of [403, 409, 503]) {
    fetch.mock.mockImplementation(async () => Response.json({ ok: false, error: `lookup failed ${status}` }, { status }));
    fetch.mock.resetCalls();
    await assert.rejects(saveAndActivateAdminExamContentApi("dynamic-set", "part", settings), new RegExp(`lookup failed ${status}`));
    assert.equal(fetch.mock.callCount(), 1);
  }
  fetch.mock.mockImplementation(async () => Response.json({ ok: true, data: {} }));
  fetch.mock.resetCalls();
  await assert.rejects(saveAndActivateAdminExamContentApi("dynamic-set", "part", settings));
  assert.equal(fetch.mock.callCount(), 1);
});

test("content save submits a version, a confirmed first version, or explicit draft-only intent", async (t) => {
  for (const data of [{ activeVersionId: "version-2" }, { activeVersionId: "" }, { draftOnly: true }] as const) {
    const fetch = t.mock.method(globalThis, "fetch", async (_url: string, init?: RequestInit) => {
      if (!init?.method) return Response.json({ ok: true, data });
      const form = init.body as FormData;
      assert.equal(form.get("expectedActiveVersionId"), "activeVersionId" in data ? data.activeVersionId : null);
      assert.equal(form.get("draftOnly"), "draftOnly" in data ? "1" : null);
      return Response.json({ ok: true, data: { state: "draft" } });
    });
    try {
      assert.equal((await saveAndActivateAdminExamContentApi("dynamic-set", "part", settings)).state, "draft");
      assert.equal(fetch.mock.callCount(), 2);
    } finally {
      fetch.mock.restore();
    }
  }
});

test("a large PDF is sent below the proxy limit and saved only after the last chunk", async (t) => {
  const original = new Uint8Array(2 * 1024 * 1024 + 9).fill(37);
  const file = new File([original], "ข้อสอบ.pdf", { type: "application/pdf" });
  const parts: Uint8Array[] = [];
  let uploadId: string | null = null;
  let rejectChunk = true;
  let saves = 0;
  t.mock.method(globalThis, "fetch", async (url: string, init: RequestInit) => {
    if (!init.method) return Response.json({ ok: true, data: { activeVersionId: "v1" } });
    if (init.method === "PUT") {
      const query = new URL(url, "http://localhost").searchParams;
      const chunk = init.body as Blob;
      assert.ok(chunk.size < 1024 * 1024);
      assert.equal(query.get("partId"), "part");
      assert.equal(query.get("byteLength"), String(file.size));
      if (rejectChunk) return Response.json({ ok: false, error: "upload failed" }, { status: 503 });
      assert.equal(Number(query.get("index")), parts.length);
      uploadId ??= query.get("uploadId");
      assert.equal(query.get("uploadId"), uploadId);
      parts.push(new Uint8Array(await chunk.arrayBuffer()));
      return Response.json({ ok: true });
    }
    const form = init.body as FormData;
    assert.equal(form.get("pdf"), null);
    assert.equal(form.get("uploadId"), uploadId);
    assert.equal(form.get("byteLength"), String(file.size));
    assert.equal(form.get("pdfName"), file.name);
    assert.equal(form.get("expectedActiveVersionId"), "v1");
    assert.equal(form.get("settings"), JSON.stringify(settings));
    assert.deepEqual(Buffer.concat(parts), Buffer.from(original));
    saves++;
    return Response.json({ ok: true, data: { state: "published" } });
  });
  await assert.rejects(saveAndActivateAdminExamContentApi("set", "part", settings, file), /upload failed/);
  assert.equal(saves, 0);
  rejectChunk = false;
  assert.equal((await saveAndActivateAdminExamContentApi("set", "part", settings, file)).state, "published");
  assert.equal(saves, 1);
});
