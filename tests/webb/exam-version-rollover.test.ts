import test from "node:test";
import assert from "node:assert/strict";
import { createLiveExamApi, LiveExamApiError } from "../../src/components/webb/student/live-exam-api.ts";

async function getRolloverModule() {
  const rolloverModule = await import("../../src/server/webb/exam-version-rollover.ts").catch(() => null);
  assert.ok(rolloverModule, "exam-version-rollover planner is not implemented yet");
  assert.equal(typeof rolloverModule.planExamVersionRollover, "function");
  return rolloverModule;
}

async function getPlanner() {
  const rolloverModule = await getRolloverModule();
  return rolloverModule.planExamVersionRollover;
}

const targetVersion = {
  examSetId: "tgat-a",
  id: "version-12",
  revision: 12,
  manifestHash: "new-manifest",
};

function purchase(overrides: Record<string, unknown> = {}) {
  return {
    id: "purchase-1",
    examSetId: "tgat-a",
    examVersionId: "version-10",
    manifestHash: "old-manifest",
    versionBindingStatus: "KNOWN",
    examStatus: "started",
    attemptsUsed: 1,
    orderStatus: "PAID",
    isRevoked: false,
    examVersion: { id: "version-10", examSetId: "tgat-a", revision: 10 },
    attempts: [{
      id: "attempt-1",
      status: "in_progress",
      versionBindingStatus: "KNOWN",
      examVersionId: "version-10",
      manifestHash: "old-manifest",
      examVersion: { id: "version-10", examSetId: "tgat-a", revision: 10 },
    }],
    ...overrides,
  };
}

test("an active attempt is planned for rollover and returns its consumed attempt slot", async () => {
  const planExamVersionRollover = await getPlanner();

  assert.deepEqual(planExamVersionRollover([purchase()], targetVersion), [{
    purchaseId: "purchase-1",
    previousVersionId: "version-10",
    previousManifestHash: "old-manifest",
    attemptIds: ["attempt-1"],
    attemptsUsedAfter: 0,
  }]);
});

test("paid purchase with no attempt moves to the newly applied Version without consuming a slot", async () => {
  const planExamVersionRollover = await getPlanner();
  assert.deepEqual(planExamVersionRollover([purchase({
    examStatus: "available", attemptsUsed: 0, attempts: [],
  })], targetVersion), [{
    purchaseId: "purchase-1",
    previousVersionId: "version-10",
    previousManifestHash: "old-manifest",
    attemptIds: [],
    attemptsUsedAfter: 0,
  }]);
});

test("submitted or expired attempts keep the historical Version", async () => {
  const planExamVersionRollover = await getPlanner();
  const historical = ["submitted", "expired", "interrupted"].map((status) => ({
    id: status, status, versionBindingStatus: "KNOWN", examVersionId: "version-10",
    manifestHash: "old-manifest", examVersion: { id: "version-10", examSetId: "tgat-a", revision: 10 },
  }));
  assert.deepEqual(planExamVersionRollover([
    purchase({ examStatus: "available", attemptsUsed: 1, attempts: [historical[0]] }),
    purchase({ examStatus: "available", attemptsUsed: 1, attempts: [historical[1]] }),
  ], targetVersion), []);
});

test("an available purchase with an interrupted attempt moves to the latest version", async () => {
  const planExamVersionRollover = await getPlanner();
  const row = purchase({ examStatus: "available", attemptsUsed: 0, attempts: [{
    id: "old-interrupted", status: "interrupted", versionBindingStatus: "KNOWN", examVersionId: "version-9",
    manifestHash: "older-manifest", examVersion: { id: "version-9", examSetId: "tgat-a", revision: 9 },
  }] });
  assert.deepEqual(planExamVersionRollover([row], targetVersion), [{ purchaseId: "purchase-1", previousVersionId: "version-10",
    previousManifestHash: "old-manifest", attemptIds: [], attemptsUsedAfter: 0 }]);
});

test("only matching active old-version attempts are returned for one purchase", async () => {
  const planExamVersionRollover = await getPlanner();
  const row = purchase({
    attemptsUsed: 3,
    attempts: [
      {
        id: "attempt-active-a",
        status: "in_progress",
        versionBindingStatus: "KNOWN",
        examVersionId: "version-10",
        manifestHash: "old-manifest",
        examVersion: { id: "version-10", examSetId: "tgat-a", revision: 10 },
      },
      {
        id: "attempt-active-b",
        status: "in_progress",
        versionBindingStatus: "KNOWN",
        examVersionId: "version-10",
        manifestHash: "old-manifest",
        examVersion: { id: "version-10", examSetId: "tgat-a", revision: 10 },
      },
      {
        id: "attempt-submitted",
        status: "submitted",
        versionBindingStatus: "KNOWN",
        examVersionId: "version-10",
        manifestHash: "old-manifest",
        examVersion: { examSetId: "tgat-a", revision: 10 },
      },
    ],
  });

  assert.deepEqual(planExamVersionRollover([row], targetVersion), [{
    purchaseId: "purchase-1",
    previousVersionId: "version-10",
    previousManifestHash: "old-manifest",
    attemptIds: ["attempt-active-a", "attempt-active-b"],
    attemptsUsedAfter: 1,
  }]);
});

