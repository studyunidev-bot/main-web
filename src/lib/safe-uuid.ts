/**
 * Safe UUID generator that works in all environments:
 * - Secure contexts (HTTPS / localhost with crypto.randomUUID)
 * - Insecure contexts (HTTP over LAN IP e.g. http://192.168.1.22:3003 where crypto.randomUUID is undefined)
 * - Node.js server environments
 */
export function safeRandomUUID(): string {
  if (typeof globalThis !== "undefined" && globalThis.crypto && typeof globalThis.crypto.randomUUID === "function") {
    try {
      return globalThis.crypto.randomUUID();
    } catch {
      // Fallback below
    }
  }

  // RFC4122 version 4 compliant fallback
  return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === "x" ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

