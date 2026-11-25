import { emptyWebBHomeSettings, parsePublicWebBHomeSettings } from "./webb-home-settings-contract";

export async function fetchPublicWebBHomeSettings() {
  try {
    const response = await fetch("/api/webb/home-settings?imageUrls=1", { cache: "no-store" });
    const result = await response.json().catch(() => null);
    if (!response.ok || result?.ok !== true) return null;
    return result.configured === false ? emptyWebBHomeSettings : parsePublicWebBHomeSettings(result.data);
  } catch {
    return null;
  }
}
