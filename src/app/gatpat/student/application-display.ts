export const enrollmentStatusLabel: Readonly<Record<string, string>> = {
  DRAFT: "ฉบับร่าง",
  REGISTERED: "ยืนยันสิทธิ์สำเร็จ",
  PAID: "ชำระเงินแล้ว",
  CANCELLED: "ยกเลิกแล้ว",
};

export function hasActiveEnrollment(status: string) {
  return status === "REGISTERED" || status === "PAID";
}
