import { webbPrisma } from "@/server/webb/prisma";
import { parseExamVersionManifest, verifyExamVersionManifestHash } from "@/components/webb/student/exam-version-contract";
import { readTrialExamDisplayTitle, TRIAL_EXAM_DISPLAY_TITLE_SETTING_KEY } from "@/components/webb/trial-display-title";
import { resolveOfferPartIds } from "@/server/webb/exam-set-binding-parts";
import { readDisabledExamPartIds } from "@/server/webb/exam-part-availability";
import { trialPublicSubjectWhere } from "@/server/webb/public-catalog-policy";
import { resolveTrialExamDuration, resolveTrialExamWarning, TRIAL_EXAM_DURATION_SETTING_KEY, TRIAL_EXAM_WARNING_SETTING_KEY } from "@/server/webb/trial-duration-setting";

export const runtime = "nodejs";

export async function GET() {
  try {
    const bindings = await webbPrisma.webbOfferSet.findMany({
      where: {
        offer: {
          status: "ACTIVE",
          product: { isTrial: true, isActive: true, isPublished: true },
        },
        examSet: { isActive: true, ...trialPublicSubjectWhere },
      },
      orderBy: [
        { examSet: { position: "asc" } },
        { examSet: { name: "asc" } },
        { position: "asc" },
        { offer: { name: "asc" } },
        { offerId: "asc" },
      ],
      include: {
        offer: { include: { product: { select: { code: true, name: true } } } },
        examSet: {
          include: {
            parts: { orderBy: [{ position: "asc" }, { title: "asc" }] },
            versions: {
              where: { status: { in: ["DRAFT", "PUBLISHED"] } },
              orderBy: { revision: "desc" },
              take: 1,
              include: {
                parts: { orderBy: { position: "asc" } },
                artifacts: { where: { retirements: { none: {} } }, orderBy: { createdAt: "desc" } },
              },
            },
          },
        },
        examVersion: {
          include: {
            parts: { orderBy: { position: "asc" } },
            artifacts: { where: { retirements: { none: {} } }, orderBy: { createdAt: "desc" } },
          },
        },
      },
    });

    const trialSettings = await webbPrisma.webbSystemSetting.findMany({
      where: { settingKey: { in: [TRIAL_EXAM_DURATION_SETTING_KEY, TRIAL_EXAM_WARNING_SETTING_KEY, TRIAL_EXAM_DISPLAY_TITLE_SETTING_KEY] } },
      select: { settingKey: true, value: true },
    });
    const trialSettingsByKey = new Map(trialSettings.map((setting) => [setting.settingKey, setting.value]));
    const disabledParts = await readDisabledExamPartIds(webbPrisma);
    const globalDurationMinutes = resolveTrialExamDuration(trialSettingsByKey.get(TRIAL_EXAM_DURATION_SETTING_KEY));
    const globalWarningMinutes = resolveTrialExamWarning(trialSettingsByKey.get(TRIAL_EXAM_WARNING_SETTING_KEY));
    const displayTitle = readTrialExamDisplayTitle(trialSettingsByKey.get(TRIAL_EXAM_DISPLAY_TITLE_SETTING_KEY));

    const offerings = await Promise.all(bindings.map(async (binding) => {
      const versions = binding.examSet.versions;
      const version = versions[0] ?? binding.examVersion;
      const manifest = version ? parseExamVersionManifest(version.manifest) : null;
      if (version && (!manifest || manifest.examVersionId !== version.id || manifest.examSetId !== binding.examSetId ||
        manifest.manifestHash !== version.manifestHash ||
        manifest.status !== (version.status === "PUBLISHED" ? "published" : "draft") ||
        !["DRAFT", "PUBLISHED"].includes(version.status) ||
        !await verifyExamVersionManifestHash(manifest))) return [];
      const versionParts = version?.parts ?? [];
      const configuredPartIds = resolveOfferPartIds(binding.offer.requiredParts, binding.examSet.parts);
      const uniqueRequiredParts = new Set(configuredPartIds.length ? configuredPartIds
        : version ? versionParts.map((part) => part.partId) : binding.examSet.parts.map((part) => part.id));
      if (!uniqueRequiredParts.size || configuredPartIds.length > uniqueRequiredParts.size ||
        [...uniqueRequiredParts].some((partId) => disabledParts.has(partId) || !binding.examSet.parts.some((part) => part.id === partId))) return [];

      const orderedParts = binding.examSet.parts.flatMap((part) => {
        if (!uniqueRequiredParts.has(part.id)) return [];
        const versionPart = versionParts.find((row) => row.partId === part.id);
        const metadata =
          versionPart?.metadataSnapshot &&
          typeof versionPart.metadataSnapshot === "object" &&
          !Array.isArray(versionPart.metadataSnapshot)
            ? (versionPart.metadataSnapshot as Record<string, unknown>)
            : {};
        const manifestPart = manifest?.parts?.find((row) => row.partId === part.id);
        const contentMode: "pdf" | "structured" = manifestPart?.contentMode
          ?? (versionPart?.contentMode === "STRUCTURED" ? "structured" : "pdf");
        const matchedArtifact = contentMode === "pdf"
          ? version?.artifacts.find((artifact) => artifact.partId === part.id &&
            manifest?.artifacts.some((ref) => ref.id === artifact.artifactId && ref.partId === part.id)) ?? null
          : null;
        const structuredCount =
          contentMode === "structured"
            ? manifest?.questionMap.filter((question) => question.partId === part.id).length ?? 0
            : 0;
        const questionCount = contentMode === "structured"
          ? structuredCount
          : !matchedArtifact
            ? 0
            : typeof metadata.questionCount === "number" && metadata.questionCount > 0
              ? metadata.questionCount
            : 0;
        const questionStart =
          typeof metadata.questionStart === "number" && metadata.questionStart > 0
            ? metadata.questionStart
            : 1;
        const durationMinutes =
          typeof metadata.durationMinutes === "number" && metadata.durationMinutes > 0
            ? metadata.durationMinutes
            : 0;
        const choiceCount =
          typeof metadata.choiceCount === "number" && metadata.choiceCount > 0
            ? metadata.choiceCount
            : 0;
        const scoreMaximum =
          typeof metadata.scoreMaximum === "number" && metadata.scoreMaximum > 0
            ? metadata.scoreMaximum
            : 0;
        const rawMode = metadata.responseMode;
        const responseMode: "single" | "multiple" | "pair" | "linked" =
          rawMode === "multiple"
            ? "multiple"
            : rawMode === "linked"
              ? "linked"
              : rawMode === "pair"
                ? "pair"
                : "single";
        const answers: Array<{ value: string; score: number }> = [];
        const examPdfUrl = matchedArtifact
          ? `/api/webb/exam/trial/artifacts?examVersionId=${encodeURIComponent(matchedArtifact.examVersionId)}&artifactId=${encodeURIComponent(matchedArtifact.artifactId)}`
          : "";

        return [
          {
            id: part.id,
            title: part.title,
            position: part.position,
            contentMode,
            questionCount,
            questionStart,
            durationMinutes,
            choiceCount,
            scoreMaximum,
            responseMode,
            examPdfUrl,
            answers,
          },
        ];
      });

      if (!orderedParts.length) return [];

      const durationMinutes = globalDurationMinutes;
      const warningMinutes = globalWarningMinutes;
      const questionCount = orderedParts.reduce((sum, part) => sum + (part.questionCount || 0), 0);
      const firstPart = orderedParts[0];

      return [
        {
          offerId: binding.offerId,
          productId: binding.offer.product.code,
          title: binding.offer.name || binding.offer.product.name,
          displayTitle,
          set: binding.examSet.name,
          setId: binding.examSet.id,
          setPosition: binding.examSet.position,
          offerPosition: binding.position,
          durationMinutes,
          warningMinutes,
          questionCount,
          questionStart: firstPart.questionStart,
          choiceCount: firstPart.choiceCount,
          scoreMaximum: firstPart.scoreMaximum,
          responseMode: firstPart.responseMode,
          examPdfUrl: firstPart.examPdfUrl,
          answers: firstPart.answers,
          parts: orderedParts,
        },
      ];
    }));

    return Response.json({ ok: true, data: offerings.flat() }, { headers: { "Cache-Control": "private, no-store" } });
  } catch {
    return Response.json({ ok: false, error: "โหลดข้อสอบทดลองจากระบบไม่สำเร็จ" }, {
      status: 503,
      headers: { "Cache-Control": "private, no-store" },
    });
  }
}
