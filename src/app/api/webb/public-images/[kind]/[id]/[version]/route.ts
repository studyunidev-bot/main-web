import { webbPrisma } from "@/server/webb/prisma";
import { readDisabledExamPartIds } from "@/server/webb/exam-part-availability";
import { getWebbPublicImageVersion, PUBLIC_WEBB_FAMILY_VISIBILITY, publicWebbTutorProfile, WEBB_HOME_IMAGE_KEYS } from "@/server/webb/public-images";
import sharp from "sharp";

export const runtime = "nodejs";

const tutorThumbnails = new Map<string, Promise<Buffer | null>>();

function readTutorThumbnail(version: string, image: Buffer) {
  const cached = tutorThumbnails.get(version);
  if (cached) return cached;
  const source = sharp(image);
  const thumbnail = source.metadata().then((metadata) => {
    if ((metadata.pages ?? 1) > 1 || (metadata.format === "png" && image.includes("acTL"))) return null;
    return source.autoOrient().resize(96, 96, { fit: "inside", withoutEnlargement: true }).webp({ quality: 85 }).toBuffer();
  }).catch(() => null);
  tutorThumbnails.set(version, thumbnail);
  const oldest = tutorThumbnails.keys().next().value;
  if (tutorThumbnails.size > 128 && oldest !== undefined) tutorThumbnails.delete(oldest);
  return thumbnail;
}

function missingImage() {
  return new Response(null, { status: 404, headers: { "Cache-Control": "no-store" } });
}

async function readImage(kind: string, id: string) {
  const visibility = PUBLIC_WEBB_FAMILY_VISIBILITY;
  if (kind === "home") {
    const benefit = /^benefit-([0-9]|1[01])$/.exec(id);
    if (!benefit && !WEBB_HOME_IMAGE_KEYS.some((key) => key === id)) return null;
    const path = benefit ? ["benefits", benefit[1], "image"] : [id];
    // Fetch just this image from the settings row.
    const [row] = await webbPrisma.$queryRaw<{ image: string | null }[]>`
      SELECT value #>> ${path}::text[] AS image FROM "webb_system_settings" WHERE "settingKey" = 'homePage'
    `;
    return row?.image;
  }
  if (kind === "family") {
    const family = await webbPrisma.webbExamFamily.findFirst({ where: { id, visibility }, select: { homeCoverImage: true } });
    return family?.homeCoverImage;
  }
  if (kind !== "tutor") return null;
  const part = await webbPrisma.webbExamPart.findFirst({
    where: { id, examSet: { OR: [
      { family: { visibility, code: { equals: "TGAT", mode: "insensitive" } } },
      { subject: { visibility, family: { visibility, code: { not: "TGAT", mode: "insensitive" } },
        OR: [{ subjectGroupId: null }, { subjectGroup: { visibility } }] } },
    ] } },
    select: { id: true, title: true, position: true },
  });
  if (!part) return null;
  if ((await readDisabledExamPartIds(webbPrisma, [part.id])).size > 0) return null;
  const setting = await webbPrisma.webbSystemSetting.findUnique({
    where: { settingKey: `exam-part-tutor:v1:${part.id}` }, select: { value: true },
  });
  return publicWebbTutorProfile(setting?.value, part)?.image;
}

export async function GET(request: Request, { params }: { params: Promise<{ kind: string; id: string; version: string }> }) {
  const { kind, id, version: pathVersion } = await params;
  const query = new URL(request.url).searchParams;
  const version = kind === "home" ? pathVersion : pathVersion === "asset" ? query.get("v") ?? "" : "";
  if (!/^[a-z0-9_-]{1,128}$/i.test(id) || !/^[a-f0-9]{64}$/.test(version)) return missingImage();
  try {
    const image = await readImage(kind, id);
    if (!image || image.length > 11_200_000) return missingImage();
    const match = /^data:(image\/(?:webp|png|jpeg));base64,([\s\S]+)$/.exec(image);
    if (!match || version !== getWebbPublicImageVersion(image)) return missingImage();
    const encoded = match[2].replace(/[ \t\n\f\r]/g, "");
    if (!/^[A-Za-z0-9+/]+={0,2}$/.test(encoded)) return missingImage();
    const bytes = Buffer.from(encoded, "base64");
    const thumbnail = kind === "tutor" && query.get("size") === "thumb" ? await readTutorThumbnail(version, bytes) : null;
    return new Response(new Uint8Array(thumbnail ?? bytes), { headers: {
      "Content-Type": thumbnail ? "image/webp" : match[1],
      "Cache-Control": kind === "home" ? "public, max-age=300, must-revalidate" : "private, no-store",
      "X-Content-Type-Options": "nosniff",
    } });
  } catch {
    return new Response(null, { status: 503, headers: { "Cache-Control": "no-store" } });
  }
}
