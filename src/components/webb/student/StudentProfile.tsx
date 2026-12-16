"use client";

import { useInputsChanged } from "@/hooks/use-inputs-changed";
import { useState, type FormEvent } from "react";
import { LuCamera, LuChevronDown, LuChevronUp, LuEye, LuEyeOff, LuRotateCcw } from "react-icons/lu";
import { readDemoAccount, saveDemoStudent } from "../demo-store";
import WebBProvinceSelect from "../WebBProvinceSelect";
import WebBSelect from "../WebBSelect";
import StudentAvatar from "./StudentAvatar";
import { saveStudentProfile } from "./mock-profile";
import { displayStudentCitizenId } from "./student-profile-display";
import { educationOptions, normalizeEducation } from "./student-view-model";
import type { StudentInfo } from "./student-types";
import { isLiveWebbApi } from "../webb-client-api";

export default function StudentProfile({
  student,
  onSave,
  onCancel,
  onPasswordSaved,
  onOpenAvatarModal,
  onResetAvatar,
}: {
  student: StudentInfo;
  onSave: (student: StudentInfo) => void;
  onCancel: () => void;
  onPasswordSaved: () => void;
  onOpenAvatarModal?: () => void;
  onResetAvatar?: () => void;
}) {
  const [personalOpen, setPersonalOpen] = useState(true);
  const [passwordOpen, setPasswordOpen] = useState(true);
  const [citizenIdMasked, setCitizenIdMasked] = useState(true);
  const [visiblePassword, setVisiblePassword] = useState<
    Record<string, boolean>
  >({});
  const [passwordError, setPasswordError] = useState("");
  const [passwordSaving, setPasswordSaving] = useState(false);
  const [firstName, setFirstName] = useState(() => student.firstName ?? student.name.split(" ")[0] ?? "");
  const [lastName, setLastName] = useState(() => student.lastName ?? student.name.split(" ").slice(1).join(" "));
  const [phone, setPhone] = useState(student.phone || "");
  const [email, setEmail] = useState(student.email || "");
  const [school, setSchool] = useState(student.school || "");
  const [province, setProvince] = useState(student.province || "");
  const [education, setEducation] = useState(() => normalizeEducation(student.grade || ""));

  if (useInputsChanged(student)) {
    const [fName, ...lParts] = (student.name || "").split(" ");
    setFirstName(student.firstName ?? fName ?? "");
    setLastName(student.lastName ?? lParts.join(" "));
    setPhone(student.phone || "");
    setEmail(student.email || "");
    setSchool(student.school || "");
    setProvince(student.province || "");
    setEducation(normalizeEducation(student.grade || ""));
  }

  function getDisplayCitizenId() {
    return displayStudentCitizenId(student.citizenId, citizenIdMasked);
  }

  async function savePersonal(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = Object.fromEntries(new FormData(form).entries());
    const targetFirstName = firstName.trim();
    const targetLastName = lastName.trim();
    const targetEmail = email.trim();
    const targetPhone = phone.trim();
    const targetProvince = province.trim();
    const targetSchool = school.trim();
    const targetEducation = education.trim();

    if (isLiveWebbApi()) {
      try {
        const response = await fetch("/api/webb/student/profile", {
          method: "PATCH",
          credentials: "same-origin",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            firstName: targetFirstName,
            lastName: targetLastName,
            email: targetEmail,
            phone: targetPhone,
            province: targetProvince,
            school: targetSchool,
            education: targetEducation,
          }),
        });
        const resData = await response.json().catch(() => null);
        if (!response.ok || !resData?.ok) {
          window.alert(resData?.error || "ไม่สามารถบันทึกข้อมูลส่วนตัวได้ กรุณาลองใหม่อีกครั้ง");
          return;
        }
        const updated = resData.data;
        const saved: StudentInfo = {
          ...student,
          name: updated.displayName || [updated.firstName, updated.lastName].filter(Boolean).join(" "),
          firstName: updated.firstName,
          lastName: updated.lastName,
          phone: updated.phone || "",
          email: updated.email,
          province: updated.province || "",
          school: updated.school || "",
          grade: updated.education || "",
          avatarUrl: updated.avatar || student.avatarUrl,
        };
        setProvince(saved.province);
        setEducation(normalizeEducation(saved.grade));
        onSave(saved);
        window.alert("บันทึกข้อมูลส่วนตัวเรียบร้อยแล้ว");
        return;
      } catch {
        window.alert("เกิดข้อผิดพลาดในการบันทึกข้อมูล กรุณาลองใหม่อีกครั้ง");
        return;
      }
    }
    const saved: StudentInfo = {
      ...student,
      name: [targetFirstName, targetLastName].filter(Boolean).join(" "),
      citizenId: String(data.citizenId || student.citizenId),
      phone: targetPhone,
      email: targetEmail,
      province: targetProvince,
      school: targetSchool,
      grade: targetEducation,
    };
    saveStudentProfile(data, saved, readDemoAccount());
    const updatedAccount = readDemoAccount();
    try { if (updatedAccount) await saveDemoStudent(updatedAccount); }
    catch { window.alert("ไม่สามารถบันทึกข้อมูลผู้เรียนได้ กรุณาลองอีกครั้ง"); return; }
    onSave(saved);
  }

  async function savePassword(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const currentPassword = String(data.get("currentPassword") ?? "");
    const newPassword = String(data.get("newPassword") ?? "");
    const confirmPassword = String(data.get("confirmPassword") ?? "");
    if (newPassword !== confirmPassword) {
      setPasswordError("รหัสผ่านใหม่และยืนยันรหัสผ่านไม่ตรงกัน");
      return;
    }
    if (isLiveWebbApi()) {
      const form = event.currentTarget;
      setPasswordSaving(true);
      setPasswordError("");
      try {
        const response = await fetch("/api/webb/auth/student/password", {
          method: "PATCH", credentials: "same-origin",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ currentPassword, newPassword }),
        });
        const result = await response.json();
        if (!response.ok || !result.ok) throw new Error(result.error || "เปลี่ยนรหัสผ่านไม่สำเร็จ");
        form.reset();
        onPasswordSaved();
      } catch (error) {
        setPasswordError(error instanceof Error ? error.message : "เปลี่ยนรหัสผ่านไม่สำเร็จ");
      } finally { setPasswordSaving(false); }
      return;
    }
    setPasswordError("");
    event.currentTarget.reset();
    onPasswordSaved();
  }

  function passwordField(name: string, label: string, note?: string) {
    const visible = visiblePassword[name] ?? false;
    return (
      <label className="wb-profile-password-field">
        {label}
        <div className="wb-profile-input-wrapper">
          <input
            name={name}
            type={visible ? "text" : "password"}
            placeholder={label}
            minLength={name === "currentPassword" ? undefined : 8}
            required
          />
          <button
            type="button"
            className="wb-profile-input-toggle-btn"
            aria-label={visible ? "ซ่อนรหัสผ่าน" : "แสดงรหัสผ่าน"}
            onClick={() =>
              setVisiblePassword((current) => ({
                ...current,
                [name]: !visible,
              }))
            }
          >
            {visible ? (
              <LuEye aria-hidden="true" />
            ) : (
              <LuEyeOff aria-hidden="true" />
            )}
          </button>
        </div>
        {note && <small>{note}</small>}
      </label>
    );
  }

  return (
    <div className="wb-dashboard-view wb-personal-profile">
      <form
        className="wb-dashboard-card wb-profile-form"
        onSubmit={savePersonal}
      >
        <button
          type="button"
          className="wb-profile-section-heading"
          aria-expanded={personalOpen}
          onClick={() => setPersonalOpen((open) => !open)}
        >
          <span className="wb-profile-heading-title">
            <span className="wb-profile-heading-bar" />
            ข้อมูลส่วนตัว
          </span>
          <span className="wb-profile-collapse-circle" aria-hidden="true">
            {personalOpen ? <LuChevronUp /> : <LuChevronDown />}
          </span>
        </button>
        {personalOpen && (
          <>
            <div className="wb-profile-avatar-edit-card">
              <div
                className="wb-profile-avatar-preview-wrap"
                onClick={onOpenAvatarModal}
                title="คลิกเพื่อแก้ไขรูปโปรไฟล์"
              >
                <StudentAvatar
                  large
                  withCamera
                  avatarUrl={student.avatarUrl}
                  onCameraClick={onOpenAvatarModal}
                />
              </div>
              <div className="wb-profile-avatar-info">
                <div className="wb-profile-avatar-title-row">
                  <b>รูปโปรไฟล์</b>
                  {student.avatarUrl ? (
                    <span className="wb-profile-avatar-badge is-custom">
                      รูปภาพที่ตั้งค่าไว้
                    </span>
                  ) : (
                    <span className="wb-profile-avatar-badge is-default">
                      รูปเริ่มต้น
                    </span>
                  )}
                </div>
                <p>
                  คลิกที่รูปหรือกดปุ่มเพื่ออัปโหลดรูปภาพใหม่
                  หรือเลือกรูปตัวอย่าง
                </p>
                <div className="wb-profile-avatar-btn-group">
                  <button
                    type="button"
                    className="wb-profile-avatar-upload-btn"
                    onClick={onOpenAvatarModal}
                  >
                    <LuCamera aria-hidden="true" /> เปลี่ยนรูปโปรไฟล์
                  </button>
                  {student.avatarUrl && (
                    <button
                      type="button"
                      className="wb-profile-avatar-reset-btn"
                      onClick={onResetAvatar}
                    >
                      <LuRotateCcw aria-hidden="true" /> คืนค่ารูปเริ่มต้น
                    </button>
                  )}
                </div>
              </div>
            </div>

            <div className="wb-profile-fields">
              <label>
                ชื่อผู้ใช้งาน
                <input
                  value={isLiveWebbApi() ? student.name : readDemoAccount()?.username ?? student.name}
                  readOnly
                  className="wb-profile-input-readonly"
                />
              </label>
              <label>
                บัตรประชาชน
                <div className="wb-profile-input-wrapper">
                  <input
                    name="citizenId"
                    value={getDisplayCitizenId()}
                    readOnly
                    className="wb-profile-input-readonly"
                  />
                  <button
                    type="button"
                    className="wb-profile-input-toggle-btn"
                    aria-label={
                      citizenIdMasked
                        ? "แสดงเลขบัตรประชาชน"
                        : "ซ่อนเลขบัตรประชาชน"
                    }
                    onClick={() => setCitizenIdMasked((masked) => !masked)}
                  >
                    {citizenIdMasked ? (
                      <LuEyeOff aria-hidden="true" />
                    ) : (
                      <LuEye aria-hidden="true" />
                    )}
                  </button>
                </div>
              </label>
              <label>
                ชื่อ
                <input
                  name="firstName"
                  value={firstName}
                  onChange={(e) => setFirstName(e.target.value)}
                  required
                />
              </label>
              <label>
                นามสกุล
                <input
                  name="lastName"
                  value={lastName}
                  onChange={(e) => setLastName(e.target.value)}
                  required
                />
              </label>
              <label>
                เบอร์โทรศัพท์
                <input
                  name="phone"
                  type="tel"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  required
                />
              </label>
              <label>
                อีเมล
                <input
                  name="email"
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  required
                />
              </label>
              <label>
                จังหวัด
                <WebBProvinceSelect
                  inputId="webb-profile-province"
                  name="province"
                  value={province}
                  defaultValue={student.province}
                  onChange={setProvince}
                />
              </label>
              <label>
                โรงเรียน
                <input
                  name="school"
                  value={school}
                  onChange={(e) => setSchool(e.target.value)}
                  placeholder="พิมพ์ชื่อโรงเรียน"
                  required
                />
              </label>
              <label>
                ระดับการศึกษา
                <WebBSelect
                  inputId="webb-profile-education"
                  name="education"
                  value={education}
                  defaultValue={normalizeEducation(student.grade)}
                  onChange={setEducation}
                  options={educationOptions.map((edu) => ({ value: edu, label: edu }))}
                  placeholder="เลือกระดับการศึกษา..."
                />
              </label>
            </div>
            <div className="wb-profile-form-actions">
              <button
                type="button"
                className="wb-profile-cancel"
                onClick={onCancel}
              >
                ยกเลิก
              </button>
              <button type="submit" className="wb-profile-save">
                บันทึกแก้ไข
              </button>
            </div>
          </>
        )}
      </form>

      <form
        className="wb-dashboard-card wb-profile-password"
        onSubmit={savePassword}
      >
        <div className="wb-profile-password-header">
          <div className="wb-profile-password-heading-group">
            <h2 className="wb-profile-password-title">
              <span className="wb-profile-heading-bar" />
              เปลี่ยนรหัสผ่าน
            </h2>
            <p className="wb-profile-password-desc">
              เพิ่มความปลอดภัยให้บัญชีของคุณด้วยการเปลี่ยนรหัสผ่านอยู่เสมอ
            </p>
          </div>
          <button
            type="button"
            className="wb-profile-collapse-circle"
            aria-label={
              passwordOpen
                ? "ย่อส่วนเปลี่ยนรหัสผ่าน"
                : "ขยายส่วนเปลี่ยนรหัสผ่าน"
            }
            aria-expanded={passwordOpen}
            onClick={() => setPasswordOpen((open) => !open)}
          >
            {passwordOpen ? (
              <LuChevronUp aria-hidden="true" />
            ) : (
              <LuChevronDown aria-hidden="true" />
            )}
          </button>
        </div>
        {passwordOpen && (
          <div className="wb-profile-password-body">
            <div className="wb-profile-password-fields">
              {passwordField("currentPassword", "รหัสผ่านปัจจุบัน")}
              {passwordField(
                "newPassword",
                "รหัสผ่านใหม่",
                "รหัสผ่านใหม่(อักขระ 8-20 ตัว รวมทั้งตัวเลขอย่างน้อย 1 ตัว, ตัวอักษร 1 ตัว และสัญลักษณ์พิเศษ 1 ตัว)",
              )}
              {passwordField("confirmPassword", "ยืนยันรหัสผ่าน")}
            </div>
            {passwordError && (
              <p className="wb-profile-error" role="alert">
                {passwordError}
              </p>
            )}
            <div className="wb-profile-form-actions">
              <button
                type="button"
                className="wb-profile-cancel"
                onClick={onCancel}
              >
                ยกเลิก
              </button>
              <button type="submit" className="wb-profile-save" disabled={passwordSaving}>
                บันทึกแก้ไข
              </button>
            </div>
          </div>
        )}
      </form>
    </div>
  );
}

