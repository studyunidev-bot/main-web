import assert from "node:assert/strict";
import test from "node:test";
import { readOfferPartScope, isOrderPartScopeCurrent, requirePurchasedPartIds } from "../../src/server/webb/exam-part-availability";

const parts = [{ id: "english", code: "TGAT1" }, { id: "test", code: "TEST02" }];

test("a package keeps selling its enabled parts and stops when all configured parts are off", () => {
  assert.deepEqual(readOfferPartScope(["TGAT1", "test"], parts, new Set(["test"])), {
    configured: ["english", "test"], available: ["english"], allDisabled: false,
  });
  assert.equal(readOfferPartScope(["TGAT1", "test"], parts, new Set(["english", "test"])).allDisabled, true);
  assert.equal(readOfferPartScope([], parts, new Set(["english", "test"])).allDisabled, false);
});

test("pending orders need reconfirmation when parts are disabled or reopened", () => {
  const configured = ["english", "test"];
  assert.equal(isOrderPartScopeCurrent([], configured, ["english"]), false);
  assert.equal(isOrderPartScopeCurrent(configured, configured, ["english"]), false);
  assert.equal(isOrderPartScopeCurrent(["english"], configured, ["english"]), true);
  assert.equal(isOrderPartScopeCurrent(["english"], configured, configured), false);
  assert.equal(isOrderPartScopeCurrent([], configured, ["test", "english"]), true);
});

test("paid scopes retain their pinned parts and fail closed on a mismatched version", () => {
  const pinned = [{ partId: "english" }, { partId: "test" }];
  assert.deepEqual([...requirePurchasedPartIds(["english"], pinned)!], ["english"]);
  assert.equal(requirePurchasedPartIds([], pinned), null);
  assert.throws(() => requirePurchasedPartIds(["unrelated"], pinned), /STUDENT_VERSION_BINDING_INVALID/);
});

test("a quote changes when a Part is removed or the price changes", async () => {
  const { offerPartQuote } = await import("../../src/server/webb/exam-part-availability");
  const quote = offerPartQuote("published", ["english", "test"], 100, 110);
  assert.equal(quote, offerPartQuote("published", ["test", "english"], 100, 110));
  assert.notEqual(quote, offerPartQuote("published", ["english"], 100, 110));
  assert.notEqual(quote, offerPartQuote("published", ["english", "test"], 100, 120));
});

test("a Bundle snapshot records each purchased Part and protects the scope from modification", async () => {
  const { buildWebbBundleSnapshot, verifyWebbBundleSnapshot } = await import("../../src/server/webb/bundle-checkout-contract");
  const offer = { id: "offer", code: "bundle", name: "Bundle", price: 100, payPrice: 110, currencyCode: "THB", taxTreatment: "INCLUDED" };
  const members = ["A", "B"].map((set, position) => ({
    examSetId: set, examSetName: set, position, productId: "product", examVersionId: `version-${set}`,
    manifestHash: `hash-${set}`, versionBindingStatus: "KNOWN", requiredPartIds: [`english-${set}`],
  }));
  const snapshot = buildWebbBundleSnapshot({ offer, members });
  assert.equal(verifyWebbBundleSnapshot(snapshot), true);
  const legacy = buildWebbBundleSnapshot({ offer, members: members.map(({ requiredPartIds, ...member }) => member) });
  assert.equal(verifyWebbBundleSnapshot(legacy), true);
  snapshot.members[1].requiredPartIds = ["test-B"];
  assert.equal(verifyWebbBundleSnapshot(snapshot), false);
});

test("structured scoring excludes Parts outside the purchased scope", async () => {
  const { scoreWebbVersionedAnswers } = await import("../../src/server/webb/versioned-scoring");
  const questions = [
    { questionId: "english-1", partId: "english", ordinal: 1 },
    { questionId: "test-1", partId: "test", ordinal: 1 },
  ];
  const score = scoreWebbVersionedAnswers({
    questions,
    partIds: new Set(["english"]),
    answers: { "english-1": "0" },
    partMaximums: { english: 100, test: 100 },
    answerKey: { entries: questions.map(({ questionId }) => ({ questionId, value: "1" })) },
    scoringRules: { entries: questions.map(({ questionId }) => ({ questionId, maxScore: 1 })) },
  });
  assert.deepEqual(score.parts.map(({ partId }) => partId), ["english"]);
  assert.equal(score.totalScore, 100);
  assert.equal(score.maxScore, 100);
});

