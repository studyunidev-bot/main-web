type ExamSetPartRef = Readonly<{ id: string; code: string }>;

export function selectSavePartScope<T extends ExamSetPartRef>(parts: readonly T[], versionPartIds: readonly string[], editedPartId: string): T[] {
  const ids = new Set([...versionPartIds, editedPartId]);
  if (!editedPartId || new Set(versionPartIds).size !== versionPartIds.length || [...ids].some((id) => !parts.some((part) => part.id === id))) throw new Error("Version หรือพาร์ทไม่ตรงกับชุดสอบ");
  return parts.filter((part) => ids.has(part.id));
}

/** Preserve unbound legacy offers when another offer already uses a Version. */
export function selectSaveBindings<T extends { examVersionId: string | null; versionBindingStatus: string }>(rows: readonly T[]): T[] {
  const malformed = rows.some((row) => !(row.examVersionId && row.versionBindingStatus === "KNOWN") &&
    !(row.examVersionId === null && row.versionBindingStatus === "LEGACY_UNKNOWN"));
  if (malformed || !rows.some((row) => row.examVersionId && row.versionBindingStatus === "KNOWN")) return [...rows];
  return rows.filter((row) => row.examVersionId !== null && row.versionBindingStatus === "KNOWN");
}

function requiredPartTokens(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((item) => {
    if (typeof item === "string") return [item];
    if (!item || typeof item !== "object" || Array.isArray(item)) return [];
    const part = item as Record<string, unknown>;
    return typeof part.id === "string" ? [part.id] : typeof part.code === "string" ? [part.code] : [];
  });
}

export function sameExamSetParts(left: readonly string[], right: readonly string[]): boolean {
  return left.length === right.length && new Set(left).size === left.length && right.every((id) => left.includes(id));
}

/** Resolve required part IDs or codes against the actual dynamic parts in this Exam Set. */
export function resolveOfferPartIds(requiredParts: unknown, parts: readonly ExamSetPartRef[]): string[] {
  return requiredPartTokens(requiredParts).map((token) =>
    parts.find((part) => part.id === token || part.code === token)?.id ?? token,
  );
}

/** An offer may cover one, several, or all actual parts in its Exam Set. */
export function offerUsesExamSetParts(requiredParts: unknown, parts: readonly ExamSetPartRef[]): boolean {
  const required = resolveOfferPartIds(requiredParts, parts);
  const setPartIds = new Set(parts.map((part) => part.id));
  return parts.length > 0 && required.length > 0 && new Set(required).size === required.length &&
    required.every((partId) => setPartIds.has(partId));
}

/** Active offers must collectively cover the set, while each may sell a dynamic subset. */
export function activeOffersCoverExamSetParts(requiredParts: readonly unknown[], parts: readonly ExamSetPartRef[]): boolean {
  if (!parts.length || !requiredParts.length || requiredParts.some((required) => !offerUsesExamSetParts(required, parts))) return false;
  const coveredPartIds = new Set(requiredParts.flatMap((required) => resolveOfferPartIds(required, parts)));
  return parts.every((part) => coveredPartIds.has(part.id));
}
