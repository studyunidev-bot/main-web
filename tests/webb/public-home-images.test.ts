import assert from "node:assert/strict";
import test from "node:test";
import { parsePublicWebBHomeSettings, parseWebBHomeSettings } from "@/components/webb/webb-home-settings-contract";

test("versioned read URLs are accepted by the public homepage contract only", () => {
  const src = `/api/webb/public-images/home/confidenceCover/${"a".repeat(64)}`;
  const settings = {
    studentCover: "/images/webb/cover.webp", confidenceCover: src,
    freeTrialCover: "/images/webb/cover.webp", tcasMockCover: "/images/webb/cover.webp", benefits: [],
  };
  assert.equal(parsePublicWebBHomeSettings(settings)?.confidenceCover, src);
  assert.equal(parseWebBHomeSettings(settings), null);
  assert.equal(parsePublicWebBHomeSettings({ ...settings, confidenceCover: "/api/webb/auth/student/session" }), null);
});
