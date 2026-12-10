import type { WebAPageMeta } from "@/components/Gatpat/WebAAdminTable";

function positiveInteger(value: string | null, fallback: number) {
  if (!value || !/^\d+$/.test(value)) return fallback;
  const integer = Number(value);
  return Number.isSafeInteger(integer) && integer > 0 ? integer : fallback;
}

export function readWebAPagination(params: URLSearchParams, { defaultPageSize = 10, maxPageSize = 50 } = {}) {
  const pageSize = Math.min(maxPageSize, positiveInteger(params.get("pageSize"), defaultPageSize));
  const page = Math.min(Math.floor(2_147_483_647 / pageSize), positiveInteger(params.get("page"), 1));
  return { page, pageSize, skip: (page - 1) * pageSize, take: pageSize };
}

export function webAPageMeta(page: number, pageSize: number, total: number): WebAPageMeta {
  return { page, pageSize, total, totalPages: Math.max(1, Math.ceil(total / pageSize)) };
}
