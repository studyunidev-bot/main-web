export function getAnswerProgress(
  answers: Record<string | number, unknown>,
  total: number,
) {
  const answered = Object.values(answers).filter((value) => {
    if (Array.isArray(value)) return value.length > 0;
    if (typeof value === "string") return value.length > 0;
    return value !== undefined && value !== null;
  }).length;

  return {
    answered,
    total: Number.isFinite(total) ? Math.max(0, Math.floor(total)) : 0,
  };
}
