import type { Prisma } from "@prisma/client";

type AuditRow = { id: string; time: string; actor: string; action: string; target: string };
type AuditAuthorization = { ok: true } | { ok: false; status: number; error: string };

function parsePositiveInteger(value: string | null, fallback: number, max: number) {
  if (value === null) return fallback;
  if (!/^\d+$/.test(value)) return null;
  const parsed = Number(value);
  return Number.isSafeInteger(parsed) && parsed > 0 && parsed <= max ? parsed : null;
}

function parseFilter(value: string | null) {
  const parsed = value?.trim() ?? "";
  return parsed.length <= 120 ? parsed : null;
}

function projectAuditRow(value: unknown): AuditRow {
  if (!value || typeof value !== "object") throw new Error("ADMIN_AUDIT_INVALID");
  const row = value as Record<string, unknown>;
  if (typeof row.id !== "string" || typeof row.time !== "string" || typeof row.actor !== "string" ||
    typeof row.action !== "string" || typeof row.target !== "string") throw new Error("ADMIN_AUDIT_INVALID");
  return { id: row.id, time: row.time, actor: row.actor, action: row.action, target: row.target };
}

export function createAdminAuditHandler(dependencies: {
  authorize: () => Promise<AuditAuthorization>;
  prisma: {
    webbAuditLog: {
      findMany: (args: Prisma.WebbAuditLogFindManyArgs) => Promise<unknown[]>;
      count: (args: Prisma.WebbAuditLogCountArgs) => Promise<number>;
    };
  };
}) {
  const json = (body: unknown, status = 200) => Response.json(body, {
    status,
    headers: { "Cache-Control": "private, no-store" },
  });
  return async (request: Request) => {
    let access: AuditAuthorization;
    try {
      access = await dependencies.authorize();
    } catch {
      return json({ ok: false, error: "WebB audit authorization unavailable" }, 503);
    }
    if (!access.ok) return json({ ok: false, error: access.error }, access.status);

    const params = new URL(request.url).searchParams;
    const page = parsePositiveInteger(params.get("page"), 1, Number.MAX_SAFE_INTEGER);
    const limit = parsePositiveInteger(params.get("limit"), 500, 500);
    const search = params.get("q")?.trim() ?? "";
    const actor = parseFilter(params.get("actor"));
    const action = parseFilter(params.get("action"));
    if (page === null || limit === null || search.length > 120 || actor === null || action === null || !Number.isSafeInteger((page - 1) * limit)) {
      return json({ ok: false, error: "Invalid audit query" }, 400);
    }
    const skip = (page - 1) * limit;
    try {
      const clauses: Prisma.WebbAuditLogWhereInput[] = [];
      if (search) clauses.push({ OR: [
          { actor: { contains: search, mode: "insensitive" } },
          { action: { contains: search, mode: "insensitive" } },
          { target: { contains: search, mode: "insensitive" } },
        ] });
      if (actor) clauses.push({ actor });
      if (action) clauses.push({ action });
      const where: Prisma.WebbAuditLogWhereInput = clauses.length ? { AND: clauses } : {};
      const [total, rows, actors, actions, users] = await Promise.all([
        dependencies.prisma.webbAuditLog.count({ where }),
        dependencies.prisma.webbAuditLog.findMany({
          where,
        orderBy: [{ createdAt: "desc" }, { id: "desc" }],
        skip,
        take: limit + 1,
        select: { id: true, time: true, actor: true, action: true, target: true },
        }),
        dependencies.prisma.webbAuditLog.findMany({ distinct: ["actor"], orderBy: { actor: "asc" }, select: { actor: true } }),
        dependencies.prisma.webbAuditLog.findMany({ distinct: ["action"], orderBy: { action: "asc" }, select: { action: true } }),
        ((dependencies.prisma as unknown as { user?: { findMany: (args: unknown) => Promise<Array<{ id: string; fullName: string | null; email: string | null }>> } }).user?.findMany({
          select: { id: true, fullName: true, email: true },
        }).catch(() => []) ?? Promise.resolve([])) as Promise<Array<{ id: string; fullName: string | null; email: string | null }>>,
      ]);
      const userMap = new Map<string, string>(
        users.map((u) => [u.id, u.fullName ? `${u.fullName} (${u.email || u.id})` : (u.email || u.id)])
      );
      const hasMore = rows.length > limit;
      const totalPages = Math.ceil(total / limit);
      return json({
        ok: true,
        data: rows.slice(0, limit).map(projectAuditRow).map((row) => ({
          ...row,
          actor: userMap.get(row.actor) || row.actor,
        })),
        nextPage: hasMore && page < totalPages ? page + 1 : null,
        total,
        page,
        limit,
        totalPages,
        filterOptions: {
          actors: Array.from(new Set(actors.map((row) => {
            const raw = projectFilterOption(row, "actor");
            return userMap.get(raw) || raw;
          }))),
          actions: actions.map((row) => projectFilterOption(row, "action")),
        },
      });
    } catch {
      return json({ ok: false, error: "WebB audit log store unavailable" }, 503);
    }
  };
}

function projectFilterOption(value: unknown, field: "actor" | "action") {
  if (!value || typeof value !== "object" || typeof (value as Record<string, unknown>)[field] !== "string") {
    throw new Error("ADMIN_AUDIT_INVALID_FILTER_OPTION");
  }
  return (value as Record<string, string>)[field];
}
