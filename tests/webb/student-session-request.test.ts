import assert from "node:assert/strict";
import test from "node:test";
import { fetchWebbStudentSession } from "@/components/webb/webb-client-api";

test("concurrent session readers share a request and later reads check the current session", async (t) => {
  const originalFetch = globalThis.fetch;
  t.after(() => { globalThis.fetch = originalFetch; });
  let calls = 0;
  globalThis.fetch = (async () => {
    calls++;
    return calls === 1 ? Response.json({ ok: true }) : Response.json({ ok: false }, { status: 401 });
  }) as typeof fetch;

  const first = fetchWebbStudentSession();
  const second = fetchWebbStudentSession();
  assert.deepEqual(await Promise.all([first.then((r) => r.json()), second.then((r) => r.json())]), [{ ok: true }, { ok: true }]);
  assert.equal(calls, 1);
  assert.equal((await fetchWebbStudentSession()).status, 401);
  assert.equal(calls, 2);
});
