"use client";

import AdminSelect from "@/components/ui/AdminSelect";
import { useState } from "react";
import { toast } from "react-toastify";
import { LuPencil, LuTrash2 } from "react-icons/lu";
import { formatThaiDate } from "../data";
import { WEBB_PROVINCES } from "../WebBProvinceSelect";
import WebBAdminInput from "../WebBAdminInput";
import WebBAdminTable, { adminTableCellClass as td, adminTableHeadClass as th } from "../WebBAdminTable";
import { Badge, Button, Panel } from "../WebBAdminPrimitives";
import { Section } from "./AdminSection";
import type { DemoStudent } from "./admin-types";
import { parseAdminStudentProfile, registrationEducationOptions, type AdminStudentProfile } from "./student-model";

const emptyProfile = (): AdminStudentProfile => ({ username: "", citizenId: "", firstName: "", lastName: "", email: "", phone: "", province: "", school: "", education: "" });

export default function AdminStudentsScreen({
  students, filteredStudents, studentQuery, setStudentQuery, studentGradeFilter,
  setStudentGradeFilter, studentStatusFilter, setStudentStatusFilter,
  studentEntitlementFilter, setStudentEntitlementFilter, onAddStudent, onEditStudent,
  onDetail, onToggleStatus, onDelete, canCreate = true, canEdit = true,
  loading = false, loadError = "", onReloadStudents, serverPagination,
  hasTransactions,
}: {
  students: DemoStudent[];
  filteredStudents: DemoStudent[];
  studentQuery: string;
  setStudentQuery: (value: string) => void;
  studentGradeFilter: string;
  setStudentGradeFilter: (value: string) => void;
  studentStatusFilter: string;
  setStudentStatusFilter: (value: string) => void;
  studentEntitlementFilter: string;
  setStudentEntitlementFilter: (value: string) => void;
  onAddStudent: (profile: AdminStudentProfile, initialPassword: string) => Promise<boolean> | boolean | void;
  onEditStudent: (student: DemoStudent, profile: AdminStudentProfile) => Promise<boolean> | boolean | void;
  onDetail: (student: DemoStudent) => void;
  onToggleStatus: (student: DemoStudent) => void;
  onDelete: (student: DemoStudent) => void;
  canCreate?: boolean;
  canEdit?: boolean;
  loading?: boolean;
  loadError?: string;
  onReloadStudents?: () => void;
  serverPagination?: {
    totalItems: number;
    pageSize: number;
    page: number;
    pageCount: number;
    onPageChange: (page: number) => void;
    onPageSizeChange: (pageSize: number) => void;
  };
  hasTransactions?: (student: DemoStudent) => boolean;
}) {
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<DemoStudent | null>(null);
  const [profile, setProfile] = useState<AdminStudentProfile>(emptyProfile);
  const [formError, setFormError] = useState("");
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [initialPassword, setInitialPassword] = useState("");
  const [passwordConfirmation, setPasswordConfirmation] = useState("");
  const [saving, setSaving] = useState(false);

  function openCreate() {
    setEditing(null);
    setProfile(emptyProfile());
    setInitialPassword("");
    setPasswordConfirmation("");
    setFormError("");
    setFieldErrors({});
    setFormOpen(true);
  }

  function openEdit(student: DemoStudent) {
    const [firstName = "", ...lastName] = student.name.split(" ");
    setEditing(student);
    setProfile({
      username: student.username || "",
      citizenId: student.citizenId || "",
      firstName: student.firstName || firstName,
      lastName: student.lastName || lastName.join(" "),
      email: student.email,
      phone: student.phone || "",
      province: student.province || "",
      school: student.school || "",
      education: student.education || student.grade,
    });
    setInitialPassword("");
    setPasswordConfirmation("");
    setFormError("");
    setFieldErrors({});
    setFormOpen(true);
  }

  async function saveProfile() {
    if (saving) return;
    setFieldErrors({});
    setFormError("");

    const errors: Record<string, string> = {};
    if (!profile.username.trim()) {
      errors.username = "กรุณากรอกชื่อผู้ใช้";
    } else if (!/^[a-zA-Z0-9._-]{3,40}$/.test(profile.username.trim())) {
      errors.username = "ชื่อผู้ใช้ต้องยาว 3–40 ตัว และใช้ a-z, 0-9, จุด ขีด หรือขีดล่าง";
    }

    if (!profile.citizenId.trim()) {
      errors.citizenId = "กรุณากรอกเลขประจำตัวประชาชน";
    } else if (!/^\d{13}$/.test(profile.citizenId.trim())) {
      errors.citizenId = "เลขประจำตัวประชาชนต้องมี 13 หลัก";
    }

    if (!/^[\p{L}\p{M}]+(?:[ '\-][\p{L}\p{M}]+)*$/u.test(profile.firstName.trim())) {
      errors.firstName = "ชื่อต้องเป็นตัวอักษร";
    }
    if (!/^[\p{L}\p{M}]+(?:[ '\-][\p{L}\p{M}]+)*$/u.test(profile.lastName.trim())) {
      errors.lastName = "นามสกุลต้องเป็นตัวอักษร";
    }

    if (!profile.email.trim()) {
      errors.email = "กรุณากรอกอีเมล";
    } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(profile.email.trim())) {
      errors.email = "รูปแบบอีเมลไม่ถูกต้อง";
    }

    if (!/^\d{10}$/.test(profile.phone)) {
      errors.phone = "เบอร์โทรศัพท์ต้องเป็นตัวเลข 10 หลัก";
    }

    if (!profile.province.trim()) {
      errors.province = "กรุณาเลือกจังหวัด";
    }

    if (!profile.education.trim()) {
      errors.education = "กรุณาเลือกระดับการศึกษา";
    }

    if (!editing) {
      if (!initialPassword || initialPassword.length < 8 || initialPassword.length > 128) {
        errors.initialPassword = "รหัสผ่านเริ่มต้นต้องมีอย่างน้อย 8 ตัวอักษร";
      }
      if (initialPassword !== passwordConfirmation) {
        errors.passwordConfirmation = "รหัสผ่านยืนยันไม่ตรงกัน";
      }
    }

    if (Object.keys(errors).length > 0) {
      setFieldErrors(errors);
      const firstError = Object.values(errors)[0];
      setFormError(firstError);
      toast.error(firstError);
      return;
    }

    setSaving(true);
    try {
      const parsed = parseAdminStudentProfile(profile);
      const saved = editing ? await onEditStudent(editing, parsed) : await onAddStudent(parsed, initialPassword);
      if (saved === false) {
        setFormError("บันทึกไม่สำเร็จ กรุณาตรวจสอบสิทธิ์หรือข้อมูล แล้วลองอีกครั้ง");
        toast.error("บันทึกไม่สำเร็จ กรุณาตรวจสอบสิทธิ์หรือข้อมูล");
        return;
      }
      toast.success(editing ? "แก้ไขข้อมูลผู้เรียนสำเร็จ" : "เพิ่มผู้เรียนสำเร็จ");
      setFormOpen(false);
      setInitialPassword("");
      setPasswordConfirmation("");
    } catch (error) {
      const msg = error instanceof Error ? error.message : "ตรวจสอบข้อมูลผู้เรียนอีกครั้ง";
      setFormError(msg);
      toast.error(msg);
    } finally {
      setSaving(false);
    }
  }
  return (
    <>
        <Section
          id="students"
          title="สมาชิกและผู้เข้าสอบ"
          detail="ค้นหาบัญชี ดูสถานะ และจัดการการเข้าถึงของผู้เรียน"
          action={
            <Button disabled={!canCreate} title={!canCreate ? "คุณไม่มีสิทธิ์สร้างบัญชีผู้เรียน" : undefined} onClick={openCreate}>
              ＋ เพิ่มผู้เรียน
            </Button>
          }
        >
          <Panel>
            <WebBAdminTable
              rows={filteredStudents}
              allRowsForExport={students}
              getSearchText={(student) =>
                [student.id, student.name, student.email, student.school].join(
                  " ",
                )
              }
              ariaLabel="ตารางสมาชิกและผู้เข้าสอบ"
              searchPlaceholder="ค้นหาผู้เรียน"
              resetKey={`${studentQuery}:${studentGradeFilter}:${studentStatusFilter}:${studentEntitlementFilter}`}
              emptyMessage={
                  loadError || (loading ? "กำลังโหลดข้อมูลผู้เรียน…" : students.length || studentQuery.trim() || studentGradeFilter !== "ทุกระดับชั้น" || studentStatusFilter !== "ทุกสถานะ" || studentEntitlementFilter !== "ทุกสิทธิ์"
                  ? "ไม่พบผู้เรียนตามคำค้น"
                  : "ยังไม่มีบัญชีผู้เรียน")
              }
              serverPagination={serverPagination}
              hideSearch
              toolbar={
                <div className="grid min-w-0 grow basis-full grid-cols-1 gap-3 sm:grid-cols-2 xl:basis-0 xl:grid-cols-[minmax(0,1.45fr)_repeat(3,minmax(0,1fr))]">
                  <label className="grid min-w-0 gap-1 text-xs font-semibold">
                    ค้นหาผู้เรียน
                    <WebBAdminInput
                      value={studentQuery}
                      onChange={(event) => setStudentQuery(event.target.value)}
                      placeholder="ชื่อ อีเมล โรงเรียน หรือรหัสผู้เรียน"
                      aria-label="ค้นหาชื่อ อีเมล โรงเรียน หรือรหัสผู้เรียน"
                      className="w-full"
                    />
                  </label>
                  <label className="grid min-w-0 gap-1 text-xs font-semibold">
                    ระดับชั้น
                    <AdminSelect
                      value={studentGradeFilter}
                      onChange={setStudentGradeFilter}
                      options={[
                        { value: "ทุกระดับชั้น", label: "ทุกระดับชั้น" },
                        ...registrationEducationOptions.map((education) => ({
                          value: education,
                          label: education,
                        })),
                      ]}
                      ariaLabel="กรองระดับชั้นผู้เรียน"
                    />
                  </label>
                  <label className="grid min-w-0 gap-1 text-xs font-semibold">
                    สถานะบัญชี
                    <AdminSelect
                      value={studentStatusFilter}
                      onChange={setStudentStatusFilter}
                      options={[
                        "ทุกสถานะ",
                        "ใช้งาน",
                        "ระงับ",
                        "ลบข้อมูลแล้ว",
                      ].map((status) => ({ value: status, label: status }))}
                      ariaLabel="กรองสถานะบัญชีผู้เรียน"
                    />
                  </label>
                  <label className="grid min-w-0 gap-1 text-xs font-semibold">
                    สิทธิ์สอบ
                    <AdminSelect
                      value={studentEntitlementFilter}
                      onChange={setStudentEntitlementFilter}
                      options={[
                        "ทุกสิทธิ์",
                        "มีสิทธิ์สอบ",
                        "ไม่มีสิทธิ์สอบ",
                      ].map((status) => ({ value: status, label: status }))}
                      ariaLabel="กรองสิทธิ์สอบผู้เรียน"
                    />
                  </label>
                </div>
              }
            >
              {(pageStudents) => (
                <div role="region" aria-label="รายการสมาชิกและผู้เข้าสอบ" tabIndex={0} className="overflow-x-auto focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-indigo-500">
                  {loadError && <div role="alert" className="m-3 rounded border border-rose-200 bg-rose-50 p-3 text-rose-800">โหลดข้อมูลผู้เรียนไม่สำเร็จ: {loadError} {onReloadStudents && <button type="button" className="ml-2 underline" onClick={onReloadStudents}>ลองโหลดอีกครั้ง</button>}</div>}
                  <table className="w-full min-w-[800px] text-left">
                    <thead>
                      <tr>
                        {[
                          "รหัส / ผู้เรียน",
                          "อีเมล / โรงเรียน",
                          "ระดับ",
                          "สมัครเมื่อ",
                          "สิทธิ์สอบ",
                          "สถานะ",
                          "จัดการ",
                        ].map((h) => (
                          <th key={h} scope="col" className={th}>
                            {h}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {pageStudents.map((student) => (
                        <tr key={student.id} className="hover:bg-slate-50 focus-within:bg-slate-50">
                          <td className={`${td} [overflow-wrap:anywhere]`}>
                            <b className="text-slate-900">{student.name}</b>
                            <small className="mt-1 block font-mono text-xs text-slate-500">
                              {student.id}
                            </small>
                          </td>
                          <td className={`${td} [overflow-wrap:anywhere]`}>
                            {student.email}
                            <small className="mt-1 block text-xs text-slate-500">
                              {student.school}
                            </small>
                          </td>
                          <td className={td}>{student.grade}</td>
                          <td className={`${td} whitespace-nowrap`}>
                            {formatThaiDate(student.joined)}
                          </td>
                          <td className={`${td} whitespace-nowrap`}>{student.entitlements} ชุด</td>
                          <td className={`${td} whitespace-nowrap`}>
                            <Badge
                              tone={
                                student.status === "ใช้งาน" ? "green" : "red"
                              }
                            >
                              {student.status}
                            </Badge>
                          </td>
                          <td className={td}>
                            {(() => {
                              const studentHasActivity = student.hasActivity !== undefined
                                ? student.hasActivity
                                : hasTransactions
                                  ? hasTransactions(student)
                                  : student.entitlements > 0;
                              const isDeleted = student.status === "ลบข้อมูลแล้ว";
                              const isActive = student.status === "ใช้งาน";
                              return (
                                <div className="flex items-center gap-2 whitespace-nowrap">
                                  <Button
                                    variant="outline"
                                    onClick={() => onDetail(student)}
                                  >
                                    ดูข้อมูล
                                  </Button>
                                  <button
                                    type="button"
                                    role="switch"
                                    aria-checked={isActive}
                                    disabled={isDeleted}
                                    title={
                                      isDeleted
                                        ? "บัญชีถูกลบแล้ว"
                                        : isActive
                                          ? "คลิกเพื่อระงับการใช้งาน"
                                          : "คลิกเพื่อเปิดใช้งาน"
                                    }
                                    aria-label={
                                      isActive
                                        ? `ระงับบัญชี ${student.name}`
                                        : `เปิดใช้บัญชี ${student.name}`
                                    }
                                    onClick={() => onToggleStatus(student)}
                                    className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none focus:ring-2 focus:ring-violet-500 focus:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-40 ${
                                      isActive ? "bg-emerald-500" : "bg-slate-300"
                                    }`}
                                  >
                                    <span
                                      aria-hidden="true"
                                      className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow ring-0 transition duration-200 ease-in-out ${
                                        isActive ? "translate-x-5" : "translate-x-0"
                                      }`}
                                    />
                                  </button>
                                  <Button
                                    variant="outline"
                                    disabled={!canEdit || isDeleted}
                                    ariaLabel={`แก้ไขข้อมูล ${student.name}`}
                                    title={`แก้ไขข้อมูล ${student.name}`}
                                    onClick={() => openEdit(student)}
                                  >
                                    <LuPencil aria-hidden="true" className="size-4" />
                                  </Button>
                                  <Button
                                    variant="danger"
                                    disabled={studentHasActivity}
                                    ariaLabel={
                                      studentHasActivity
                                        ? "ไม่สามารถลบได้เนื่องจากมีประวัติการทำรายการแล้ว"
                                        : `ลบข้อมูล ${student.name}`
                                    }
                                    title={
                                      studentHasActivity
                                        ? "ไม่สามารถลบได้เนื่องจากมีประวัติการทำรายการแล้ว กรุณาใช้การระงับบัญชีแทน"
                                        : `ลบข้อมูล ${student.name}`
                                    }
                                    onClick={() => onDelete(student)}
                                  >
                                    <LuTrash2
                                      aria-hidden="true"
                                      className="size-4"
                                    />
                                  </Button>
                                </div>
                              );
                            })()}
                          </td>
                        </tr>
                      ))}
                      {filteredStudents.length === 0 && (
                        <tr>
                          <td
                            className={`${td} py-8 text-center text-slate-500`}
                            colSpan={7}
                          >
                            {students.length
                              ? "ไม่พบผู้เรียนตามคำค้น"
                              : "ยังไม่มีบัญชีผู้เรียน"}
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              )}
            </WebBAdminTable>
          </Panel>
        </Section>

        {formOpen && <div className="fixed inset-0 z-[9999] grid place-items-center bg-slate-950/70 p-4" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget && !saving) setFormOpen(false); }}>
          <section role="dialog" aria-modal="true" aria-labelledby="admin-student-form-title" className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl bg-white p-5 shadow-xl">
            <h2 id="admin-student-form-title" className="text-lg font-bold">{editing ? "แก้ไขข้อมูลผู้เรียน" : "เพิ่มผู้เรียน"}</h2>
            <div className="grid gap-3 sm:grid-cols-2 mt-5">
              <label className="grid gap-1 text-sm font-medium">
                ชื่อผู้ใช้ <span className="text-rose-500">*</span>
                <WebBAdminInput
                  aria-label="ชื่อผู้ใช้"
                  required
                  value={profile.username}
                  onChange={(e) => {
                    setProfile((c) => ({ ...c, username: e.target.value }));
                    if (fieldErrors.username) setFieldErrors((fe) => ({ ...fe, username: "" }));
                  }}
                  className={fieldErrors.username ? "!border-rose-500 ring-1 ring-rose-200" : ""}
                />
                {fieldErrors.username && <span className="text-xs text-rose-600">{fieldErrors.username}</span>}
              </label>

              <label className="grid gap-1 text-sm font-medium">
                เลขประจำตัวประชาชน 13 หลัก <span className="text-rose-500">*</span>
                <WebBAdminInput
                  aria-label="เลขประจำตัวประชาชน 13 หลัก"
                  required
                  inputMode="numeric"
                  value={profile.citizenId}
                  onChange={(e) => {
                    setProfile((c) => ({ ...c, citizenId: e.target.value.replace(/\D/g, "").slice(0, 13) }));
                    if (fieldErrors.citizenId) setFieldErrors((fe) => ({ ...fe, citizenId: "" }));
                  }}
                  className={fieldErrors.citizenId ? "!border-rose-500 ring-1 ring-rose-200" : ""}
                />
                {fieldErrors.citizenId && <span className="text-xs text-rose-600">{fieldErrors.citizenId}</span>}
              </label>

              <label className="grid gap-1 text-sm font-medium">
                ชื่อ <span className="text-rose-500">*</span>
                <WebBAdminInput
                  aria-label="ชื่อ"
                  required
                  value={profile.firstName}
                  onChange={(e) => {
                    setProfile((c) => ({ ...c, firstName: e.target.value.replace(/[^\p{L}\p{M} '\-]/gu, "") }));
                    if (fieldErrors.firstName) setFieldErrors((fe) => ({ ...fe, firstName: "" }));
                  }}
                  className={fieldErrors.firstName ? "!border-rose-500 ring-1 ring-rose-200" : ""}
                />
                {fieldErrors.firstName && <span className="text-xs text-rose-600">{fieldErrors.firstName}</span>}
              </label>

              <label className="grid gap-1 text-sm font-medium">
                นามสกุล <span className="text-rose-500">*</span>
                <WebBAdminInput
                  aria-label="นามสกุล"
                  required
                  value={profile.lastName}
                  onChange={(e) => {
                    setProfile((c) => ({ ...c, lastName: e.target.value.replace(/[^\p{L}\p{M} '\-]/gu, "") }));
                    if (fieldErrors.lastName) setFieldErrors((fe) => ({ ...fe, lastName: "" }));
                  }}
                  className={fieldErrors.lastName ? "!border-rose-500 ring-1 ring-rose-200" : ""}
                />
                {fieldErrors.lastName && <span className="text-xs text-rose-600">{fieldErrors.lastName}</span>}
              </label>

              <label className="grid gap-1 text-sm font-medium">
                อีเมล <span className="text-rose-500">*</span>
                <WebBAdminInput
                  aria-label="อีเมล"
                  type="email"
                  required
                  value={profile.email}
                  onChange={(e) => {
                    setProfile((c) => ({ ...c, email: e.target.value }));
                    if (fieldErrors.email) setFieldErrors((fe) => ({ ...fe, email: "" }));
                  }}
                  className={fieldErrors.email ? "!border-rose-500 ring-1 ring-rose-200" : ""}
                />
                {fieldErrors.email && <span className="text-xs text-rose-600">{fieldErrors.email}</span>}
              </label>

              <label className="grid gap-1 text-sm font-medium">
                เบอร์โทรศัพท์
                <WebBAdminInput
                  aria-label="เบอร์โทรศัพท์"
                  type="tel"
                  required
                  inputMode="numeric"
                  placeholder="เช่น 0812345678"
                  value={profile.phone}
                  onChange={(e) => {
                    setProfile((c) => ({ ...c, phone: e.target.value.replace(/\D/g, "").slice(0, 10) }));
                    if (fieldErrors.phone) setFieldErrors((fe) => ({ ...fe, phone: "" }));
                  }}
                  className={fieldErrors.phone ? "!border-rose-500 ring-1 ring-rose-200" : ""}
                />
                {fieldErrors.phone && <span className="text-xs text-rose-600">{fieldErrors.phone}</span>}
              </label>

              <label className="grid gap-1 text-sm font-medium">
                จังหวัด <span className="text-rose-500">*</span>
                <AdminSelect
                  ariaLabel="เลือกจังหวัด"
                  placeholder="พิมพ์ค้นหาจังหวัด..."
                  value={profile.province}
                  onChange={(province) => {
                    setProfile((c) => ({ ...c, province }));
                    if (fieldErrors.province) setFieldErrors((fe) => ({ ...fe, province: "" }));
                  }}
                  options={[{ value: "", label: "เลือกจังหวัด..." }, ...WEBB_PROVINCES]}
                />
                {fieldErrors.province && <span className="text-xs text-rose-600">{fieldErrors.province}</span>}
              </label>

              <label className="grid gap-1 text-sm font-medium">
                โรงเรียน
                <WebBAdminInput
                  aria-label="โรงเรียน"
                  placeholder="ชื่อโรงเรียน"
                  value={profile.school}
                  onChange={(e) => setProfile((c) => ({ ...c, school: e.target.value }))}
                />
              </label>

              <label className="grid gap-1 text-sm font-medium sm:col-span-2">
                ระดับการศึกษา <span className="text-rose-500">*</span>
                <AdminSelect
                  ariaLabel="ระดับการศึกษา"
                  value={profile.education}
                  onChange={(education) => {
                    setProfile((c) => ({ ...c, education }));
                    if (fieldErrors.education) setFieldErrors((fe) => ({ ...fe, education: "" }));
                  }}
                  options={[
                    { value: "", label: "เลือกระดับการศึกษา..." },
                    ...registrationEducationOptions.map((edu) => ({ value: edu, label: edu })),
                  ]}
                />
                {fieldErrors.education && <span className="text-xs text-rose-600">{fieldErrors.education}</span>}
              </label>

              {!editing && (
                <>
                  <label className="grid gap-1 text-sm font-medium">
                    รหัสผ่านเริ่มต้น (อย่างน้อย 8 ตัวอักษร) <span className="text-rose-500">*</span>
                    <WebBAdminInput
                      aria-label="รหัสผ่านเริ่มต้น"
                      type="password"
                      autoComplete="new-password"
                      required
                      minLength={8}
                      maxLength={128}
                      value={initialPassword}
                      onChange={(e) => {
                        setInitialPassword(e.target.value);
                        if (fieldErrors.initialPassword) setFieldErrors((fe) => ({ ...fe, initialPassword: "" }));
                      }}
                      className={fieldErrors.initialPassword ? "!border-rose-500 ring-1 ring-rose-200" : ""}
                    />
                    {fieldErrors.initialPassword && <span className="text-xs text-rose-600">{fieldErrors.initialPassword}</span>}
                  </label>

                  <label className="grid gap-1 text-sm font-medium">
                    ยืนยันรหัสผ่านเริ่มต้น <span className="text-rose-500">*</span>
                    <WebBAdminInput
                      aria-label="ยืนยันรหัสผ่านเริ่มต้น"
                      type="password"
                      autoComplete="new-password"
                      required
                      minLength={8}
                      maxLength={128}
                      value={passwordConfirmation}
                      onChange={(e) => {
                        setPasswordConfirmation(e.target.value);
                        if (fieldErrors.passwordConfirmation) setFieldErrors((fe) => ({ ...fe, passwordConfirmation: "" }));
                      }}
                      className={fieldErrors.passwordConfirmation ? "!border-rose-500 ring-1 ring-rose-200" : ""}
                    />
                    {fieldErrors.passwordConfirmation && <span className="text-xs text-rose-600">{fieldErrors.passwordConfirmation}</span>}
                  </label>
                </>
              )}
            </div>
            {formError && <p role="alert" className="mt-3 text-sm text-rose-700">{formError}</p>}
            <div className="mt-4 flex justify-end gap-2"><Button variant="outline" disabled={saving} onClick={() => setFormOpen(false)}>ยกเลิก</Button><Button disabled={saving} onClick={() => void saveProfile()}>{saving ? "กำลังบันทึก…" : editing ? "บันทึกการแก้ไข" : "เพิ่มผู้เรียน"}</Button></div>
          </section>
        </div>}
    </>
  );
}
