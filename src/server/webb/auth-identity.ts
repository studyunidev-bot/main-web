export type CredentialSiteMembership = { role: string; siteKey: string } | null;

export function resolveWebbAwareIdentity(
  siteMembership: CredentialSiteMembership,
  webbMembership: { id: string } | null,
) {
  if (siteMembership && siteMembership.role !== "USER") {
    return { role: siteMembership.role, siteKey: siteMembership.siteKey };
  }
  if (webbMembership) return { role: "USER", siteKey: "webb" };
  return null;
}
