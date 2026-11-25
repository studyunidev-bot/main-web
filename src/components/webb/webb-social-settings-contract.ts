import { z } from "zod";

const optionalHttpsUrl = z.string().trim().max(500).refine((value) => {
  if (!value) return true;
  try {
    const url = new URL(value);
    return url.protocol === "https:" && Boolean(url.hostname) && !url.username && !url.password;
  } catch { return false; }
}, "Enter an HTTPS URL or leave this field empty");

const optionalShopeeUrl = z.string().trim().max(500).refine((value) => {
  if (!value) return true;
  try {
    const url = new URL(value);
    const hostname = url.hostname.toLowerCase();
    const isShopeeHost = hostname === "shopee.co.th" || hostname.endsWith(".shopee.co.th") || hostname === "shope.ee";
    return url.protocol === "https:" && isShopeeHost && !url.username && !url.password;
  } catch { return false; }
}, "กรุณาใส่ลิงก์ Shopee ที่ขึ้นต้นด้วย HTTPS");

export const webbSocialSettingsSchema = z.object({
  lineId: z.string().trim().max(120),
  lineUrl: optionalHttpsUrl,
  facebookUrl: optionalHttpsUrl,
  facebookName: z.string().trim().max(120).default(""),
  instagramUrl: optionalHttpsUrl,
  tiktokUrl: optionalHttpsUrl,
  youtubeUrl: optionalHttpsUrl,
  shopeeUrl: optionalShopeeUrl.default(""),
  supportEmail: z.string().trim().email().max(254).or(z.literal("")),
}).strict();

export type WebBSocialSettings = z.infer<typeof webbSocialSettingsSchema>;

export function getWebBSupportChannels(social: Omit<WebBSocialSettings, "facebookName"> & { facebookName?: string }) {
  const lineHref = social.lineUrl || (social.lineId ? `https://line.me/R/ti/p/${encodeURIComponent(social.lineId)}` : "");
  return ([
    { id: "line", label: "LINE", href: lineHref, handle: social.lineId },
    { id: "facebook", label: "Facebook", href: social.facebookUrl, handle: social.facebookName ?? "" },
    { id: "email", label: "อีเมลช่วยเหลือ", href: social.supportEmail ? `mailto:${social.supportEmail}` : "", handle: social.supportEmail },
  ] as const).filter(({ href }) => href);
}

export const webbBrandingSettingsSchema = z.object({
  companyName: z.string().trim().max(160),
  companyDescription: z.string().trim().max(1000),
  logo: z.string().max(160_000).regex(/^data:image\/webp;base64,[A-Za-z0-9+/]+={0,2}$/).or(z.literal("")),
}).strict();

export type WebBBrandingSettings = z.infer<typeof webbBrandingSettingsSchema>;
export const emptyWebBBrandingSettings: WebBBrandingSettings = {
  companyName: "", companyDescription: "", logo: "",
};

export const emptyWebBSocialSettings: WebBSocialSettings = {
  lineId: "", lineUrl: "", facebookUrl: "", facebookName: "", instagramUrl: "",
  tiktokUrl: "", youtubeUrl: "", shopeeUrl: "", supportEmail: "",
};

export function parseWebBSocialSettings(value: unknown): WebBSocialSettings | null {
  const parsed = webbSocialSettingsSchema.safeParse(value);
  return parsed.success ? parsed.data : null;
}
