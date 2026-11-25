import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

test("publishing a new exam version does not rebind existing purchases or interrupt attempts", async () => {
  for (const path of ["src/server/webb/exam-save-and-activate.ts", "src/app/api/webb/admin/exam-versions/[id]/publish/route.ts"]) {
    const source = await readFile(path, "utf8");
    assert.doesNotMatch(source, /rolloverActiveExamAttempts\s*\(/, path);
  }
});
