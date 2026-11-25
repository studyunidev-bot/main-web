"use client";

import { isStudentSignedIn, setStudentSignedIn } from "./student/mock-session";
import { newMockId } from "./student/canonical-identity";

import Link from "next/link";
import { useEffect, useRef, useState, type FormEvent, type UIEvent } from "react";
import { WebBBrand } from "./PublicShell";
import WebBSubjectPurchaseFlow from "./WebBSubjectPurchaseFlow";
import WebBProvinceSelect from "./WebBProvinceSelect";
import WebBSelect from "./WebBSelect";
import { loadRegistrationDraft, saveRegistrationDraft, saveIntendedSubject } from "./student/mock-registration";
import { parseRegistrationStep } from "./student/registration-route-model";
import { fetchWebbStudentSession, isLiveWebbApi } from "./webb-client-api";
import WebBPolicyDocuments from "./WebBPolicyDocuments";
import {
  addDemoEmail,
  DEMO_ACCOUNT_KEY,
  DEMO_AUTH_KEY,
  DEMO_PROFILE_KEY,
  readDemoAccount,
  saveDemoStudent,
  type DemoStudentProfile,
  safeWrite,
} from "./demo-store";

type Registration = DemoStudentProfile & { confirmPassword: string };
const educationOptions = [
  "มัธยมศึกษาปีที่ 4",
  "มัธยมศึกษาปีที่ 5",
  "มัธยมศึกษาปีที่ 6",
  "มัธยมศึกษาตอนต้น",
  "เด็กซิ่ว",
  "อื่นๆ (ผู้ปกครอง, คุณครู)",
];
const emptyRegistration: Registration = {
  username: "", password: "", confirmPassword: "", citizenId: "", firstName: "", lastName: "",
  phone: "", email: "", province: "", school: "", education: "",
};
const duplicateRegistrationNotice = "ชื่อผู้ใช้หรืออีเมลนี้มีบัญชีแล้ว กรุณาเข้าสู่ระบบ หรือใช้ข้อมูลบัญชีอื่น";
const validUsername = /^[a-zA-Z0-9._-]{3,40}$/;

function accountErrors(registration: Registration) {
  const passwordLength = registration.password?.length ?? 0;
  return {
    username: !registration.username.trim()
      ? "กรุณากรอกชื่อผู้ใช้"
      : !validUsername.test(registration.username.trim())
        ? "ชื่อผู้ใช้ต้องมี 3–40 ตัวอักษร ใช้ภาษาอังกฤษ ตัวเลข จุด ขีดล่าง หรือขีดกลาง"
        : "",
    citizenId: registration.citizenId.length === 13 ? "" : "เลขบัตรประชาชนต้องมี 13 หลัก",
    password: passwordLength < 8
      ? "รหัสผ่านต้องมีอย่างน้อย 8 ตัวอักษร"
      : passwordLength > 128 ? "รหัสผ่านต้องมีไม่เกิน 128 ตัวอักษร" : "",
    confirmPassword: !registration.confirmPassword
      ? "กรุณายืนยันรหัสผ่าน"
      : registration.password !== registration.confirmPassword ? "รหัสผ่านและยืนยันรหัสผ่านไม่ตรงกัน" : "",
  };
}

function fieldErrorId(key: keyof Registration) {
  return `webb-registration-${key}-error`;
}

function fieldErrorProps(key: keyof Registration, error: string) {
  return {
    "aria-invalid": error ? true as const : undefined,
    "aria-describedby": error ? fieldErrorId(key) : undefined,
  };
}

function FieldError({ field, message }: { field: keyof Registration; message: string }) {
  return message ? <span className="wb-field-error" id={fieldErrorId(field)} aria-live="polite">{message}</span> : null;
}