test("a single-Part purchase cannot read another Part's solution or a whole-set solution", async () => {
  const { canReadWebbSolution, hashWebbSolutionContent } = await import("../../src/server/webb/solutions-contract");
  const content = { kind: "PDF", title: "Solution" };
  const version = { id: "v1", status: "PUBLISHED", publishedAt: new Date(), manifestHash: "manifest" };
  const solution = {
    id: "solution", status: "RELEASED", examVersionId: version.id, manifestHash: version.manifestHash,
    content, contentHash: hashWebbSolutionContent(content), partId: "english",
  };
  const purchase = {
    studentId: "student", examVersionId: version.id, manifestHash: version.manifestHash,
    versionBindingStatus: "KNOWN", order: { status: "PAID" }, requiredPartIds: ["english"],
    examStatus: "submitted",
    attempts: [{ status: "submitted", examVersionId: version.id, manifestHash: version.manifestHash, versionBindingStatus: "KNOWN" }],
  };
  const input = { studentId: "student", version, purchase, solution };
  assert.equal(canReadWebbSolution(input), true);
  assert.equal(canReadWebbSolution({ ...input, solution: { ...solution, partId: "test" } }), false);
  assert.equal(canReadWebbSolution({ ...input, solution: { ...solution, partId: null } }), false);
  assert.equal(canReadWebbSolution({ ...input, purchase: { ...purchase, requiredPartIds: [] }, solution: { ...solution, partId: "test" } }), true);
});

test("the current solution uses the submitted purchase's exam set and part scope", async () => {
  const { canReadWebbSolution, hashWebbSolutionContent } = await import("../../src/server/webb/solutions-contract");
  const publishedAt = new Date();
  const version = { id: "old", examSetId: "set-a", status: "PUBLISHED", publishedAt, manifestHash: "old-hash", parts: [{ partId: "english" }] };
  const sourceVersion = { ...version, id: "current", manifestHash: "current-hash", parts: [{ partId: "english" }, { partId: "later-part" }] };
  const content = { kind: "Video", name: "Updated solution" };
  const solution = {
    id: "current-solution", status: "RELEASED", examVersionId: sourceVersion.id, manifestHash: sourceVersion.manifestHash,
    content, contentHash: hashWebbSolutionContent(content), partId: "english",
  };
  const purchase = {
    studentId: "student", examSetId: version.examSetId, examVersionId: version.id, manifestHash: version.manifestHash,
    versionBindingStatus: "KNOWN", order: { status: "PAID" }, examStatus: "submitted", requiredPartIds: ["english"],
    attempts: [{ status: "submitted", examVersionId: version.id, manifestHash: version.manifestHash, versionBindingStatus: "KNOWN" }],
  };
  const input = { studentId: "student", version, purchase, sourceVersion, solution };
  assert.equal(canReadWebbSolution(input), true);
  assert.equal(canReadWebbSolution({ ...input, sourceVersion: { ...sourceVersion, examSetId: "set-b" } }), false);
  assert.equal(canReadWebbSolution({ ...input, solution: { ...solution, status: "DRAFT" } }), false);
  assert.equal(canReadWebbSolution({ ...input, solution: { ...solution, partId: "later-part" } }), false);
  assert.equal(canReadWebbSolution({ ...input, solution: { ...solution, partId: null } }), false);
  assert.equal(canReadWebbSolution({ ...input, purchase: { ...purchase, revocation: { id: "revoked" } } }), false);
  assert.equal(canReadWebbSolution({ ...input, purchase: { ...purchase, examStatus: "started" } }), false);
  assert.equal(canReadWebbSolution({ ...input, studentId: "unrelated" }), false);

  const legacy = { ...input, purchase: { ...purchase, requiredPartIds: [] } };
  assert.equal(canReadWebbSolution(legacy), true);
  assert.equal(canReadWebbSolution({ ...legacy, solution: { ...solution, partId: "later-part" } }), false);
});
