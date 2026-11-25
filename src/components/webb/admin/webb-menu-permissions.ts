type PermissionMatrix = Record<string, Record<string, boolean>>;

function menuResource(url: string): string | null {
  if (url.endsWith("/dashboard")) return "overview";
  if (url.endsWith("/students") || url.endsWith("/entitlements") || url.endsWith("/approvals") || url.endsWith("/attempts")) return "students";
  if (url.endsWith("/exam-catalog") || url.endsWith("/exam-catalog-demo") || url.endsWith("/trial-exams") || url.endsWith("/real-exams") || url.endsWith("/products") || url.endsWith("/content") || url.endsWith("/solutions")) return "exams";
  if (url.endsWith("/orders") || url.endsWith("/payments") || url.endsWith("/finance")) return "finance";
  if (url.endsWith("/results")) return "results";
  // The server maps audit.read/settings.read to overview.view.
  if (url.endsWith("/audit") || url.endsWith("/settings")) return "overview";
  return null;
}

export function canViewLiveWebbMenu(roleKey: string | null, url: string, permissions: PermissionMatrix): boolean {
  if (url.endsWith("/manual")) return true;
  if (!roleKey || roleKey === "super-admin") return true;
  const resource = menuResource(url);
  return resource !== null && (permissions[resource]?.view === true || permissions[resource] === undefined);
}
