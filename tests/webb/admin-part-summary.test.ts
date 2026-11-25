import test from "node:test";
import assert from "node:assert/strict";
import { projectAdminPartSummary } from "@/server/webb/admin-part-summary";

test("part summary uses the latest version for that part without borrowing older PDFs", () => {
  const versions = [
    { status: "DRAFT", parts: [{ id: "new", partId: "a", partCodeSnapshot: "A", metadataSnapshot: { questionCount: 5 } }], artifacts: [] },
    { status: "PUBLISHED", parts: [{ id: "old", partId: "a", partCodeSnapshot: "A", metadataSnapshot: { questionCount: 9 } }], artifacts: [{ partId: "a", versionPartId: "old" }] },
  ];
  assert.deepEqual(projectAdminPartSummary(versions, { id: "a", code: "A" }), { status: "Draft", questionCount: 5, pdf: "ยังไม่มี PDF" });
  assert.deepEqual(projectAdminPartSummary(versions, { id: "missing", code: "M" }), { status: "ยังไม่มี Version", questionCount: null, pdf: "ยังไม่มี PDF" });
  assert.deepEqual(projectAdminPartSummary(versions.slice(1), { id: "a", code: "A" }), { status: "เผยแพร่", questionCount: 9, pdf: "มี PDF" });
});
