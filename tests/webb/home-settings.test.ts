import test from "node:test";
import assert from "node:assert/strict";
import { parseWebBSocialSettings, emptyWebBSocialSettings, webbSocialSettingsSchema } from "@/components/webb/webb-social-settings-contract";
import { parseWebBHomeSettings, emptyWebBHomeSettings, webbHomeSettingsSchema } from "@/components/webb/webb-home-settings-contract";

test("Task 11: social settings HTTPS validation", () => {
  // Reject http://
  const httpPayload = {
    lineId: "@studyunith",
    lineUrl: "http://line.me/ti/p/@studyunith",
    facebookUrl: "",
    instagramUrl: "",
    tiktokUrl: "",
    youtubeUrl: "",
    supportEmail: "support@example.com",
  };
  const parsedHttp = webbSocialSettingsSchema.safeParse(httpPayload);
  assert.equal(parsedHttp.success, false);

  // Accept https://
  const httpsPayload = {
    ...httpPayload,
    lineUrl: "https://line.me/ti/p/@studyunith",
    facebookUrl: "https://facebook.com/studyunith",
  };
  const parsedHttps = webbSocialSettingsSchema.safeParse(httpsPayload);
  assert.equal(parsedHttps.success, true);

  // Invalid email rejected
  const badEmail = { ...httpsPayload, supportEmail: "not-an-email" };
  assert.equal(webbSocialSettingsSchema.safeParse(badEmail).success, false);

  // Empty values fallback
  assert.equal(parseWebBSocialSettings(null), null);
  assert.deepEqual(emptyWebBSocialSettings, {
    lineId: "",
    lineUrl: "",
    facebookUrl: "",
    instagramUrl: "",
    tiktokUrl: "",
    youtubeUrl: "",
    supportEmail: "",
  });
});

test("Task 11: home settings image source validation", () => {
  // Valid /images/webb/ paths
  const validHome = {
    studentCover: "/images/webb/student-cover.webp",
    confidenceCover: "/images/webb/confidence-cover.webp",
    freeTrialCover: "/images/webb/trial-cover.webp",
    tcasMockCover: "/images/webb/tcas-cover.webp",
    benefits: [
      {
        id: "b-1",
        title: "ระบบจำลองสอบเสมือนจริง",
        detail: "จับเวลาและตรวจคะแนนทันที",
        image: "/images/webb/benefit-1.webp",
      },
    ],
  };
  assert.equal(webbHomeSettingsSchema.safeParse(validHome).success, true);

  // Reject untrusted domain URL
  const invalidCover = {
    ...validHome,
    studentCover: "https://malicious-site.com/evil.jpg",
  };
  assert.equal(webbHomeSettingsSchema.safeParse(invalidCover).success, false);

  // Reject more than 12 benefits
  const excessBenefits = {
    ...validHome,
    benefits: Array.from({ length: 13 }, (_, i) => ({
      id: `b-${i}`,
      title: `Benefit ${i}`,
      detail: `Detail ${i}`,
      image: "/images/webb/benefit.webp",
    })),
  };
  assert.equal(webbHomeSettingsSchema.safeParse(excessBenefits).success, false);

  // Fallbacks
  assert.equal(parseWebBHomeSettings(null), null);
  assert.deepEqual(emptyWebBHomeSettings, {
    studentCover: "",
    confidenceCover: "",
    freeTrialCover: "",
    tcasMockCover: "",
    benefits: [],
  });
});
