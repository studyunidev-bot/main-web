import type { IconType } from "react-icons";
import {
  LuBookOpen,
  LuClipboardList,
  LuFileSpreadsheet,
  LuFileX,
  LuGraduationCap,
  LuLayoutDashboard,
  LuScanBarcode,
  LuSettings,
  LuUsersRound,
} from "react-icons/lu";

export const NAV_DATA: Array<{
  label: string;
  roles: number[];
    items: Array<{
      title: string;
      icon: IconType;
      url?: string;
      roles?: string[];
    items: Array<{ title: string; url: string }>;
  }>;
}> = [
  {
    label: "ระบบสมัครสอบ Web A",
    roles: [1, 2, 3],
    items: [
      {
        title: "ภาพรวม",
        icon: LuLayoutDashboard,
        url: "/gatpat/admin/dashboard",
        roles: ["VIEWER", "STAFF", "ADMIN", "SUPERADMIN"],
        items: [],
      },
      {
        title: "นักเรียน",
        icon: LuGraduationCap,
        url: "/gatpat/admin/students",
        roles: ["STAFF", "ADMIN", "SUPERADMIN"],
        items: [],
      },
      {
        title: "ใบสมัครและสถานะ",
        icon: LuClipboardList,
        url: "/gatpat/admin/enrollments",
        roles: ["STAFF", "ADMIN", "SUPERADMIN"],
        items: [],
      },
      {
        title: "นำเข้าข้อมูล Excel",
        icon: LuFileSpreadsheet,
        url: "/gatpat/admin/imports",
        roles: ["STAFF", "ADMIN", "SUPERADMIN"],
        items: [],
      },
      {
        title: "คำขอสละสิทธิ์",
        icon: LuFileX,
        url: "/gatpat/admin/forfeit-requests",
        roles: ["STAFF", "ADMIN", "SUPERADMIN"],
        items: [],
      },
      {
        title: "Check-in",
        icon: LuScanBarcode,
        url: "/gatpat/admin/checkin",
        roles: ["CHECKIN", "STAFF", "ADMIN", "SUPERADMIN"],
        items: [],
      },
      {
        title: "ตั้งค่าระบบ",
        icon: LuSettings,
        url: "/gatpat/admin/settings",
        roles: ["STAFF", "ADMIN", "SUPERADMIN"],
        items: [],
      },
      {
        title: "ผู้ใช้งาน Web A",
        icon: LuUsersRound,
        url: "/gatpat/admin/users",
        roles: ["ADMIN", "SUPERADMIN"],
        items: [],
      },
      {
        title: "คู่มือการใช้งาน",
        icon: LuBookOpen,
        url: "/gatpat/admin/manual",
        roles: ["CHECKIN", "VIEWER", "STAFF", "ADMIN", "SUPERADMIN"],
        items: [],
      },
    ],
  },
];
