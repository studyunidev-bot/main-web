import assert from "node:assert/strict";
import test from "node:test";
import { getAnswerProgress } from "../../src/components/webb/student/answer-progress";

test("counts answered questions across all sections and ignores empty answers", () => {
  assert.deepEqual(
    getAnswerProgress({ 0: "1", 2: ["0", "2"], 3: "", 4: [] }, 200),
    { answered: 2, total: 200 },
  );
});
