/** Paid entitlements must describe the immutable Version used by the exam runtime. */
export function pinnedQuestionCount(metadataCount: unknown, mutableCount: unknown, structuredCount: number) {
  if (typeof metadataCount === "number" && Number.isInteger(metadataCount) && metadataCount > 0) return metadataCount;
  if (structuredCount > 0) return structuredCount;
  return typeof mutableCount === "number" && Number.isInteger(mutableCount) && mutableCount > 0 ? mutableCount : 0;
}

export function pinnedDurationMinutes(versionDuration: unknown, setDuration: unknown, summedPartDuration: number) {
  if (typeof versionDuration === "number" && Number.isInteger(versionDuration) && versionDuration > 0) return versionDuration;
  if (typeof setDuration === "number" && Number.isInteger(setDuration) && setDuration > 0) return setDuration;
  return summedPartDuration > 0 ? summedPartDuration : null;
}
