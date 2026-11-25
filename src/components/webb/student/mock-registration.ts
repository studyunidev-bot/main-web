/** Persistence for the registration draft and the post-registration purchase intent. */
export function loadRegistrationDraft<T>(): Partial<T> | null {
  if (typeof window === "undefined") return null;
  try {
    const saved = window.localStorage.getItem("webb-registration");
    if (!saved) return null;
    const parsed: unknown = JSON.parse(saved);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return null;
    const fields = ["username", "password", "confirmPassword", "citizenId", "firstName", "lastName", "phone", "email", "province", "school", "education"];
    return Object.fromEntries(fields.filter((key) => typeof (parsed as Record<string, unknown>)[key] === "string").map((key) => [key, (parsed as Record<string, unknown>)[key]])) as Partial<T>;
  } catch {
    window.localStorage.removeItem("webb-registration");
    return null;
  }
}

export function saveRegistrationDraft<T>(draft: T): void {
  window.localStorage.setItem("webb-registration", JSON.stringify(draft));
}

export function saveIntendedSubject(subject: string, set: string, items?: string[]): void {
  try {
    window.localStorage.setItem("webb-intended-subject", JSON.stringify({ subject, set, ...(items ? { items } : {}) }));
  } catch {
    // The registration remains usable if browser storage is unavailable.
  }
}

export function readIntendedSubject(): { subject?: string; set?: string } | null {
  try {
    const saved = window.localStorage.getItem("webb-intended-subject");
    return saved ? JSON.parse(saved) : null;
  } catch {
    return null;
  }
}

export function clearIntendedSubject(): void {
  try {
    window.localStorage.removeItem("webb-intended-subject");
  } catch {
    // The purchase flow remains usable if browser storage is unavailable.
  }
}
