"use client";

import { isStudentSignedIn, setStudentSignedIn } from "./student/mock-session";

import Link from "next/link";
import Image from "next/image";
import { useEffect, useState, type FormEvent } from "react";
import { WebBBrand } from "./PublicShell";
import { DEMO_AUTH_KEY, isDemoStudentSuspended, readDemoAccount } from "./demo-store";
import { fetchWebbStudentSession, isLiveWebbApi } from "./webb-client-api";

const invalidCredentials = "ชื่อผู้ใช้หรือรหัสผ่านไม่ถูกต้อง";

export default function WebBAccount() {
  const [notice, setNotice] = useState("");
  const [passwordVisible, setPasswordVisible] = useState(false);
  const [loginError, setLoginError] = useState("");
  const [missingIdentifier, setMissingIdentifier] = useState(false);
  const [missingPassword, setMissingPassword] = useState(false);
  const hasInvalidCredentials = loginError === invalidCredentials;
  const [loggingIn, setLoggingIn] = useState(false);
  const [authChecked, setAuthChecked] = useState(false);
  const [resetStage, setResetStage] = useState<"request" | "code" | "password" | null>(null);
  const [resetEmail, setResetEmail] = useState("");
  const [resetCode, setResetCode] = useState("");
  const [resetError, setResetError] = useState("");
  const [resetBusy, setResetBusy] = useState(false);
  const [resetResendAt, setResetResendAt] = useState(0);
  const [resetExpiresAt, setResetExpiresAt] = useState(0);
  const [resetNow, setResetNow] = useState(Date.now());

  useEffect(() => {
    if (!resetStage) return;
    const timer = window.setInterval(() => setResetNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [resetStage]);

  async function requestPasswordReset() {
    if (resetBusy) return;
    setResetBusy(true);
    setResetError("");
    try {
      const response = await fetch("/api/webb/auth/student/password-reset/request", {
        method: "POST", credentials: "same-origin", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: resetEmail }),
      });
      const result = await response.json().catch(() => null);
      if (!response.ok) throw new Error(result?.error || "ส่ง OTP ไม่สำเร็จ");
      const now = Date.now();
      setResetStage("code");
      setResetCode("");
      setResetResendAt(now + 60_000);
      setResetExpiresAt(now + 10 * 60_000);
      setNotice(result?.message || "หากอีเมลนี้มีบัญชีนักเรียน ระบบจะส่งรหัส OTP ให้");
    } catch (error) {
      setResetError(error instanceof Error ? error.message : "ส่ง OTP ไม่สำเร็จ");
    } finally { setResetBusy(false); }
  }

  async function verifyPasswordResetCode() {
    if (resetBusy) return;
    setResetBusy(true);
    setResetError("");
    try {
      const response = await fetch("/api/webb/auth/student/password-reset/verify", {
        method: "POST", credentials: "same-origin", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: resetEmail, code: resetCode }),
      });
      const result = await response.json().catch(() => null);
      if (!response.ok) throw new Error(result?.error || "OTP ไม่ถูกต้องหรือหมดอายุ");
      setResetStage("password");
      setResetError("");
    } catch (error) {
      setResetError(error instanceof Error ? error.message : "ตรวจสอบ OTP ไม่สำเร็จ");
    } finally { setResetBusy(false); }
  }

  async function completePasswordReset(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (resetBusy) return;
    const form = new FormData(event.currentTarget);
    const password = String(form.get("newPassword") ?? "");
    const confirmPassword = String(form.get("confirmPassword") ?? "");
    if (password.length < 8 || password !== confirmPassword) {
      setResetError(password.length < 8 ? "รหัสผ่านใหม่ต้องมีอย่างน้อย 8 ตัวอักษร" : "ยืนยันรหัสผ่านใหม่ไม่ตรงกัน");
      return;
    }
    setResetBusy(true);
    setResetError("");
    try {
      const response = await fetch("/api/webb/auth/student/password-reset/complete", {
        method: "POST", credentials: "same-origin", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: resetEmail, code: resetCode, password }),
      });
      const result = await response.json().catch(() => null);
      if (!response.ok) throw new Error(result?.error || "ตั้งรหัสผ่านใหม่ไม่สำเร็จ");
      setResetStage(null);
      setNotice("ตั้งรหัสผ่านใหม่แล้ว กรุณาเข้าสู่ระบบอีกครั้ง");
      setResetCode("");
    } catch (error) {
      setResetError(error instanceof Error ? error.message : "ตั้งรหัสผ่านใหม่ไม่สำเร็จ");
    } finally { setResetBusy(false); }
  }

  useEffect(() => {
    const routeByAuth = async () => {
      if (isLiveWebbApi()) {
        try {
          const response = await fetchWebbStudentSession();
          if (response.ok) window.location.replace("/webb/student?view=overview");
          else setAuthChecked(true);
        } catch { setAuthChecked(true); }
        return;
      }
      if (isStudentSignedIn()) {
        window.location.replace("/webb/student?view=overview");
        return;
      }
      setAuthChecked(true);
    };
    const restoreSession = (event: PageTransitionEvent) => { if (event.persisted) void routeByAuth(); };
    routeByAuth();
    window.addEventListener("pageshow", restoreSession);
    window.addEventListener("popstate", routeByAuth);
    window.addEventListener("storage", routeByAuth);
    window.addEventListener("webb-demo-auth-updated", routeByAuth);
    return () => {
      window.removeEventListener("pageshow", restoreSession);
      window.removeEventListener("popstate", routeByAuth);
      window.removeEventListener("storage", routeByAuth);
      window.removeEventListener("webb-demo-auth-updated", routeByAuth);
    };
  }, []);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (loggingIn) return;
    setLoginError("");
    const form = new FormData(event.currentTarget);
    const username = String(form.get("identifier") ?? "").trim();
    const password = String(form.get("password") ?? "");
    setMissingIdentifier(!username);
    setMissingPassword(!password);
    if (!username || !password) return;
    setLoggingIn(true);
    if (isLiveWebbApi()) {
      try {
        const response = await fetch("/api/webb/auth/student/login", {
          method: "POST", credentials: "same-origin", headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ identifier: username, password }),
        });
        const result = await response.json().catch(() => null);
        if (!response.ok) {
          setLoginError(response.status === 400 || response.status === 401 ? invalidCredentials : result?.error || "ระบบเข้าสู่ระบบไม่พร้อมใช้งาน");
          setLoggingIn(false);
          return;
        }
        window.location.replace("/webb/student?view=overview");
      } catch { setLoginError("ระบบเข้าสู่ระบบไม่พร้อมใช้งาน"); setLoggingIn(false); }
      return;
    }
    // The demo auth check is synchronous; keep the loading state visible to the user.
    await new Promise((resolve) => window.setTimeout(resolve, 500));
    const account = readDemoAccount();
    const matchesSavedAccount = account && username === account.username && password === account.password;
    const isSeedDemoAccount = username === "sss" && password === "sss";
    if (!matchesSavedAccount && !isSeedDemoAccount) {
      setLoginError(invalidCredentials);
      setLoggingIn(false);
      return;
    }
    if (isDemoStudentSuspended(username, account?.email ?? "")) {
      setLoginError("บัญชีนี้ถูกระงับการใช้งาน กรุณาติดต่อทีมช่วยเหลือ");
      setLoggingIn(false);
      return;
    }
    setStudentSignedIn(true);
    window.dispatchEvent(new Event("webb-demo-auth-updated"));
    window.location.replace("/webb/student?view=overview");
  }

  if (!authChecked) return <main className="wb-auth-page" aria-busy="true" />;

  return (
    <div className="webb-site wb-shell wb-auth-page">
      <header className="wb-auth-header">
        <WebBBrand studentLoggedIn={isLiveWebbApi() ? false : undefined} />
        <nav className="wb-auth-header-actions" aria-label="เมนูบัญชี">
          <Link href="/webb">กลับสู่หน้าหลัก</Link>
          <Link className="wb-pill-button wb-pill-yellow" href="/webb/register">สมัครสอบ</Link>
        </nav>
        <Link
          className="wb-auth-mobile-close"
          href="/webb"
          aria-label="กลับหน้าหลัก"
        >
          ×
        </Link>
      </header>
      <main className="wb-auth-main">
        <section className="wb-auth-art" aria-label="เตรียมพร้อมสอบได้มั่นใจ">
          <Image
            src="/images/webb/login-left.png"
            width={595}
            height={776}
            className="wb-auth-image"
            alt="เตรียมพร้อมสอบได้มั่นใจ สู่อนาคตที่ใช่"
            priority
          />
        </section>
        <section className="wb-auth-form-wrap">
          <div className="wb-auth-card">
            <div className="wb-auth-form-brand">
              <WebBBrand studentLoggedIn={isLiveWebbApi() ? false : undefined} />
            </div>
            <h2>ยินดีต้อนรับเข้าสู่ห้องสอบ</h2>
            <p className="wb-auth-subtitle">เข้าสู่ระบบด้วยชื่อผู้ใช้และรหัสผ่าน</p>
            {resetStage ? (
              <div className="wb-auth-fields" aria-label="ตั้งรหัสผ่านใหม่">
                {resetStage === "request" && <>
                  <label>อีเมลนักเรียน<input type="email" autoComplete="email" value={resetEmail} onChange={(event) => setResetEmail(event.target.value)} required maxLength={254} /></label>
                  <button type="button" className="wb-auth-submit" disabled={resetBusy || !resetEmail} onClick={() => void requestPasswordReset()}>{resetBusy ? "กำลังส่ง…" : "ส่ง OTP ทางอีเมล"}</button>
                </>}
                {resetStage === "code" && <>
                  <p className="wb-auth-subtitle">กรอก OTP ที่ส่งไปยังอีเมลที่ระบุ รหัสมีอายุ 10 นาที</p>
                  <label>รหัส OTP 6 หลัก<input inputMode="numeric" autoComplete="one-time-code" value={resetCode} onChange={(event) => setResetCode(event.target.value.replace(/\D/g, "").slice(0, 6))} required maxLength={6} /></label>
                  <button type="button" className="wb-auth-submit" disabled={resetBusy || resetCode.length !== 6} onClick={() => void verifyPasswordResetCode()}>{resetBusy ? "กำลังตรวจสอบ…" : "ยืนยัน OTP"}</button>
                  <p className="text-xs text-slate-600">{resetNow >= resetExpiresAt ? "OTP หมดอายุแล้ว กรุณาส่งรหัสใหม่" : `OTP หมดอายุใน ${Math.ceil((resetExpiresAt - resetNow) / 60_000)} นาที`}</p>
                  <button type="button" className="wb-auth-forgot" disabled={resetBusy || resetNow < resetResendAt} onClick={() => void requestPasswordReset()}>{resetNow < resetResendAt ? `ส่ง OTP ใหม่ได้ใน ${Math.ceil((resetResendAt - resetNow) / 1000)} วินาที` : "ส่ง OTP อีกครั้ง"}</button>
                </>}
                {resetStage === "password" && <form onSubmit={completePasswordReset} className="contents">
                  <label>รหัสผ่านใหม่<input type="password" name="newPassword" autoComplete="new-password" minLength={8} maxLength={128} required /></label>
                  <label>ยืนยันรหัสผ่านใหม่<input type="password" name="confirmPassword" autoComplete="new-password" minLength={8} maxLength={128} required /></label>
                  <button type="submit" className="wb-auth-submit" disabled={resetBusy}>{resetBusy ? "กำลังบันทึก…" : "ตั้งรหัสผ่านใหม่"}</button>
                </form>}
                {resetError && <p className="wb-auth-notice" role="alert">{resetError}</p>}
                <button type="button" className="wb-auth-forgot" disabled={resetBusy} onClick={() => { setResetStage(null); setResetError(""); setNotice(""); }}>กลับเข้าสู่ระบบ</button>
              </div>
            ) : <form onSubmit={submit} noValidate>
              <div className="wb-auth-fields">
                <label>
                  ชื่อผู้ใช้
                  <input
                    name="identifier"
                    autoComplete="username"
                    placeholder="ชื่อผู้ใช้"
                    aria-invalid={missingIdentifier || hasInvalidCredentials || undefined}
                    aria-describedby={missingIdentifier ? "webb-login-identifier-error" : hasInvalidCredentials ? "webb-login-error" : undefined}
                    onChange={(event) => {
                      if (missingIdentifier) setMissingIdentifier(!event.currentTarget.value.trim());
                      setLoginError("");
                    }}
                    required
                    disabled={loggingIn}
                  />
                  {missingIdentifier && <span className="wb-field-error" id="webb-login-identifier-error" aria-live="polite">กรุณากรอกชื่อผู้ใช้</span>}
                </label>
                <label>
                  รหัสผ่าน
                  <span className="wb-auth-password">
                    <input
                      type={passwordVisible ? "text" : "password"}
                      name="password"
                      autoComplete="current-password"
                      placeholder="รหัสผ่าน"
                      aria-invalid={missingPassword || hasInvalidCredentials || undefined}
                      aria-describedby={missingPassword ? "webb-login-password-error" : hasInvalidCredentials ? "webb-login-error" : undefined}
                      onChange={(event) => {
                        if (missingPassword) setMissingPassword(!event.currentTarget.value);
                        setLoginError("");
                      }}
                      required
                      disabled={loggingIn}
                    />
                    <button
                      type="button"
                      className="wb-auth-password-toggle"
                      aria-label={
                        passwordVisible ? "ซ่อนรหัสผ่าน" : "แสดงรหัสผ่าน"
                      }
                      aria-pressed={passwordVisible}
                      disabled={loggingIn}
                      onClick={() => setPasswordVisible((visible) => !visible)}
                    >
                      {passwordVisible ? "ซ่อน" : "แสดง"}
                    </button>
                  </span>
                  {missingPassword && <span className="wb-field-error" id="webb-login-password-error" aria-live="polite">กรุณากรอกรหัสผ่าน</span>}
                </label>
              </div>
              <button
                type="button"
                className="wb-auth-forgot"
                disabled={loggingIn}
                onClick={() =>
                  isLiveWebbApi()
                    ? (setNotice(""), setLoginError(""), setMissingIdentifier(false), setMissingPassword(false), setResetError(""), setResetEmail(""), setResetStage("request"))
                    : setNotice("หากต้องการรีเซ็ตรหัสผ่าน กรุณาติดต่อทีมงานผ่าน LINE @เรียนต่อมหาลัย")
                }
              >
                ลืมรหัสผ่าน?
              </button>
              <button type="submit" className="wb-auth-submit" disabled={loggingIn} aria-busy={loggingIn}>
                {loggingIn ? <><span className="wb-auth-spinner" aria-hidden="true" />กำลังเข้าสู่ระบบ…</> : "เข้าสู่ระบบ"}
              </button>
              {loginError && (
                <p className="wb-auth-notice wb-form-error" id="webb-login-error" role="alert">
                  {loginError}
                </p>
              )}
              {notice && (
                <p className="wb-auth-notice" role="status">
                  {notice}
                </p>
              )}
              <p className="wb-auth-switch">
                ยังไม่มีบัญชีผู้ใช้งาน?{" "}
                <Link href="/webb/register">สมัครสอบ</Link>
              </p>
            </form>}
          </div>
        </section>
      </main>
      <footer className="wb-auth-footer">
        © 2569 บริษัท เรียนต่อมหาลัย จำกัด
      </footer>
    </div>
  );
}
