export type MockExamRequestStatus = "รอตรวจ" | "รอตรวจสอบ" | "อนุมัติ" | "ไม่อนุมัติ";

export function isPendingExamRequest(status: MockExamRequestStatus) {
  return status === "รอตรวจ" || status === "รอตรวจสอบ";
}

export function approvalScreenStatus(status: MockExamRequestStatus): MockExamRequestStatus {
  return isPendingExamRequest(status) ? "รอตรวจ" : status;
}
