import assert from "node:assert/strict";
import test from "node:test";
import { loadTrialPdfBytes } from "@/components/webb/student/trial-pdf-cache";

test("loadTrialPdfBytes reuses cached PDF bytes across repeated requests without re-fetching", async () => {
  const originalFetch = globalThis.fetch;
  let fetchCount = 0;
  globalThis.fetch = (async () => {
    fetchCount += 1;
    return new Response(new Uint8Array([37, 80, 68, 70, 45]), { status: 200 });
  }) as typeof fetch;

  try {
    const cache = new Map<string, Promise<ArrayBuffer>>();
    const first = await loadTrialPdfBytes("/api/webb/exam/trial/artifacts?id=1", cache);
    const second = await loadTrialPdfBytes("/api/webb/exam/trial/artifacts?id=1", cache);
    assert.equal(fetchCount, 1);
    assert.equal(first.byteLength, 5);
    assert.equal(second.byteLength, 5);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("loadTrialPdfBytes maintains LRU order and evicts failed downloads for retry", async () => {
  const originalFetch = globalThis.fetch;
  let failNext = true;
  let fetchCount = 0;
  globalThis.fetch = (async (input: RequestInfo | URL) => {
    fetchCount += 1;
    const url = String(input);
    if (url.includes("fail") && failNext) {
      failNext = false;
      return new Response("error", { status: 503 });
    }
    return new Response(new Uint8Array([37, 80, 68, 70]), { status: 200 });
  }) as typeof fetch;

  try {
    const cache = new Map<string, Promise<ArrayBuffer>>();
    await assert.rejects(() => loadTrialPdfBytes("/pdf/fail", cache), /HTTP 503/);
    const retried = await loadTrialPdfBytes("/pdf/fail", cache);
    assert.equal(retried.byteLength, 4);
    assert.equal(fetchCount, 2);

    // Populate multiple entries and verify recently accessed entry stays cached
    await loadTrialPdfBytes("/pdf/1", cache);
    await loadTrialPdfBytes("/pdf/2", cache);
    await loadTrialPdfBytes("/pdf/3", cache);
    await loadTrialPdfBytes("/pdf/1", cache); // touch /pdf/1
    const keys = [...cache.keys()];
    assert.equal(keys[keys.length - 1], "/pdf/1");
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("loadTrialPdfBytes keeps the most recently used files within a total byte budget", async (t) => {
  const originalFetch = globalThis.fetch;
  t.after(() => { globalThis.fetch = originalFetch; });
  globalThis.fetch = (async () => ({
    ok: true, arrayBuffer: async () => new ArrayBuffer(23 * 1024 * 1024),
  }) as Response) as typeof fetch;
  const cache = new Map<string, Promise<ArrayBuffer>>();

  await loadTrialPdfBytes("/pdf/1", cache);
  await loadTrialPdfBytes("/pdf/2", cache);
  await loadTrialPdfBytes("/pdf/1", cache);
  await loadTrialPdfBytes("/pdf/3", cache);

  assert.deepEqual([...cache.keys()], ["/pdf/1", "/pdf/3"]);
});

