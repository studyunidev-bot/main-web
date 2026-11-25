import test from "node:test";
import assert from "node:assert/strict";
import { getAdminLiveListStatus } from "@/components/webb/admin/admin-live-list-state";
import { resolveBoundExamSetId } from "@/components/webb/admin/admin-catalog-selection";
import { projectPersistedCatalogAnswers } from "@/server/webb/admin-catalog-answer-projection";
import { examPartSettingsDraftScope } from "@/server/webb/version-part-settings";

test("live list reports API failure separately from a valid empty result", () => {
  assert.equal(getAdminLiveListStatus({ rows: [], loading: true, error: "" }), "loading");
  assert.equal(getAdminLiveListStatus({ rows: [], loading: false, error: "API unavailable" }), "error");
  assert.equal(getAdminLiveListStatus({ rows: [], loading: false, error: "" }), "empty");
  assert.equal(getAdminLiveListStatus({ rows: [{ id: "saved" }], loading: false, error: "" }), "ready");
});

test("requested Exam Set is accepted only when bound to the selected persisted Product", () => {
  const sets = [
    { id: "set-a", productId: "product-a", name: "A" },
    { id: "set-b", productId: "product-b", name: "A" },
  ];
  assert.equal(resolveBoundExamSetId(sets, "product-b", "set-a"), "set-b");
  assert.equal(resolveBoundExamSetId(sets, "product-a", "set-a"), "set-a");
  assert.equal(resolveBoundExamSetId([], "product-a", "legacy:set-a"), "");
});

test("Admin Catalog exposes only persisted answer rows and never invents answer 1", () => {
  assert.deepEqual(projectPersistedCatalogAnswers(undefined, 2), []);
  assert.deepEqual(projectPersistedCatalogAnswers([], 2), []);
  assert.deepEqual(projectPersistedCatalogAnswers([{ value: "4" }, { value: "2" }], 1), [{ value: "4" }]);
});

test("Exam Part Settings write scope is limited to Draft versions in the requested set", () => {
  assert.deepEqual(examPartSettingsDraftScope("set-1"), { examSetId: "set-1", status: "DRAFT" });
});
