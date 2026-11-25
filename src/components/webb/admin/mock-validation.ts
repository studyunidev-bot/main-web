/** Required fields consumed by the solution list and detail screens. */
export function isAdminSolution(value: unknown): boolean {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const row = value as Record<string, unknown>;
  return ["id", "name", "product", "kind", "access"].every((key) => typeof row[key] === "string") &&
    typeof row.active === "boolean" &&
    ["duration", "summary", "tutor", "tutorCredential", "tutorBio", "pdfName", "social"].every((key) => row[key] === undefined || typeof row[key] === "string") &&
    (row.questionNumber === undefined || (typeof row.questionNumber === "number" && Number.isFinite(row.questionNumber)));
}

export function isAdminAttempt(value: unknown): boolean {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const row = value as Record<string, unknown>;
  return ["id", "student", "product", "started", "score"].every((key) => typeof row[key] === "string") &&
    ["ส่งแล้ว", "กำลังสอบ", "รอเริ่มสอบ", "ผิดปกติ", "ยกเลิก"].includes(String(row.status)) &&
    (row.username === undefined || typeof row.username === "string") &&
    (row.events === undefined || (Array.isArray(row.events) && row.events.every((event) =>
      event && typeof event === "object" && ["time", "action", "detail"].every((key) => typeof event[key] === "string"))));
}
