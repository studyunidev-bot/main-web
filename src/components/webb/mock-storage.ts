/** Browser persistence boundary for the Webb mockup. */
export function readMockValue<T>(key: string, fallback: T): T {
  if (typeof window === "undefined") return fallback;
  try {
    const value = window.localStorage.getItem(key);
    return value ? (JSON.parse(value) as T) : fallback;
  } catch {
    return fallback;
  }
}

export function writeMockValue<T>(key: string, value: T): void {
  if (typeof window === "undefined") return;
  window.localStorage.setItem(key, JSON.stringify(value));
}

/** Raw JSON operations for domains that handle unavailable or malformed storage themselves. */
export function readMockJson(key: string): unknown {
  const value = window.localStorage.getItem(key);
  return value ? JSON.parse(value) : null;
}
export function writeMockJson(key: string, value: unknown): void {
  window.localStorage.setItem(key, JSON.stringify(value));
}
