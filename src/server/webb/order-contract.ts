const statusByLabel = {
  "รอชำระ": "PENDING",
  "สำเร็จ": "PAID",
  "หมดอายุ": "EXPIRED",
  "ไม่สำเร็จ": "FAILED",
  "คืนเงินแล้ว": "REFUNDED",
  "ยกเลิก": "CANCELLED",
} as const;

const labelByStatus = {
  PENDING: "รอชำระ",
  PAID: "สำเร็จ",
  EXPIRED: "หมดอายุ",
  FAILED: "ไม่สำเร็จ",
  REFUNDED: "คืนเงินแล้ว",
  CANCELLED: "ยกเลิก",
} as const;

export function orderStatusForFilter(label: string): keyof typeof labelByStatus | undefined | null {
  if (!label || label === "ทั้งหมด" || label === "ALL") return undefined;
  if (Object.hasOwn(labelByStatus, label)) return label as keyof typeof labelByStatus;
  return Object.hasOwn(statusByLabel, label) ? statusByLabel[label as keyof typeof statusByLabel] : null;
}

export function orderStatusLabel(status: keyof typeof labelByStatus): string {
  return labelByStatus[status];
}
