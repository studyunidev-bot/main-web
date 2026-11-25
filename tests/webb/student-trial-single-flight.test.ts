import assert from "node:assert/strict";
import test from "node:test";
import { createLiveExamApi } from "../../src/components/webb/student/live-exam-api";

test("shares a pending anonymous trial start request for the same product and set", async () => {
  let releaseResponse: (() => void) | undefined;
  let requestCount = 0;
  const api = createLiveExamApi(async () => {
    requestCount += 1;
    await new Promise<void>((resolve) => { releaseResponse = resolve; });
    return {
      ok: true,
      status: 201,
      json: async () => ({ ok: true, data: { attempt: { id: "guest-attempt" } } }),
    };
  });

  const first = api.startTrial("tgat1", "A");
  const second = api.startTrial("tgat1", "A");
  assert.strictEqual(first, second);
  assert.equal(requestCount, 1);

  releaseResponse?.();
  assert.deepEqual(await first, { attempt: { id: "guest-attempt" } });
  assert.deepEqual(await second, { attempt: { id: "guest-attempt" } });

  const nextAttempt = api.startTrial("tgat1", "A");
  assert.notStrictEqual(nextAttempt, first);
  assert.equal(requestCount, 2);
  releaseResponse?.();
  await nextAttempt;
});
