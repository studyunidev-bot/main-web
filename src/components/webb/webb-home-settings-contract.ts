import { z } from "zod";

export const WEBB_HOME_IMAGE_MAX_LENGTH = 4_500_000;

const imageSource = z.string().max(WEBB_HOME_IMAGE_MAX_LENGTH).refine(
  (value) => value.startsWith("/images/webb/") || /^data:image\/webp;base64,[A-Za-z0-9+/]+={0,2}$/.test(value),
  "รูปภาพต้องเป็นไฟล์ WebP ที่อัปโหลด หรือภาพ WebB ที่อยู่ในระบบ",
);

const homeSettingsSchema = (imageSource: z.ZodType<string>) => z.object({
  studentCover: imageSource,
  confidenceCover: imageSource,
  freeTrialCover: imageSource,
  tcasMockCover: imageSource,
  benefits: z.array(z.object({
    id: z.string().trim().min(1).max(80),
    title: z.string().trim().min(1).max(120),
    detail: z.string().trim().max(1_000),
    image: imageSource,
  }).strict()).max(12),
}).strict();

export const webbHomeSettingsSchema = homeSettingsSchema(imageSource);
const publicHomeSettingsSchema = homeSettingsSchema(z.union([
  imageSource,
  z.string().regex(/^\/api\/webb\/public-images\/home\/[a-zA-Z0-9_-]+\/[a-f0-9]{64}$/),
]));

export type WebBHomeBenefit = {
  id: string;
  title: string;
  detail: string;
  image: string;
};

export type WebBHomeSettings = {
  studentCover: string;
  confidenceCover: string;
  freeTrialCover: string;
  tcasMockCover: string;
  benefits: WebBHomeBenefit[];
};

export const emptyWebBHomeSettings: WebBHomeSettings = {
  studentCover: "", confidenceCover: "", freeTrialCover: "", tcasMockCover: "", benefits: [],
};

export function parseWebBHomeSettings(value: unknown): WebBHomeSettings | null {
  const parsed = webbHomeSettingsSchema.safeParse(value);
  return parsed.success ? parsed.data : null;
}

export function parsePublicWebBHomeSettings(value: unknown): WebBHomeSettings | null {
  const parsed = publicHomeSettingsSchema.safeParse(value);
  return parsed.success ? parsed.data : null;
}
