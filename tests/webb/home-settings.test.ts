import test from "node:test";
import assert from "node:assert/strict";
import { parseWebBSocialSettings, emptyWebBSocialSettings, getWebBSupportChannels, webbSocialSettingsSchema } from "@/components/webb/webb-social-settings-contract";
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
  assert.deepEqual(parseWebBSocialSettings(httpsPayload), {
    ...httpsPayload,
    facebookName: "",
    shopeeUrl: "",
  });

  const contactSettings = {
    ...httpsPayload,
    facebookName: "StudyUni",
    shopeeUrl: "https://shopee.co.th/studyunith",
  };
  assert.deepEqual(parseWebBSocialSettings(contactSettings), contactSettings);
  for (const shopeeUrl of ["http://shopee.co.th/studyunith", "https://example.com/studyunith"]) {
    assert.equal(webbSocialSettingsSchema.safeParse({ ...contactSettings, shopeeUrl }).success, false);
  }

  // Invalid email rejected
  const badEmail = { ...httpsPayload, supportEmail: "not-an-email" };
  assert.equal(webbSocialSettingsSchema.safeParse(badEmail).success, false);

  // Empty values fallback
  assert.equal(parseWebBSocialSettings(null), null);
  assert.deepEqual(emptyWebBSocialSettings, {
    lineId: "",
    lineUrl: "",
    facebookUrl: "",
    facebookName: "",
    instagramUrl: "",
    tiktokUrl: "",
    youtubeUrl: "",
    shopeeUrl: "",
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
test("support channels only expose configured LINE, Facebook, and email", () => {
  const channels = getWebBSupportChannels({
    lineId: "@webb", lineUrl: "", facebookUrl: "https://facebook.com/webb",
    facebookName: "StudyUni", instagramUrl: "https://instagram.com/webb",
    tiktokUrl: "https://www.tiktok.com/@webb", youtubeUrl: "https://www.youtube.com/@webb", shopeeUrl: "https://shopee.co.th/webb",
    supportEmail: "help@example.com",
  });
  assert.deepEqual(channels.map(({ id, label, href, handle }) => [id, label, href, handle]), [
    ["line", "LINE", "https://line.me/R/ti/p/%40webb", "@webb"],
    ["facebook", "Facebook", "https://facebook.com/webb", "StudyUni"],
    ["email", "อีเมลช่วยเหลือ", "mailto:help@example.com", "help@example.com"],
  ]);
});
