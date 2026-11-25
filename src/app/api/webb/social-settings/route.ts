import { emptyWebBBrandingSettings, emptyWebBSocialSettings, parseWebBSocialSettings, webbBrandingSettingsSchema } from "@/components/webb/webb-social-settings-contract";
import { webbPrisma } from "@/server/webb/prisma";

export const runtime = "nodejs";

export async function GET() {
  try {
    const settings = await webbPrisma.webbSystemSetting.findMany({
      where: { settingKey: { in: ["social", "branding"] } }, select: { settingKey: true, value: true },
    });
    const values = Object.fromEntries(settings.map(({ settingKey, value }) => [settingKey, value]));
    return Response.json({
      ok: true,
      data: parseWebBSocialSettings(values.social) ?? emptyWebBSocialSettings,
      branding: webbBrandingSettingsSchema.safeParse(values.branding).data ?? emptyWebBBrandingSettings,
    }, { headers: { "Cache-Control": "public, no-store" } });
  } catch {
    return Response.json({ ok: false, error: "WebB social settings unavailable" }, { status: 503 });
  }
}