test("revoked, unpaid, wrong-set, and non-active purchases are not rolled over", async () => {
  const planExamVersionRollover = await getPlanner();
  const rows = [
    purchase({ id: "cancelled-order", orderStatus: "CANCELLED" }),
    purchase({ id: "revoked-purchase", isRevoked: true }),
    purchase({ id: "other-set", examSetId: "tgat-b", examVersion: { id: "version-10", examSetId: "tgat-b", revision: 10 } }),
    purchase({ id: "no-active-attempt", attempts: [{ id: "submitted", status: "submitted", examVersionId: "version-10", manifestHash: "old-manifest", examVersion: { id: "version-10", examSetId: "tgat-a", revision: 10 } }] }),
    purchase({ id: "unknown-binding", versionBindingStatus: "LEGACY_UNKNOWN" }),
    purchase({ id: "conflicting-active-attempts", attempts: [
      { id: "known-active", status: "in_progress", versionBindingStatus: "KNOWN", examVersionId: "version-10", manifestHash: "old-manifest", examVersion: { id: "version-10", examSetId: "tgat-a", revision: 10 } },
      { id: "unknown-active", status: "in_progress", versionBindingStatus: "LEGACY_UNKNOWN", examVersionId: "version-9", manifestHash: "other-manifest", examVersion: { id: "version-9", examSetId: "tgat-a", revision: 9 } },
    ] }),
  ];

  assert.deepEqual(planExamVersionRollover(rows, targetVersion), []);
});

test("a forced interruption is recognized only when its purchase has a newer published binding", async () => {
  const { isAttemptVersionReplaced } = await getRolloverModule();
  const oldAttempt = {
    status: "interrupted",
    examVersionId: "version-10",
    versionBindingStatus: "KNOWN",
    examVersion: { id: "version-10", examSetId: "tgat-a", revision: 10 },
    purchase: {
      examSetId: "tgat-a",
      examVersionId: "version-12",
      versionBindingStatus: "KNOWN",
      examVersion: { id: "version-12", examSetId: "tgat-a", revision: 12 },
    },
  };
  assert.equal(isAttemptVersionReplaced(oldAttempt), true);
  assert.equal(isAttemptVersionReplaced({ ...oldAttempt, status: "submitted" }), false);
  assert.equal(isAttemptVersionReplaced({ ...oldAttempt, purchase: { ...oldAttempt.purchase, examVersionId: "version-10", examVersion: oldAttempt.examVersion } }), false);
  assert.equal(isAttemptVersionReplaced({ ...oldAttempt, purchase: { ...oldAttempt.purchase, versionBindingStatus: "LEGACY_UNKNOWN" } }), false);
});

test("transaction operation interrupts old attempts and rebinds their purchase without rewriting answers", async () => {
  const { rolloverActiveExamAttempts } = await getRolloverModule();
  const attemptWrite: unknown[] = [];
  const purchaseWrite: unknown[] = [];
  const purchaseQuery: unknown[] = [];
  const eligiblePurchase = purchase();
  const fakeTx = {
    webbPurchase: {
      findMany: async (input: unknown) => {
        purchaseQuery.push(input);
        return [{
        ...eligiblePurchase,
        requiredPartIds: [],
        offerId: "offer-tgat-full",
        order: { status: eligiblePurchase.orderStatus },
        revocation: eligiblePurchase.isRevoked ? { id: "revoked" } : null,
        }];
      },
      updateMany: async (input: unknown) => { purchaseWrite.push(input); return { count: 1 }; },
    },
    webbAttempt: {
      updateMany: async (input: unknown) => { attemptWrite.push(input); return { count: 1 }; },
    },
    webbAuditLog: { create: async () => ({}) },
  };

  const result = await rolloverActiveExamAttempts(fakeTx as never, targetVersion, new Date("2026-11-11T00:00:00.000Z"), "admin-1", ["offer-tgat-full"]);
  assert.deepEqual(result, { purchasesRolledOver: 1, attemptsRolledOver: 1 });
  assert.deepEqual((purchaseQuery[0] as { where: { offerId: unknown } }).where.offerId, { in: ["offer-tgat-full"] });
  assert.deepEqual((purchaseQuery[0] as { where: { OR: unknown[] } }).where.OR[1],
    { examStatus: "available", attempts: { none: { status: { not: "interrupted" } } } });
  assert.deepEqual((purchaseWrite[0] as { where: { offerId: unknown } }).where.offerId, { in: ["offer-tgat-full"] });
  assert.deepEqual((attemptWrite[0] as { where: unknown; data: unknown }).data, { status: "interrupted" });
  assert.deepEqual((purchaseWrite[0] as { data: unknown }).data, {
    examVersionId: "version-12",
    manifestHash: "new-manifest",
    versionBindingStatus: "KNOWN",
    examStatus: "available",
    attemptsUsed: 0,
  });
});

