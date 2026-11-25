type Version = { status: string; parts: { id: string; partId: string; partCodeSnapshot: string; metadataSnapshot: unknown }[]; artifacts: { partId: string | null; versionPartId: string | null }[] };

export function projectAdminPartSummary(versions: readonly Version[], part: { id: string; code: string }) {
  const version = versions.find((item) => item.parts.some((row) => row.partId === part.id));
  const versionPart = version?.parts.find((row) => row.partId === part.id);
  const metadata = versionPart?.metadataSnapshot;
  const count = metadata && typeof metadata === "object" && !Array.isArray(metadata) ? (metadata as Record<string, unknown>).questionCount : null;
  const hasPdf = Boolean(versionPart && version?.artifacts.some((artifact) => artifact.versionPartId === versionPart.id && artifact.partId === part.id));
  return {
    status: version?.status === "PUBLISHED" ? "เผยแพร่" : version?.status === "IN_REVIEW" ? "รอตรวจ" : version?.status === "DRAFT" ? "Draft" : version ? version.status : "ยังไม่มี Version",
    questionCount: typeof count === "number" && Number.isInteger(count) && count >= 0 ? count : null,
    pdf: hasPdf ? "มี PDF" : "ยังไม่มี PDF",
  };
}
