/** Presentation-only admin session and role storage; these flags are not authorization. */
export function getAdminRole(): string { return window.localStorage.getItem("webb-admin-demo-role") || "Super Admin"; }
export function setAdminRole(role: string): void { window.localStorage.setItem("webb-admin-demo-role", role); }
export function isAdminSignedIn(): boolean { return window.localStorage.getItem("webb-admin-demo-auth") === "true"; }
export function setAdminSignedIn(signedIn: boolean): void {
  if (signedIn) window.localStorage.setItem("webb-admin-demo-auth", "true");
  else window.localStorage.removeItem("webb-admin-demo-auth");
}
export function readAdminPermissions<T>(key: string): T | null {
  const value = window.localStorage.getItem(key);
  return value ? JSON.parse(value) as T : null;
}
export function resetAdminMockData(): void {
  const storage = window.localStorage;
  const keys = Array.from({ length: storage.length }, (_, index) => storage.key(index)).filter((key): key is string => !!key && key.startsWith("webb-admin-mock:"));
  keys.forEach((key) => storage.removeItem(key));
}
