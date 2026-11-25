import { emptyWebBHomeSettings, parseWebBHomeSettings } from "@/components/webb/webb-home-settings-contract";
import { webbPrisma } from "@/server/webb/prisma";
import { toWebbPublicImageUrl, WEBB_HOME_IMAGE_KEYS } from "@/server/webb/public-images";

export const runtime = "nodejs";

export async function GET(request: Request) {
  try {
    const setting = await webbPrisma.webbSystemSetting.findUnique({
      where: { settingKey: "homePage" },
      select: { value: true },
    });
    const data = setting ? parseWebBHomeSettings(setting.value) : null;
    if (setting && !data) throw new Error("Invalid WebB homepage settings");
    if (data && new URL(request.url).searchParams.get("imageUrls") === "1") {
      for (const key of WEBB_HOME_IMAGE_KEYS) data[key] = toWebbPublicImageUrl(data[key], "home", key);
      data.benefits = data.benefits.map((benefit, index) => ({
        ...benefit, image: toWebbPublicImageUrl(benefit.image, "home", `benefit-${index}`),
      }));
    }
    return Response.json({ ok: true, data: data ?? emptyWebBHomeSettings, configured: Boolean(setting) }, { headers: { "Cache-Control": "private, no-store" } });
  } catch {
    return Response.json({ ok: false, error: "WebB homepage settings unavailable" }, { status: 503 });
  }
}
