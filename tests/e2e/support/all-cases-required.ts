import type { FullConfig, FullResult, Reporter, Suite } from "@playwright/test/reporter";

// Opt in for release acceptance. Routine development runs can still skip optional fixtures.
export default class AllCasesRequired implements Reporter {
  private suite?: Suite;

  onBegin(_config: FullConfig, suite: Suite) {
    this.suite = suite;
  }

  async onEnd(result: FullResult) {
    const cases = this.suite?.allTests() ?? [];
    const incomplete = cases.filter((entry) =>
      entry.expectedStatus !== "passed" || entry.outcome() !== "expected" ||
      entry.results.length !== 1 || entry.results[0].status !== "passed",
    );
    for (const entry of incomplete) {
      console.log(`[UAT] ${entry.titlePath().filter(Boolean).join(" › ")} (${entry.outcome()})`);
    }
    console.log(`[UAT] ${cases.length - incomplete.length}/${cases.length} cases passed on the first run`);
    if (result.status === "passed" && (!cases.length || incomplete.length > 0)) {
      return { status: "failed" as const };
    }
  }
}
