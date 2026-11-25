import { readDemoProfileDraft } from "../demo-store";
import { readAvatar } from "./mock-profile";
import type { StudentInfo } from "./student-types";

export const defaultStudent: StudentInfo = {
  name: "สมชาย ศิริกุล",
  email: "student@studyunith.local",
  phone: "08X-XXX-XXXX",
  grade: "ม.6",
  school: "โรงเรียนตัวอย่างวิทยา",
  province: "ขอนแก่น",
  citizenId: "1-67**-*****-34-1",
};

export function readStudent(): StudentInfo {
  try {
    const value = readDemoProfileDraft();
    const customAvatar =
      readAvatar() || value.avatarUrl || "";
    return {
      ...defaultStudent,
      name:
        [value.firstName, value.lastName].filter(Boolean).join(" ") ||
        value.name ||
        defaultStudent.name,
      email: value.email || defaultStudent.email,
      phone: value.phone || defaultStudent.phone,
      grade: value.education || value.grade || defaultStudent.grade,
      school: value.school || defaultStudent.school,
      province: value.province || defaultStudent.province,
      citizenId: value.citizenId || defaultStudent.citizenId,
      avatarUrl: customAvatar || undefined,
    };
  } catch {
    return defaultStudent;
  }
}

