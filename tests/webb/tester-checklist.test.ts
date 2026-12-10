import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { relative } from "node:path";
import test from "node:test";
import { testerSections } from "../../src/app/tester/checklist";

test("each current App Router page and explicit HTTP handler maps to a tester case", () => {
  const app = "src/app";
  const cases = testerSections.flatMap((section) => section.cases);
  const ids = cases.map((entry) => entry.id);
  assert.equal(new Set(ids).size, ids.length);
  assert.equal(new Set(testerSections.map((section) => section.id)).size, testerSections.length);
  assert.ok(cases.every(({ steps, expected }) => steps.length > 0 && expected.length > 0));

  const pages = new Set(cases.flatMap((entry) => entry.pages ?? []));
  const apiEntries = cases.flatMap((entry) => entry.api ?? []);
  const api = new Set(apiEntries);
  assert.equal(api.size, apiEntries.length, "Assign each method and path to one primary case");
  const handlers = "GET|HEAD|POST|PUT|PATCH|DELETE|OPTIONS";
  const declaration = new RegExp(`^export (?:async )?(?:function|const) (${handlers})\\b`, "gm");
  const alias = new RegExp(`\\bas (${handlers})\\b`, "g");
  const missing: string[] = [];
  for (const file of readdirSync(app, { recursive: true, encoding: "utf8" })) {
    if (/(^|\/)page\.tsx?$/.test(file)) {
      const route = `/${file.replace(/\/?page\.tsx?$/, "")}`;
      if (!pages.has(route)) missing.push(route);
    }
    if (!/(^|\/)route\.tsx?$/.test(file)) continue;
    const path = `${app}/${file}`;
    const route = `/${relative(app, path).replace(/\/route\.tsx?$/, "")}`;
    const source = readFileSync(path, "utf8");
    const exports = [...source.matchAll(declaration)];
    for (const block of source.matchAll(/^export\s*\{([^}]+)\}/gm)) {
      exports.push(...block[1].matchAll(alias));
    }
    assert.ok(exports.length, `HTTP handler exports missing from inventory scan: ${route}`);
    for (const match of exports) {
      const key = `${match[1]} ${route}`;
      if (!api.delete(key)) missing.push(key);
    }
  }
  assert.deepEqual({ missing: missing.sort(), staleApi: Array.from(api).sort() }, { missing: [], staleApi: [] });
});
