export type StudentResultsResponseState = "error" | "empty" | "ready";

export function selectStudentResult<T extends { id: string }>(rows: readonly T[], resultId?: string | null): T | undefined {
  return resultId ? rows.find((row) => row.id === resultId) : rows[0];
}

export function selectStudentResultRows<T>(isLive: boolean, persistedRows: readonly T[] | null | undefined, demoRows: readonly T[]): T[] {
  return [...(isLive ? persistedRows ?? [] : demoRows)];
}

export function classifyStudentResultsResponse(httpOk: boolean, payload: unknown): StudentResultsResponseState {
  if (!httpOk || !payload || typeof payload !== "object" || Array.isArray(payload)) return "error";
  const result = payload as Record<string, unknown>;
  if (result.ok !== true || !Array.isArray(result.data)) return "error";
  return result.data.length > 0 ? "ready" : "empty";
}
