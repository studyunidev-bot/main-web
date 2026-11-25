// Keep these values aligned with the education choices in WebBRegistrationFlow.
export const registrationEducationOptions = [
  "มัธยมศึกษาปีที่ 4",
  "มัธยมศึกษาปีที่ 5",
  "มัธยมศึกษาปีที่ 6",
  "มัธยมศึกษาตอนต้น",
  "เด็กซิ่ว",
  "อื่นๆ (ผู้ปกครอง, คุณครู)",
];

export type AdminStudentProfileInput = {
  username: string;
  citizenId: string;
  firstName: string;
  lastName: string;
  email: string;
  phone?: string;
  province?: string;
  school?: string;
  education: string;
};

export type AdminStudentProfile = Required<AdminStudentProfileInput>;

export function parseAdminStudentProfile(value: AdminStudentProfileInput): AdminStudentProfile {
  const normalized = {
    username: value.username.trim(),
    citizenId: value.citizenId.trim(),
    firstName: value.firstName.trim(),
    lastName: value.lastName.trim(),
    email: value.email.trim().toLowerCase(),
    phone: value.phone?.trim() || "",
    province: value.province?.trim() || "",
    school: value.school?.trim() || "",
    education: value.education.trim(),
  };
  if (!/^[a-zA-Z0-9._-]{3,40}$/.test(normalized.username)) throw new TypeError("ชื่อผู้ใช้ต้องยาว 3–40 ตัวและใช้ a-z, 0-9, จุด ขีด หรือขีดล่าง");
  if (!/^\d{13}$/.test(normalized.citizenId)) throw new TypeError("เลขประจำตัวประชาชนต้องมี 13 หลัก");
  if (!/^[\p{L}\p{M}]+(?:[ '\-][\p{L}\p{M}]+)*$/u.test(normalized.firstName) || normalized.firstName.length > 100 || !/^[\p{L}\p{M}]+(?:[ '\-][\p{L}\p{M}]+)*$/u.test(normalized.lastName) || normalized.lastName.length > 100) throw new TypeError("ชื่อและนามสกุลต้องเป็นตัวอักษร");
  if (normalized.email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalized.email)) throw new TypeError("รูปแบบอีเมลไม่ถูกต้อง");
  if (!/^\d{10}$/.test(normalized.phone)) throw new TypeError("เบอร์โทรศัพท์ต้องเป็นตัวเลข 10 หลัก");
  if (normalized.province.length > 100 || normalized.school.length > 200 || normalized.education.length > 100) throw new TypeError("ข้อมูลผู้เรียนยาวเกินกำหนด");
  if (!registrationEducationOptions.includes(normalized.education as typeof registrationEducationOptions[number])) throw new TypeError("เลือกระดับการศึกษาจากรายการที่กำหนด");
  return normalized;
}

export function normalizeStudentEducation(value: string) {
  const shortGradeMap: Record<string, string> = {
    "ม.4": "มัธยมศึกษาปีที่ 4",
    "ม.5": "มัธยมศึกษาปีที่ 5",
    "ม.6": "มัธยมศึกษาปีที่ 6",
  };
  return shortGradeMap[value] || value;
}
