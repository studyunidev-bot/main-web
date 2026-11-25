/** Admin table projection. The Client checkout order has different fields. */
export type AdminOrderRow = {
  canonicalId?: string;
  ref: string;
  student: string;
  username?: string;
  product: string;
  base: number;
  charged: number;
  method: string;
  day: string;
  status:
    | "สำเร็จ"
    | "รอชำระ"
    | "หมดอายุ"
    | "ยกเลิก"
    | "ไม่สำเร็จ"
    | "คืนเงินแล้ว";
};
export type DemoOrder = AdminOrderRow;
export type DemoStudent = {
  id: string;
  name: string;
  username?: string;
  email: string;
  grade: string;
  school: string;
  joined: string;
  status: "ใช้งาน" | "ระงับ" | "ลบข้อมูลแล้ว";
  entitlements: number;
  citizenId?: string;
  firstName?: string;
  lastName?: string;
  phone?: string;
  province?: string;
  education?: string;
  hasActivity?: boolean;
};