export default function WebBRegistrationFlow({ initialStep = 1 }: { initialStep?: number }) {
  const initialFlowStep = initialStep >= 3 ? 3 : initialStep === 2 ? 2 : 1;
  const [step, setStep] = useState(initialFlowStep);
  const stepRef = useRef(step);
  stepRef.current = step;
  const [progressPercent, setProgressPercent] = useState(initialFlowStep * 25);
  const [registration, setRegistration] = useState(emptyRegistration);
  const registrationRef = useRef(registration);
  registrationRef.current = registration;
  const [notice, setNotice] = useState("");
  const [accountAttempted, setAccountAttempted] = useState(false);
  const [usernameError, setUsernameError] = useState("");
  const [touchedProfile, setTouchedProfile] = useState<Partial<Record<keyof Registration, boolean>>>({});
  const [profileEmailMismatch, setProfileEmailMismatch] = useState(false);
  const [checkingRegistration, setCheckingRegistration] = useState(false);
  const [submittingRegistration, setSubmittingRegistration] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [termsOpen, setTermsOpen] = useState(false);
  const [termsRead, setTermsRead] = useState(false);
  const [policyContentReady, setPolicyContentReady] = useState(false);
  const [termsAccepted, setTermsAccepted] = useState(false);
  const [isSuccessScreen, setIsSuccessScreen] = useState(false);
  const [registeredStudent, setRegisteredStudent] = useState(false);
  const [authChecked, setAuthChecked] = useState(false);
  const profileFormRef = useRef<HTMLFormElement>(null);
  const [profileFormValid, setProfileFormValid] = useState(false);
  const existingAccount = isLiveWebbApi() ? null : readDemoAccount();
  const accountFieldErrors = accountErrors(registration);
  const accountFieldsValid = Object.values(accountFieldErrors).every((error) => !error);
  const accountError = (key: keyof typeof accountFieldErrors) =>
    (key === "username" ? usernameError : "") || (accountAttempted ? accountFieldErrors[key] : "");
  const profileErrors = {
    firstName: touchedProfile.firstName && !registration.firstName.trim() ? "กรุณากรอกชื่อ" : "",
    lastName: touchedProfile.lastName && !registration.lastName.trim() ? "กรุณากรอกนามสกุล" : "",
    phone: (touchedProfile.phone || registration.phone.length > 0) && registration.phone.length !== 10
      ? "เบอร์โทรศัพท์ต้องเป็นตัวเลข 10 หลัก" : "",
    email: touchedProfile.email
      ? !registration.email ? "กรุณากรอกอีเมล" : profileEmailMismatch ? "รูปแบบอีเมลไม่ถูกต้อง" : ""
      : "",
    province: touchedProfile.province && !registration.province ? "กรุณาเลือกจังหวัด" : "",
    school: touchedProfile.school && !registration.school.trim() ? "กรุณากรอกโรงเรียน" : "",
    education: touchedProfile.education && !registration.education ? "กรุณาเลือกระดับการศึกษา" : "",
  };
  const hasDuplicateCredentials = !!existingAccount && (
    (!!registration.username.trim() && existingAccount.username.toLowerCase() === registration.username.trim().toLowerCase()) ||
    (!!registration.email.trim() && existingAccount.email.toLowerCase() === registration.email.trim().toLowerCase())
  );

  useEffect(() => {
    if (isLiveWebbApi()) {
      let active = true;
      fetchWebbStudentSession()
        .then((response) => { if (active && response.ok) window.location.replace("/webb/student?view=overview"); else if (active) setAuthChecked(true); })
        .catch(() => { if (active) setAuthChecked(true); });
      return () => { active = false; };
    }
    if (isStudentSignedIn()) {
      window.location.replace("/webb/student?view=overview");
      return;
    }
    setAuthChecked(true);
  }, []);

  useEffect(() => {
    if (isLiveWebbApi()) return;
    const saved = loadRegistrationDraft<Registration>();
    if (saved) setRegistration({ ...emptyRegistration, ...saved });
  }, []);

  useEffect(() => {
    setProfileFormValid(step === 2 && (profileFormRef.current?.checkValidity() ?? false));
  }, [registration, step]);

  useEffect(() => {
    if (!termsOpen) return;
    const onEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") setTermsOpen(false);
    };
    window.addEventListener("keydown", onEscape);
    return () => window.removeEventListener("keydown", onEscape);
  }, [termsOpen]);

  useEffect(() => {
    if (typeof window !== "undefined") {
      const params = new URLSearchParams(window.location.search);
      const subject = params.get("subject");
      const set = params.get("set");
      if (subject) {
        saveIntendedSubject(subject, set || "A");
      }
    }
  }, []);

  useEffect(() => {
    const syncStepFromUrl = () => {
      const value = parseRegistrationStep(window.location.search);
      if (value === null) return;
      setStep(value);
      setProgressPercent(Math.min(value, 3) * 25);
    };
    window.addEventListener("popstate", syncStepFromUrl);
    return () => window.removeEventListener("popstate", syncStepFromUrl);
  }, []);

  function update<K extends keyof Registration>(key: K, value: Registration[K]) {
    setNotice("");
    if (key === "username") setUsernameError("");
    setTermsRead(false);
    setTermsAccepted(false);
    setRegistration((current) => {
      const next = { ...current, [key]: value };
      if (!isLiveWebbApi()) saveRegistrationDraft(next);
      return next;
    });
  }

  function goTo(nextStep: number) {
    setNotice("");
    setStep(nextStep);
    setProgressPercent(Math.min(nextStep, 3) * 25);
    if (nextStep <= 5) {
      if (typeof window !== "undefined") {
        const params = new URLSearchParams(window.location.search);
        params.set("step", String(nextStep));
        const href = `/webb/register?${params.toString()}`;
        if (`${window.location.pathname}${window.location.search}` !== href) window.history.pushState(null, "", href);
      }
    }
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  async function submitAccount(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (checkingRegistration) return;
    setAccountAttempted(true);
    setNotice("");
    setUsernameError("");
    if (!accountFieldsValid) return;
    if (existingAccount && existingAccount.username.toLowerCase() === registration.username.trim().toLowerCase()) {
      setUsernameError("ชื่อผู้ใช้นี้มีบัญชีแล้ว กรุณาเข้าสู่ระบบ หรือใช้ชื่อผู้ใช้อื่น");
      return;
    }
    if (isLiveWebbApi()) {
      const snapshot = JSON.stringify(registration);
      setCheckingRegistration(true);
      setNotice("");
      try {
        const response = await fetch("/api/webb/auth/student/register/validate-username", {
          method: "POST", credentials: "same-origin", headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ username: registration.username }),
        });
        const result = await response.json().catch(() => null);
        if (stepRef.current !== 1) return;
        if (JSON.stringify(registrationRef.current) !== snapshot) {
          setNotice("ข้อมูลเปลี่ยนระหว่างตรวจสอบ กรุณากดถัดไปอีกครั้ง");
          return;
        }
        if (response.status === 400 || response.status === 409) {
          setUsernameError(result?.error || "กรุณาตรวจสอบชื่อผู้ใช้");
          return;
        }
        if (!response.ok || !result?.ok) {
          setNotice(result?.error || "ไม่สามารถตรวจสอบชื่อผู้ใช้ได้ กรุณาลองอีกครั้ง");
          return;
        }
      } catch {
        if (stepRef.current === 1) setNotice("ไม่สามารถตรวจสอบชื่อผู้ใช้ได้ กรุณาลองอีกครั้ง");
        return;
      } finally {
        setCheckingRegistration(false);
      }
    }
    goTo(2);
  }

  function touchProfile(key: keyof typeof profileErrors) {
    setTouchedProfile((current) => current[key] ? current : { ...current, [key]: true });
  }

  function profileFieldProps(key: keyof typeof profileErrors) {
    return { ...fieldErrorProps(key, profileErrors[key]), onBlur: () => touchProfile(key) };
  }

  async function submitProfile(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (checkingRegistration) return;
    setNotice("");
    if (!registration.firstName.trim() || !registration.lastName.trim()) {
      setTouchedProfile((current) => ({ ...current, firstName: true, lastName: true }));
      return;
    }
    if (!registration.school.trim()) {
      touchProfile("school");
      return;
    }
    if (hasDuplicateCredentials) {
      setNotice(duplicateRegistrationNotice);
      return;
    }
    if (isLiveWebbApi()) {
      const snapshot = JSON.stringify(registration);
      setCheckingRegistration(true);
      try {
        const response = await fetch("/api/webb/auth/student/register/validate", {
          method: "POST", credentials: "same-origin", headers: { "Content-Type": "application/json" },
          body: snapshot,
        });
        const result = await response.json().catch(() => null);
        if (stepRef.current !== 2) return;
        if (JSON.stringify(registrationRef.current) !== snapshot) {
          setNotice("ข้อมูลเปลี่ยนระหว่างตรวจสอบ กรุณากดถัดไปอีกครั้ง");
          return;
        }
        if (!response.ok) {
          setNotice(result?.error || "ไม่สามารถตรวจสอบข้อมูลได้ กรุณาลองอีกครั้ง");
          return;
        }
      } catch {
        setNotice("ไม่สามารถตรวจสอบข้อมูลได้ กรุณาลองอีกครั้ง");
        return;
      } finally {
        setCheckingRegistration(false);
      }
    }
    setTermsRead(false);
    setPolicyContentReady(false);
    setTermsAccepted(false);
    setTermsOpen(true);
  }

  async function confirmRegistration() {
    if (!termsRead || !termsAccepted || submittingRegistration) return;
    if (isLiveWebbApi()) {
      setSubmittingRegistration(true);
      setNotice("");
      try {
        const response = await fetch("/api/webb/auth/student/register", {
          method: "POST", credentials: "same-origin", headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            username: registration.username, password: registration.password, citizenId: registration.citizenId,
            firstName: registration.firstName, lastName: registration.lastName, email: registration.email,
            phone: registration.phone, province: registration.province, school: registration.school,
            education: registration.education, termsAccepted: true,
          }),
        });
        const result = await response.json().catch(() => null);
        if (!response.ok) { setNotice(result?.error || (response.status === 409 ? duplicateRegistrationNotice : "ไม่สามารถบันทึกบัญชีได้ กรุณาลองอีกครั้ง")); return; }
        setTermsOpen(false);
        setRegisteredStudent(true);
        setIsSuccessScreen(true);
        return;
      } catch { setNotice("ไม่สามารถบันทึกบัญชีได้ กรุณาลองอีกครั้ง"); return; }
      finally { setSubmittingRegistration(false); }
    }
    const existing = readDemoAccount();
    if (existing && (existing.username.toLowerCase() === registration.username.trim().toLowerCase() || existing.email.toLowerCase() === registration.email.trim().toLowerCase())) {
      setTermsOpen(false);
      setNotice(duplicateRegistrationNotice);
      return;
    }
    const profile: DemoStudentProfile = {
      id: `webb-student:${newMockId()}`,
      username: registration.username,
      password: registration.password,
      citizenId: registration.citizenId,
      firstName: registration.firstName,
      lastName: registration.lastName,
      phone: registration.phone,
      email: registration.email,
      province: registration.province,
      school: registration.school,
      education: registration.education,
    };
    try { await saveDemoStudent(profile); }
    catch { setNotice("ไม่สามารถบันทึกบัญชีได้ กรุณาลองอีกครั้ง"); setTermsOpen(false); return; }
    safeWrite(DEMO_ACCOUNT_KEY, profile);
    safeWrite(DEMO_PROFILE_KEY, profile);
    setStudentSignedIn(true);
    window.dispatchEvent(new Event("webb-demo-auth-updated"));
    saveRegistrationDraft(registration);
    addDemoEmail(profile.email, "สมัครสมาชิก Study Unith สำเร็จ", `ยินดีต้อนรับ ${profile.firstName} ${profile.lastName} · บัญชีผู้ใช้ ${profile.username} พร้อมใช้งานแล้ว (อีเมลนี้เป็นการจำลอง)`);
    setTermsOpen(false);
    setIsSuccessScreen(true);
  }

  function onTermsScroll(event: UIEvent<HTMLDivElement>) {
    if (!policyContentReady) return;
    const target = event.target as HTMLDivElement;
    const atBottom = target.scrollHeight > target.clientHeight &&
      Math.ceil(target.scrollTop + target.clientHeight) >= target.scrollHeight;
    setTermsRead(atBottom);
    if (!atBottom) setTermsAccepted(false);
  }

  if (!authChecked) return <main className="wb-registration-page" aria-busy="true" />;

  return (
    <div className="webb-site wb-shell wb-registration-page">
      {isSuccessScreen ? (
        <main className="wb-registration-success">
          <WebBBrand studentLoggedIn={isLiveWebbApi() ? registeredStudent : undefined} />
          <section className="wb-success-card">
            <span className="wb-success-check" aria-hidden="true">✓</span>
            <h1>สมัครสมาชิกสำเร็จ</h1>
            <p>{isLiveWebbApi() ? "บัญชีของคุณพร้อมใช้งานแล้ว" : <>บัญชีของคุณพร้อมใช้งานแล้ว ระบบจำลองส่งอีเมลยืนยันไปที่ <b>{registration.email}</b></>}</p>
            <div className="wb-success-summary">
              <span>ชื่อผู้ใช้ <b>{registration.username}</b></span>
              <span>ผู้สมัคร <b>{registration.firstName} {registration.lastName}</b></span>
              <span>การแจ้งเตือน <b>{isLiveWebbApi() ? "สมัครสมาชิกสำเร็จ" : "สมัครสมาชิกสำเร็จ · Demo"}</b></span>
            </div>
            <div className="wb-success-actions">
              <Link href="/webb">กลับสู่หน้าหลัก</Link>
              <button
                type="button"
                className="wb-pill-button wb-pill-yellow"
                onClick={() => {
                  setIsSuccessScreen(false);
                  goTo(3);
                }}
              >
                เลือกซื้อข้อสอบ
              </button>
            </div>
          </section>
        </main>
      ) : (
        <>
          <header className="wb-registration-header">
            <WebBBrand studentLoggedIn={isLiveWebbApi() ? registeredStudent : undefined} />
            <nav aria-label="เมนูสมัครสมาชิก">
              <Link href="/webb">กลับสู่หน้าหลัก</Link>
              <Link className="wb-pill-button wb-pill-outline" href="/webb/login">เข้าสู่ระบบ</Link>
            </nav>
            <Link className="wb-registration-close" href="/webb" aria-label="กลับหน้าหลัก">×</Link>
            <div className="wb-registration-progress" aria-hidden="true">
              <span style={{ width: `${progressPercent}%` }} />
            </div>
          </header>

          <main className={`wb-registration-main is-step-${step}`}>
            {step <= 2 && (
              <>
                <span className="wb-registration-icon" aria-hidden="true">
                  {step === 1 ? "♙" : "✍"}
                </span>
                <h1>{step === 1 ? "สร้างบัญชีผู้เรียน" : "กรอกข้อมูลผู้สมัคร"}</h1>
                <p className="wb-registration-lead">
                  {step === 1
                    ? "สร้างบัญชีไว้เลือกซื้อชุดข้อสอบและจัดการสิทธิ์สอบ"
                    : "ข้อมูลชุดนี้จะถูกบันทึกตามวันที่ซื้อข้อสอบแต่ละรายการ"}
                </p>
              </>
            )}

            {step === 1 && (
              <form className="wb-registration-form wb-account-step" onSubmit={submitAccount} noValidate>
                <label>
                  ชื่อผู้ใช้
                  <input
                    value={registration.username}
                    onChange={(e) => update("username", e.target.value)}
                    placeholder="ตั้งชื่อผู้ใช้"
                    autoComplete="username"
                    {...fieldErrorProps("username", accountError("username"))}
                    required
                  />
                  <FieldError field="username" message={accountError("username")} />
                </label>
                <label>
                  เลขบัตรประชาชน
                  <input
                    value={registration.citizenId}
                    onChange={(e) =>
                      update("citizenId", e.target.value.replace(/\D/g, "").slice(0, 13))
                    }
                    placeholder="เลขบัตรประชาชน 13 หลัก"
                    inputMode="numeric"
                    minLength={13}
                    maxLength={13}
                    {...fieldErrorProps("citizenId", accountError("citizenId"))}
                    required
                  />
                  <FieldError field="citizenId" message={accountError("citizenId")} />
                </label>
                <label>
                  ตั้งค่ารหัสผ่าน
                  <span className="wb-registration-password">
                    <input
                      type={showPassword ? "text" : "password"}
                      value={registration.password}
                      onChange={(e) => update("password", e.target.value)}
                      placeholder="อย่างน้อย 8 ตัวอักษร"
                      autoComplete="new-password"
                      minLength={8}
                      maxLength={128}
                      {...fieldErrorProps("password", accountError("password"))}
                      required
                    />
                    <button type="button" onClick={() => setShowPassword((v) => !v)}>
                      {showPassword ? "ซ่อน" : "แสดง"}
                    </button>
                  </span>
                  <FieldError field="password" message={accountError("password")} />
                </label>
                <label>
                  ยืนยันรหัสผ่าน
                  <span className="wb-registration-password">
                    <input
                      type={showConfirmPassword ? "text" : "password"}
                      value={registration.confirmPassword}
                      onChange={(e) => update("confirmPassword", e.target.value)}
                      placeholder="กรอกรหัสผ่านอีกครั้ง"
                      autoComplete="new-password"
                      minLength={8}
                      maxLength={128}
                      {...fieldErrorProps("confirmPassword", accountError("confirmPassword"))}
                      required
                    />
                    <button type="button" onClick={() => setShowConfirmPassword((v) => !v)}>
                      {showConfirmPassword ? "ซ่อน" : "แสดง"}
                    </button>
                  </span>
                  <FieldError field="confirmPassword" message={accountError("confirmPassword")} />
                </label>
                <div className="wb-registration-actions">
                  <button className="wb-registration-next" type="submit" disabled={checkingRegistration}>
                    ถัดไป
                  </button>
                </div>
                {notice && (
                  <p className="wb-registration-notice wb-form-error" role="alert">
                    {notice}
                  </p>
                )}
              </form>
            )}

            {step === 2 && (
              <form
                ref={profileFormRef}
                className="wb-registration-form wb-profile-step"
                onChange={(event) => setProfileFormValid(event.currentTarget.checkValidity())}
                onSubmit={submitProfile}
              >
                <label>
                  ชื่อ
                  <input
                    value={registration.firstName}
                    onChange={(e) => update("firstName", e.target.value)}
                    placeholder="ชื่อ"
                    autoComplete="given-name"
                    maxLength={100}
                    {...profileFieldProps("firstName")}
                    required
                  />
                  <FieldError field="firstName" message={profileErrors.firstName} />
                </label>
                <label>
                  นามสกุล
                  <input
                    value={registration.lastName}
                    onChange={(e) => update("lastName", e.target.value)}
                    placeholder="นามสกุล"
                    autoComplete="family-name"
                    maxLength={100}
                    {...profileFieldProps("lastName")}
                    required
                  />
                  <FieldError field="lastName" message={profileErrors.lastName} />
                </label>
                <label>
                  เบอร์โทรศัพท์
                  <input
                    value={registration.phone}
                    onChange={(e) => update("phone", e.target.value.replace(/\D/g, "").slice(0, 10))}
                    placeholder="เบอร์โทรศัพท์"
                    type="tel"
                    inputMode="numeric"
                    pattern="[0-9]{10}"
                    maxLength={10}
                    autoComplete="tel"
                    {...profileFieldProps("phone")}
                    required
                  />
                  <FieldError field="phone" message={profileErrors.phone} />
                </label>
                <label>
                  อีเมล
                  <input
                    value={registration.email}
                    onChange={(e) => {
                      setProfileEmailMismatch(e.currentTarget.validity.typeMismatch);
                      update("email", e.target.value);
                    }}
                    placeholder="อีเมลสำหรับรับแจ้งเตือน"
                    type="email"
                    maxLength={254}
                    autoComplete="email"
                    {...fieldErrorProps("email", profileErrors.email)}
                    onBlur={(event) => {
                      setProfileEmailMismatch(event.currentTarget.validity.typeMismatch);
                      touchProfile("email");
                    }}
                    required
                  />
                  <FieldError field="email" message={profileErrors.email} />
                </label>
                <label>
                  จังหวัด
                  <WebBProvinceSelect
                    inputId="webb-registration-province"
                    value={registration.province}
                    onChange={(province) => update("province", province)}
                    onBlur={() => touchProfile("province")}
                    errorMessageId={profileErrors.province ? fieldErrorId("province") : undefined}
                    required
                  />
                  <FieldError field="province" message={profileErrors.province} />
                </label>
                <label>
                  โรงเรียน
                  <input
                    value={registration.school}
                    onChange={(e) => update("school", e.target.value)}
                    placeholder="พิมพ์ชื่อโรงเรียน"
                    autoComplete="organization"
                    maxLength={200}
                    {...profileFieldProps("school")}
                    required
                  />
                  <FieldError field="school" message={profileErrors.school} />
                </label>
                <label className="is-wide">
                  ระดับการศึกษา
                  <WebBSelect
                    inputId="webb-registration-education"
                    value={registration.education}
                    onChange={(education) => update("education", education)}
                    options={educationOptions.map((edu) => ({ value: edu, label: edu }))}
                    placeholder="เลือกระดับการศึกษา..."
                    onBlur={() => touchProfile("education")}
                    errorMessageId={profileErrors.education ? fieldErrorId("education") : undefined}
                    required
                  />
                  <FieldError field="education" message={profileErrors.education} />
                </label>
                <div className="wb-registration-actions">
                  <button type="button" className="wb-registration-back" onClick={() => goTo(1)}>
                    ย้อนกลับ
                  </button>
                  <button className="wb-registration-next" type="submit" disabled={!accountFieldsValid || !profileFormValid || hasDuplicateCredentials || checkingRegistration}>
                    ถัดไป
                  </button>
                </div>
                {(notice || hasDuplicateCredentials) && (
                  <p className="wb-registration-notice wb-form-error is-wide" role="alert">
                    {hasDuplicateCredentials ? duplicateRegistrationNotice : notice}
                  </p>
                )}
              </form>
            )}

            {step >= 3 && (
              <WebBSubjectPurchaseFlow
                isExistingUser={false}
                onBackToSignupStep={() => setIsSuccessScreen(true)}
                onProgressChange={setProgressPercent}
              />
            )}
          </main>
          <footer className="wb-registration-footer">© 2569 บริษัท เรียนต่อมหาลัย จำกัด</footer>
        </>
      )}

      {termsOpen && (
        <div className="wb-terms-overlay" role="presentation">
          <button
            type="button"
            className="wb-terms-backdrop"
            aria-label="ปิดข้อกำหนด"
            onClick={() => setTermsOpen(false)}
          />
          <section className="wb-terms-dialog" role="dialog" aria-modal="true" aria-labelledby="wb-terms-title">
            <header>
              <h2 id="wb-terms-title">ข้อกำหนดการสมัครและใช้งาน</h2>
              <p>ข้อกำหนดและนโยบายที่เกี่ยวข้องกับการสมัครบัญชี</p>
            </header>
            <WebBPolicyDocuments
              onReady={() => setPolicyContentReady(true)}
              onScroll={onTermsScroll}
            />
            <label className={`wb-terms-accept${termsRead ? " is-ready" : ""}`}>
              <input
                type="checkbox"
                checked={termsAccepted}
                disabled={!policyContentReady || !termsRead}
                onChange={(event) => setTermsAccepted(event.target.checked)}
              />
              <span>ฉันได้อ่านและยอมรับ</span>
            </label>
            <footer>
              {notice && <p className="wb-registration-notice wb-form-error" role="alert">{notice}</p>}
              <button type="button" disabled={!termsRead || !termsAccepted || submittingRegistration} onClick={confirmRegistration}>
                ยอมรับและสมัคร
              </button>
            </footer>
          </section>
        </div>
      )}
    </div>
  );
}

