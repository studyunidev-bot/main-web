import { emptyWebBBrandingSettings, emptyWebBSocialSettings, parseWebBSocialSettings, webbBrandingSettingsSchema } from "./webb-social-settings-contract";

export async function fetchPublicWebBSiteSettings() {
  const empty = { social: emptyWebBSocialSettings, branding: emptyWebBBrandingSettings };
  try {
    const response = await fetch("/api/webb/social-settings", { cache: "no-store" });
    const result = await response.json().catch(() => null);
    if (!response.ok || !result?.ok) return empty;
    return {
      social: parseWebBSocialSettings(result.data) ?? emptyWebBSocialSettings,
      branding: webbBrandingSettingsSchema.safeParse(result.branding).data ?? emptyWebBBrandingSettings,
    };
  } catch {
    return empty;
  }
}

export async function fetchPublicWebBSocialSettings() {
  return (await fetchPublicWebBSiteSettings()).social;
}
