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
