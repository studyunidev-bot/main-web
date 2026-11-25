import assert from "node:assert/strict";
import test from "node:test";
import {
  buildTrialGuestSessionCookie,
  createTrialGuestSessionToken,
  createGuestTrialActiveKey,
  getTrialGuestSessionHash,
  readTrialGuestSessionToken,
  resolveTrialAttemptOwner,
} from "../../src/server/webb/trial-guest-session";

test("creates an opaque guest token and stores only a stable digest", () => {
  const token = createTrialGuestSessionToken();
  assert.match(token, /^[A-Za-z0-9_-]{43}$/);
  assert.match(getTrialGuestSessionHash(token), /^[a-f0-9]{64}$/);
  assert.notEqual(getTrialGuestSessionHash(token), token);
});

test("reads only the exact guest-session cookie name", () => {
  const token = "A".repeat(43);
  const request = new Request("https://studyunith.example/api/webb/exam/trial/attempts", {
    headers: { cookie: `other_webb_trial_guest=${"B".repeat(43)}; webb_trial_guest_session=${token}` },
  });
  assert.equal(readTrialGuestSessionToken(request), token);
});

test("binds anonymous trial attempts to one opaque guest session and separates other sessions", () => {
  const first = resolveTrialAttemptOwner(new Request("https://studyunith.example/api/webb/exam/trial/attempts"), null, true);
  assert.ok(first.owner?.guestSessionHash);
  assert.ok(first.setCookie);
  const firstKey = createGuestTrialActiveKey(first.owner.guestSessionHash, "tgat1", "A");
  const sameBrowser = resolveTrialAttemptOwner(new Request("https://studyunith.example/api/webb/exam/trial/attempts", {
    headers: { cookie: first.setCookie.split(";")[0] },
  }));
  assert.deepEqual(sameBrowser.owner, first.owner);

  const otherBrowser = resolveTrialAttemptOwner(new Request("https://studyunith.example/api/webb/exam/trial/attempts"), null, true);
  assert.ok(otherBrowser.owner?.guestSessionHash);
  assert.notEqual(createGuestTrialActiveKey(otherBrowser.owner.guestSessionHash, "tgat1", "A"), firstKey);
  assert.equal(resolveTrialAttemptOwner(new Request("https://studyunith.example/api/webb/exam/trial/attempts")).owner, null);
});

test("authenticated trial attempts keep student ownership instead of adopting guest cookies", () => {
  const request = new Request("https://studyunith.example/api/webb/exam/trial/attempts", {
    headers: { cookie: `webb_trial_guest_session=${"A".repeat(43)}` },
  });
  assert.deepEqual(resolveTrialAttemptOwner(request, "student-1").owner, {
    studentId: "student-1",
    guestSessionHash: null,
  });
});

test("uses an HttpOnly same-site cookie scoped to trial APIs and secures HTTPS", () => {
  const cookie = buildTrialGuestSessionCookie("A".repeat(43), new Request("https://studyunith.example/api/webb/exam/trial"));
  assert.match(cookie, /^webb_trial_guest_session=/);
  assert.match(cookie, /; Path=\/api\/webb\/exam\/trial/);
  assert.match(cookie, /; HttpOnly/);
  assert.match(cookie, /; SameSite=Lax/);
  assert.match(cookie, /; Secure(?:;|$)/);
});
