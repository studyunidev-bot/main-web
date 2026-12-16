import { z } from "zod";
import sharp from "sharp";
import { realpath } from "node:fs/promises";
import { join, sep } from "node:path";
import { authorizeWebbAdmin } from "@/server/webb/permissions";
import { hasWebbSameOrigin } from "@/server/webb/request-security";
import { webbPrisma } from "@/server/webb/prisma";
import { webbHomeSettingsSchema as homePageSettingsSchema } from "@/components/webb/webb-home-settings-contract";
import { webbBrandingSettingsSchema, webbSocialSettingsSchema } from "@/components/webb/webb-social-settings-contract";
import { WEBB_HOME_IMAGE_KEYS } from "@/server/webb/public-images";
import { resolveWebbGlobalSalesOpen } from "@/server/webb/public-catalog-policy";
import { isWebbPublicPaymentDemoEnabled } from "@/server/webb/payment-simulator-policy";

const mutation = z.discriminatedUnion("key", [
  z.object({ key: z.literal("sales"), value: z.object({ openSales: z.boolean() }).strict() }).strict(),
  z.object({ key: z.literal("social"), value: webbSocialSettingsSchema }).strict(),
  z.object({ key: z.literal("branding"), value: webbBrandingSettingsSchema }).strict(),
  z.object({ key: z.literal("homePage"), value: homePageSettingsSchema }).strict(),
]);

async function findUnreadableImage(settings: z.infer<typeof mutation>) {
  const images = settings.key === "homePage"
    ? [...WEBB_HOME_IMAGE_KEYS.map((key) => ({ field: key, source: settings.value[key] })),
      ...settings.value.benefits.map((benefit, index) => ({ field: `benefits.${index}.image`, source: benefit.image }))]
    : settings.key === "branding" ? [{ field: "logo", source: settings.value.logo }] : [];

  const prefix = "data:image/webp;base64,";
  for (const { field, source } of images) {
    if (!source) continue;
    try {
      let input: string | Buffer;
      if (source.startsWith(prefix)) {
        input = Buffer.from(source.slice(prefix.length), "base64");
      } else {
        const path = decodeURIComponent(new URL(source, "http://localhost").pathname);
        if (!path.startsWith("/images/webb/")) return field;
        const directory = await realpath(join(process.cwd(), "public", "images", "webb"));
        input = await realpath(join(directory, path.slice("/images/webb/".length)));
        if (!input.startsWith(directory + sep)) return field;
      }
      const image = sharp(input, { failOn: "warning" });
      if (Buffer.isBuffer(input) && (await image.metadata()).format !== "webp") return field;
      await image.stats();
    } catch {
      return field;
    }
  }
  return null;
}

export async function GET() {
  const access = await authorizeWebbAdmin("settings.read");
  if (!access.ok) return Response.json({ ok: false, error: access.error }, { status: access.status });
  try {
    const records = await webbPrisma.webbSystemSetting.findMany({ orderBy: { settingKey: "asc" } });
    const data = Object.fromEntries(records.map(({ settingKey, value }) => [settingKey, value]));
    const paymentDemoEnabled = isWebbPublicPaymentDemoEnabled(process.env);
    const serverEnabled = paymentDemoEnabled || process.env.WEBB_GLOBAL_SALES_OPEN === "true";
    const salesRuntime = { paymentDemoEnabled, serverEnabled, open: paymentDemoEnabled || resolveWebbGlobalSalesOpen(serverEnabled, data.sales) };
    return Response.json({ ok: true, data, salesRuntime }, { headers: { "Cache-Control": "private, no-store" } });
  } catch {
    return Response.json({ ok: false, error: "WebB settings store unavailable; verify approved settings migration" }, { status: 503 });
  }
}

export async function PATCH(request: Request) {
  if (!hasWebbSameOrigin(request)) return Response.json({ ok: false, error: "Invalid request origin" }, { status: 403 });
  const access = await authorizeWebbAdmin("settings.update");
  if (!access.ok) return Response.json({ ok: false, error: access.error }, { status: access.status });
  const parsed = mutation.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return Response.json({ ok: false, error: "Invalid settings payload", details: parsed.error.flatten() }, { status: 400 });
  if (parsed.data.key === "sales" && isWebbPublicPaymentDemoEnabled(process.env)) {
    return Response.json({ ok: false, error: "โหมด Demo ใช้สถานะเปิดขายรายชุดจากคลังข้อสอบ" }, { status: 409 });
  }
  const invalidImageField = await findUnreadableImage(parsed.data);
  if (invalidImageField) return Response.json({ ok: false, error: "เปิดไฟล์รูปภาพ WebP ไม่สำเร็จ กรุณาเลือกรูปใหม่", field: invalidImageField }, { status: 400 });
  try {
    const data = await webbPrisma.$transaction(async (tx) => {
      const saved = await tx.webbSystemSetting.upsert({
        where: { settingKey: parsed.data.key },
        create: { settingKey: parsed.data.key, value: parsed.data.value, updatedById: access.userId },
        update: { value: parsed.data.value, updatedById: access.userId },
      });
      await tx.webbAuditLog.create({ data: {
        time: new Date().toISOString(), actor: access.userId,
        action: `Updated WebB setting: ${parsed.data.key}`, target: saved.id,
      } });
      return saved;
    }, { isolationLevel: "Serializable" });
    return Response.json({ ok: true, data });
  } catch {
    return Response.json({ ok: false, error: "Unable to persist WebB settings; verify approved settings migration" }, { status: 503 });
  }
}
