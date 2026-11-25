export type AdminAuditQuery = {
  q?: string;
  actor?: string;
  action?: string;
  page: number;
  limit: number;
};

export type AdminAuditApiResponse<T = import("./admin-domain-types").DemoLog> = {
  ok: true;
  data: T[];
  nextPage: number | null;
  total: number;
  page: number;
  limit: number;
  totalPages: number;
  filterOptions: { actors: string[]; actions: string[] };
};

export function buildAdminAuditUrl(query: AdminAuditQuery) {
  const params = new URLSearchParams();
  const q = query.q?.trim();
  if (q) params.set("q", q);
  if (query.actor && query.actor !== "ทั้งหมด") params.set("actor", query.actor);
  if (query.action && query.action !== "ทั้งหมด") params.set("action", query.action);
  params.set("page", String(query.page));
  params.set("limit", String(query.limit));
  return `/api/webb/admin/audit?${params.toString()}`;
}

export function mapAdminAuditResponse<T = import("./admin-domain-types").DemoLog>(value: unknown): AdminAuditApiResponse<T> {
  if (!value || typeof value !== "object") throw new Error("Invalid audit response");
  const row = value as Record<string, unknown>;
  const validInt = (candidate: unknown, min = 0) => Number.isSafeInteger(candidate) && Number(candidate) >= min;
  const validRows = Array.isArray(row.data) && row.data.every((entry) => {
    if (!entry || typeof entry !== "object") return false;
    const item = entry as Record<string, unknown>;
    return ["id", "time", "actor", "action", "target"].every((key) => typeof item[key] === "string");
  });
  const options = row.filterOptions as { actors?: unknown; actions?: unknown } | null;
  if (row.ok !== true || !validRows || !validInt(row.total) || !validInt(row.page, 1) ||
    !validInt(row.limit, 1) || !validInt(row.totalPages) ||
    !(row.nextPage === null || validInt(row.nextPage, 1)) ||
    !options || !Array.isArray(options.actors) || !options.actors.every((item) => typeof item === "string") ||
    !Array.isArray(options.actions) || !options.actions.every((item) => typeof item === "string")) {
    throw new Error("Invalid audit response");
  }
  return value as AdminAuditApiResponse<T>;
}
