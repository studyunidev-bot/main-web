import assert from "node:assert/strict";
import { AsyncLocalStorage } from "node:async_hooks";
import test from "node:test";
import nextConfig from "../../next.config.mjs";

globalThis.AsyncLocalStorage ??= AsyncLocalStorage;
const { unstable_getResponseFromNextConfig, getRedirectUrl, getRewrittenUrl } = await import("next/experimental/testing/server.js");

function request(host, path) {
  return unstable_getResponseFromNextConfig({ url: `https://${host}${path}`, headers: { host }, nextConfig });
}

test("WebA legacy hosts retain their admin and application detail bookmarks", async () => {
  const scenarios = [
    ["/admin", "/gatpat/admin/dashboard"],
    ["/admin/checkin?station=2", "/gatpat/admin/checkin?station=2"],
    ["/admin/students", "/gatpat/admin/students"],
    ["/admin/settings", "/gatpat/admin/settings"],
    ["/admin/manage-students?q=123", "/gatpat/admin/students?q=123"],
    ["/admin/upload-students", "/gatpat/admin/imports"],
    ["/admin/rights-management", "/gatpat/admin/forfeit-requests"],
    ["/admin/schedule-settings", "/gatpat/admin/settings"],
    ["/student/exam/existing-enrollment", "/gatpat/student/applications/existing-enrollment"],
  ];
  for (const host of ["studyunith.com", "www.studyunith.com"]) {
    for (const [path, expected] of scenarios) {
      const response = await request(host, path);
      assert.equal(response.status, 307, path);
      assert.equal(getRedirectUrl(response), `https://${host}${expected}`);
    }
  }
});

test("the combined homepage is available on both public hosts", async () => {
  for (const host of ["studyunith.com", "www.studyunith.com"]) {
    const response = await request(host, "/");
    assert.equal(response.status, 200);
    assert.equal(getRedirectUrl(response), null);
    assert.equal(getRewrittenUrl(await request(host, "/student/search")), null);
    const detail = await request(host, "/student/search/existing-identifier");
    assert.equal(getRewrittenUrl(detail), `https://${host}/gatpat/student/search/existing-identifier`);
  }
});

test("legacy sign-in restores a known WebA callback and defaults to the dashboard", async () => {
  for (const [query, expected] of [
    ["?from=%2Fadmin%2Fcheckin", "/gatpat/admin/checkin"],
    ["?from=%2Fadmin%2Fstudents&callbackUrl=%2Fwebb%2Fadmin", "/gatpat/admin/students"],
    ["?from=%2Fadmin%2Fmanage-students", "/gatpat/admin/students"],
    ["?from=%2Fadmin%2Fupload-students", "/gatpat/admin/imports"],
    ["?from=%2Fadmin%2Frights-management", "/gatpat/admin/forfeit-requests"],
    ["?from=%2Fadmin%2Fschedule-settings", "/gatpat/admin/settings"],
    ["?from=https%3A%2F%2Fexample.invalid", "/gatpat/admin/dashboard"],
    ["", "/gatpat/admin/dashboard"],
  ]) {
    const response = await request("www.studyunith.com", `/login${query}`);
    assert.equal(response.status, 307);
    const destination = new URL(getRedirectUrl(response));
    assert.equal(destination.pathname, "/auth/sign-in");
    assert.equal(destination.searchParams.get("callbackUrl"), expected);
  }
});

test("the aliases are scoped to legacy hosts and leave other app routes alone", async () => {
  for (const [host, paths] of [
    ["www.studyunith.com", ["/webb", "/webb/login", "/webb/admin", "/admins", "/admin/unknown"]],
    ["other.example", ["/", "/login", "/admin", "/admin/checkin", "/admin/manage-students", "/student/exam/existing-enrollment"]],
    ["www.studyunith.com.example", ["/admin/checkin"]],
  ]) {
    for (const path of paths) assert.equal(getRedirectUrl(await request(host, path)), null);
  }
});
