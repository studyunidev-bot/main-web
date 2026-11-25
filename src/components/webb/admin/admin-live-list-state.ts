export type AdminLiveListStatus = "loading" | "error" | "empty" | "ready";

export function getAdminLiveListStatus<T>(state: {
  rows: readonly T[];
  loading: boolean;
  error: string;
}): AdminLiveListStatus {
  if (state.loading) return "loading";
  if (state.error) return "error";
  return state.rows.length > 0 ? "ready" : "empty";
}

export function resolveAdminLiveListMessage(
  status: AdminLiveListStatus,
  error: string,
  emptyMessage: string,
) {
  if (status === "loading") return "กำลังโหลดข้อมูลจาก WebB API…";
  if (status === "error") return `โหลดข้อมูลจาก WebB API ไม่สำเร็จ: ${error}`;
  return emptyMessage;
}
