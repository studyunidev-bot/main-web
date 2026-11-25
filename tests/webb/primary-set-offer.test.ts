import assert from "node:assert/strict";
import test from "node:test";
import { resolveSetOfferPayPrice, selectContentSaveBindings, selectPrimarySetOffer } from "@/server/webb/primary-set-offer";

const parts = [{ id: "english-part", code: "ENG" }, { id: "writing-part", code: "WRITING" }];
const offer = (offerId: string, requiredParts: string[], options = {}) =>
  ({ offerId, setCount: 1, status: "ACTIVE", requiredParts, boundToVersion: false, ...options });

test("central settings prefer the only complete offer over legacy component offers", () => {
  assert.deepEqual(selectPrimarySetOffer([
    offer("component", ["english-part"]),
    offer("combined", ["ENG", "WRITING"]),
  ], parts), { state: "selected", offerId: "combined" });
});

test("an existing bound offer remains primary while a new part has no version", () => {
  assert.deepEqual(selectPrimarySetOffer([
    offer("component", ["english-part", "writing-part"]),
    offer("combined", ["english-part"], { boundToVersion: true }),
  ], parts), { state: "selected", offerId: "combined" });
});

test("configured payable amount wins while legacy null uses the existing calculation", () => {
  assert.equal(resolveSetOfferPayPrice(179, 200), 200);
  assert.equal(resolveSetOfferPayPrice(179, 0), 0);
  assert.equal(resolveSetOfferPayPrice(179, null), 197);
});

test("ambiguous offers require mapping, and multi-set offers are protected", () => {
  assert.deepEqual(selectPrimarySetOffer([
    offer("one", ["english-part", "writing-part"]),
    offer("two", ["english-part", "writing-part"]),
  ], parts), { state: "ambiguous" });
  assert.deepEqual(selectPrimarySetOffer([
    offer("bundle", ["english-part", "writing-part"], { setCount: 2 }),
  ], parts), { state: "ambiguous" });
  assert.deepEqual(selectPrimarySetOffer([], parts), { state: "missing" });
});

test("paid authoring uses only the canonical active Offer, including a new empty package", () => {
  const binding = (offerId: string, examVersionId: string | null, requiredParts: string[], status = "ACTIVE") => ({
    offerId,
    examVersionId,
    versionBindingStatus: examVersionId ? "KNOWN" : "LEGACY_UNKNOWN",
    offer: { status, requiredParts, _count: { examSets: 1 }, product: { isTrial: false } },
  });
  const primary = binding("combined", "current", ["english-part"]);
  const superseded = binding("legacy", null, ["english-part", "writing-part"]);
  assert.deepEqual(selectContentSaveBindings([primary, superseded], parts).bindings, [primary]);
  assert.deepEqual(selectContentSaveBindings([binding("combined", "current", ["english-part"], "INACTIVE"), superseded], parts).bindings, []);
  const newPrimary = binding("new-combined", null, []);
  assert.deepEqual(selectContentSaveBindings([newPrimary], parts).bindings, [newPrimary]);
});
