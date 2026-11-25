export function buildAdminArtifactPreviewUrl(examVersionId: string, artifactId: string) {
  const query = new URLSearchParams({ examVersionId, artifactId });
  return `/api/webb/exam/artifacts?${query.toString()}`;
}