test("transaction rebinds a paid not-started purchase without writing an attempt", async () => {
  const { rolloverActiveExamAttempts } = await getRolloverModule();
  const writes: Array<{ where: unknown; data: unknown }> = [];
  let attemptWrites = 0;
  const row = purchase({ examStatus: "available", attemptsUsed: 0, attempts: [] });
  const fakeTx = {
    webbPurchase: {
      findMany: async () => [{ ...row, requiredPartIds: [], offerId: "offer-tgat-full", order: { status: "PAID" }, revocation: null }],
      updateMany: async (input: { where: unknown; data: unknown }) => { writes.push(input); return { count: 1 }; },
    },
    webbAttempt: { updateMany: async () => { attemptWrites += 1; return { count: 0 }; } },
    webbAuditLog: { create: async () => ({}) },
  };
  assert.deepEqual(await rolloverActiveExamAttempts(fakeTx as never, targetVersion, new Date(), "admin-1", ["offer-tgat-full"]),
    { purchasesRolledOver: 1, attemptsRolledOver: 0 });
  assert.equal(attemptWrites, 0);
  assert.deepEqual(writes[0].data, {
    examVersionId: "version-12", manifestHash: "new-manifest", versionBindingStatus: "KNOWN",
    examStatus: "available", attemptsUsed: 0,
  });
});

test("transaction operation leaves an ineligible purchase untouched", async () => {
  const { rolloverActiveExamAttempts } = await getRolloverModule();
  let writes = 0;
  const fakeTx = {
    webbPurchase: {
      findMany: async () => [],
      updateMany: async () => { writes += 1; return { count: 1 }; },
    },
    webbAttempt: { updateMany: async () => { writes += 1; return { count: 1 }; } },
    webbAuditLog: { create: async () => { writes += 1; return {}; } },
  };
  assert.deepEqual(
    await rolloverActiveExamAttempts(fakeTx as never, targetVersion, new Date(), "admin-1", []),
    { purchasesRolledOver: 0, attemptsRolledOver: 0 },
  );
  assert.equal(writes, 0);
});

test("transaction operation aborts before rebinding if the attempt changed concurrently", async () => {
  const { rolloverActiveExamAttempts } = await getRolloverModule();
  let purchaseUpdates = 0;
  const eligiblePurchase = purchase();
  const fakeTx = {
    webbPurchase: {
      findMany: async () => [{ ...eligiblePurchase, requiredPartIds: [], offerId: "offer-tgat-full", order: { status: "PAID" }, revocation: null }],
      updateMany: async () => { purchaseUpdates += 1; return { count: 1 }; },
    },
    webbAttempt: { updateMany: async () => ({ count: 0 }) },
    webbAuditLog: { create: async () => ({}) },
  };
  await assert.rejects(
    rolloverActiveExamAttempts(fakeTx as never, targetVersion, new Date(), "admin-1", ["offer-tgat-full"]),
    /Active Exam Attempts changed during publication/,
  );
  assert.equal(purchaseUpdates, 0);
});

test("student API client preserves the rollover error code for navigation", async () => {
  const api = createLiveExamApi(async () => ({
    ok: false,
    status: 409,
    json: async () => ({ ok: false, code: "ATTEMPT_VERSION_REPLACED", error: "new version" }),
  }));
  await assert.rejects(api.load("attempt-old"), (error: unknown) => {
    assert.ok(error instanceof LiveExamApiError);
    assert.equal(error.status, 409);
    assert.equal(error.code, "ATTEMPT_VERSION_REPLACED");
    return true;
  });
});

test("publication preserves the purchased Version if its replacement omits a paid Part", async () => {
  const { rolloverActiveExamAttempts } = await getRolloverModule();
  const fakeTx = {
    webbPurchase: {
      findMany: async () => [{ ...purchase(), requiredPartIds: ["paid-part"] }],
      updateMany: async () => assert.fail("the purchase must stay on its current version"),
    },
    webbExamVersionPart: { findMany: async () => [{ partId: "other-part" }] },
  };
  assert.deepEqual(await rolloverActiveExamAttempts(fakeTx as never, targetVersion, new Date(), "admin-1", ["offer-tgat-full"]),
    { purchasesRolledOver: 0, attemptsRolledOver: 0 });
});
