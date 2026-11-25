import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import test from "node:test";
import { hashPasswordResetCode, passwordResetCodeMatches, passwordResetResendAt } from "../../src/server/webb/student-password-reset";
import { getWebbStudentSessionSecret } from "../../src/server/webb/student-session-core";

test("reset codes are tied to their delivery address and pending legacy codes remain usable", (t) => {
  const previous = process.env.WEBB_STUDENT_SESSION_SECRET;
  process.env.WEBB_STUDENT_SESSION_SECRET = "unit-test-password-reset-key";
  t.after(() => {
    if (previous === undefined) delete process.env.WEBB_STUDENT_SESSION_SECRET;
    else process.env.WEBB_STUDENT_SESSION_SECRET = previous;
  });

  const issuedAt = Date.now();
  const account = { id: "student-account", updatedAt: new Date(issuedAt - 1000) };
  const email = "student@example.invalid";
  const code = "123456";
  const resendAfter = passwordResetResendAt(issuedAt);
  const challenge = { otpHash: hashPasswordResetCode(account.id, email, code), resendAfter };
  assert.match(challenge.otpHash, /^v2:[a-f0-9]{64}$/);
  assert.equal(passwordResetCodeMatches(account, email, code, challenge), true);
  assert.notEqual(hashPasswordResetCode(account.id, "other@example.invalid", code), challenge.otpHash);

  const secret = getWebbStudentSessionSecret(process.env);
  assert.ok(secret);
  const otpHash = createHmac("sha256", secret).update(`studyunith:webb:password-reset:v1:${account.id}:${code}`).digest("hex");
  assert.equal(passwordResetCodeMatches(account, email, code, { otpHash, resendAfter }), true);
});
