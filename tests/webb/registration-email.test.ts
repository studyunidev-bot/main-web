import { randomUUID } from "node:crypto";
import assert from "node:assert/strict";
import test from "node:test";
import { POST as register } from "@/app/api/webb/auth/student/register/route";
import { GET as readSession } from "@/app/api/webb/auth/student/session/route";
import { webbPrisma as db } from "@/server/webb/prisma";
import { processRegistrationEmails } from "@/server/webb/registration-email";

const database = new URL(process.env.DATABASE_URL || "postgresql://localhost/unused");
// This suite exercises an entire queue and must only consume jobs from a disposable local database.
const isolated = ["localhost", "127.0.0.1"].includes(database.hostname) && database.pathname.startsWith("/webb_regmail_test_");
test("registration commits one welcome email, keeps the session usable and retries without a second delivery", { skip: !isolated }, async () => {
  const username = "mail_" + randomUUID().slice(0, 12);
  const email = username + "@example.invalid";
  const submit = (termsAccepted: boolean) => register(new Request("http://localhost/api/webb/auth/student/register", {
    method: "POST", headers: { origin: "http://localhost", host: "localhost", "Content-Type": "application/json" },
    body: JSON.stringify({ username, password: randomUUID(), citizenId: Date.now().toString(), firstName: "Local", lastName: "Test",
      phone: "0000000000", province: "กรุงเทพมหานคร", school: "Local", education: "อื่นๆ", email, termsAccepted }),
  }));
  assert.equal((await submit(false)).status, 400);
  assert.equal(await db.webbRegistrationEmail.count(), 0);
  const response = await submit(true);
  assert.equal(response.status, 201);
  const cookie = response.headers.get("set-cookie")!.split(";")[0];
  const session = await readSession(new Request("http://localhost/api/webb/auth/student/session", { headers: { cookie } }));
  assert.equal(session.status, 200);
  assert.equal((await submit(true)).status, 409);
  assert.equal(await db.webbRegistrationEmail.count(), 1);
  const job = await db.webbRegistrationEmail.findFirstOrThrow({ where: { recipient: email } });
  const where = { accountId: job.accountId };
  const retryNow = () => db.webbRegistrationEmail.update({ where, data: { nextAttemptAt: new Date(0) } });
  const gatewayKeys: string[] = [];
  const bodies: string[] = [];
  const gateway: typeof fetch = async (_url, init) => {
    gatewayKeys.push(new Headers(init?.headers).get("Idempotency-Key")!);
    bodies.push(String(init?.body));
    if (gatewayKeys.length === 1) throw Error("simulated loss of response");
    return Response.json({ id: "qa-resend-id" });
  };
  const originalKey = process.env.RESEND_API_KEY;
  const originalFrom = process.env.RESEND_FROM_EMAIL;
  try {
    delete process.env.RESEND_API_KEY;
    await processRegistrationEmails(gateway);
    assert.equal((await db.webbRegistrationEmail.findUniqueOrThrow({ where })).lastError, "EMAIL_PROVIDER_NOT_CONFIGURED");
    assert.equal(gatewayKeys.length, 0);
    process.env.RESEND_API_KEY = "local-test-key";
    process.env.RESEND_FROM_EMAIL = "webb@example.invalid";
    await retryNow();
    await Promise.all([processRegistrationEmails(gateway), processRegistrationEmails(gateway)]);
    const pending = await db.webbRegistrationEmail.findUniqueOrThrow({ where });
    assert.equal(pending.lastError, "RESEND_CONNECTION_ERROR");
    assert.ok(pending.nextAttemptAt && pending.nextAttemptAt.getTime() > Date.now());
    await retryNow();
    await processRegistrationEmails(gateway);
    await processRegistrationEmails(gateway);
    assert.deepEqual(gatewayKeys, Array(2).fill("webb-registration/" + job.accountId));
    assert.equal(bodies[0], bodies[1]);
    assert.deepEqual(JSON.parse(bodies[1]).to, [email]);
    assert.match(JSON.parse(bodies[1]).text, /\/webb\/login/);
    const saved = await db.webbRegistrationEmail.findUniqueOrThrow({ where });
    assert.ok(saved.acceptedAt);
    assert.equal(saved.providerId, "qa-resend-id");
    assert.equal(saved.nextAttemptAt, null);
    assert.equal(await db.webbAuditLog.count({ where: { target: { contains: "qa-resend-id" }, action: "Resend รับอีเมลแจ้งสมัครสมาชิกแล้ว" } }), 1);
    // An abandoned lease after the provider's idempotency window must not result in another request.
    await db.webbRegistrationEmail.update({ where, data: { acceptedAt: null, providerId: null, firstAttemptAt: new Date(0), nextAttemptAt: new Date(0) } });
    await processRegistrationEmails(gateway);
    assert.equal(gatewayKeys.length, 2);
    assert.equal((await db.webbRegistrationEmail.findUniqueOrThrow({ where })).lastError, "RETRY_WINDOW_ENDED");
  } finally {
    if (originalKey === undefined) delete process.env.RESEND_API_KEY;
    else process.env.RESEND_API_KEY = originalKey;
    if (originalFrom === undefined) delete process.env.RESEND_FROM_EMAIL;
    else process.env.RESEND_FROM_EMAIL = originalFrom;
    await db.$disconnect();
  }
});
