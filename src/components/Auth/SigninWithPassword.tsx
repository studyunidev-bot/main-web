"use client";

import { getSession, signIn } from "next-auth/react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { LuArrowLeft, LuArrowRight, LuCircleAlert, LuClipboardList, LuEye, LuEyeOff, LuFileText, LuGraduationCap, LuLockKeyhole, LuMail } from "react-icons/lu";
import { resolvePostSignInDestination } from "@/lib/auth-redirect";

type SigninWithPasswordProps = {
  callbackUrl?: string;
};

export default function SigninWithPassword({
  callbackUrl = "/gatpat/admin/dashboard",
}: SigninWithPasswordProps) {
  const router = useRouter();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (loading) return;

    setLoading(true);
    setError("");

    try {
      const result = await Promise.race([
        signIn("credentials", {
          email: email.trim().toLowerCase(),
          password,
          redirect: false,
          callbackUrl,
        }),

        new Promise<never>((_, reject) =>
          window.setTimeout(() => reject(new Error("LOGIN_TIMEOUT")), 15_000),
        ),
      ]);

      if (!result?.ok || result.error) {
        setError("อีเมลหรือรหัสผ่านไม่ถูกต้อง");
        return;
      }

      // =========================
      // Get Session
      // =========================
      const session = await Promise.race([
        getSession(),

        new Promise<null>((resolve) =>
          window.setTimeout(() => resolve(null), 5_000),
        ),
      ]);

      const destination = resolvePostSignInDestination(callbackUrl, {
        role: session?.user?.role,
        siteKey: session?.user?.siteKey,
      });

      router.push(destination);
      router.refresh();
    } catch {
      setError("เชื่อมต่อระบบเข้าสู่ระบบไม่สำเร็จ กรุณาลองใหม่อีกครั้ง");
    } finally {
      setLoading(false);
    }
  }

  const passwordToggleLabel = showPassword ? "ซ่อนรหัสผ่าน" : "แสดงรหัสผ่าน";

  return (
    <main className="flex min-h-svh items-center justify-center bg-[#f3f0f9] bg-[radial-gradient(ellipse_at_top_left,#eae2fa,transparent_55%)] px-4 py-8 sm:px-6 sm:py-12">
      <div className="grid w-full max-w-[64rem] overflow-hidden rounded-[1.75rem] border border-white bg-white shadow-[0_24px_80px_rgba(43,26,79,0.13)] lg:grid-cols-[0.9fr_1.1fr]">
        <aside className="relative isolate hidden min-h-[35rem] flex-col justify-end overflow-hidden bg-[#21143f] bg-[radial-gradient(ellipse_at_85%_5%,#7051aa_0%,#342058_43%,#21143f_74%)] p-12 text-white lg:flex">
          <div aria-hidden="true" className="pointer-events-none absolute -right-28 -top-32 h-[30rem] w-[30rem] rounded-full border border-[#c6a6ff]/20 shadow-[inset_0_0_70px_rgba(216,194,255,0.12)]" />
          <div aria-hidden="true" className="pointer-events-none absolute -right-8 -top-10 h-[24rem] w-[24rem] rounded-full border border-[#eadbff]/20" />
          <div className="relative">
            <h2 className="text-4xl font-medium leading-tight">ระบบจัดการสอบ</h2>
            <div className="mt-8 space-y-3 border-t border-white/20 pt-6 text-sm text-[#e7dff7]">
              <p className="flex items-center gap-3"><LuClipboardList aria-hidden="true" className="size-5 text-[#cdb6ff]" /> WebA · ระบบสมัครสอบ</p>
              <p className="flex items-center gap-3"><LuFileText aria-hidden="true" className="size-5 text-[#cdb6ff]" /> WebB · ระบบข้อสอบ</p>
            </div>
          </div>
        </aside>

        <div className="flex min-w-0 items-center justify-center px-6 py-8 sm:px-12 sm:py-12 lg:px-16">
          <form onSubmit={handleSubmit} className="w-full max-w-sm" aria-labelledby="sign-in-title">
            <div className="mb-7 flex items-center gap-2.5 sm:mb-9">
              <span className="grid size-9 place-items-center rounded-xl bg-[#eee6f9] text-[#56368f]">
                <LuGraduationCap aria-hidden="true" className="size-5" />
              </span>
              <span className="text-base font-semibold text-[#251838]">Study Unith</span>
            </div>
            <h1 id="sign-in-title" className="text-2xl font-semibold tracking-tight text-[#251838] sm:text-3xl">เข้าสู่ระบบหลังบ้าน</h1>

            <div className="mt-7 space-y-5">
              <div>
                <label htmlFor="admin-email" className="text-sm font-medium text-[#382b49]">อีเมล</label>
                <div className="mt-2 flex items-center rounded-xl border border-[#ded6e8] bg-[#fcfbfe] transition focus-within:border-[#704cb0] focus-within:ring-2 focus-within:ring-[#8b6bbd]/20">
                  <LuMail aria-hidden="true" className="ml-3.5 size-4 shrink-0 text-[#746485]" />
                  <input
                    id="admin-email"
                    type="email"
                    autoComplete="username"
                    autoCapitalize="none"
                    spellCheck={false}
                    value={email}
                    onChange={(event) => {
                      setEmail(event.target.value);
                      setError("");
                    }}
                    disabled={loading}
                    required
                    className="min-w-0 flex-1 rounded-xl bg-transparent px-3 py-3.5 text-base text-[#251838] outline-none disabled:cursor-not-allowed disabled:opacity-60"
                  />
                </div>
              </div>

              <div>
                <label htmlFor="admin-password" className="text-sm font-medium text-[#382b49]">รหัสผ่าน</label>
                <div className="mt-2 flex items-center rounded-xl border border-[#ded6e8] bg-[#fcfbfe] transition focus-within:border-[#704cb0] focus-within:ring-2 focus-within:ring-[#8b6bbd]/20">
                  <LuLockKeyhole aria-hidden="true" className="ml-3.5 size-4 shrink-0 text-[#746485]" />
                  <input
                    id="admin-password"
                    type={showPassword ? "text" : "password"}
                    autoComplete="current-password"
                    value={password}
                    onChange={(event) => {
                      setPassword(event.target.value);
                      setError("");
                    }}
                    disabled={loading}
                    required
                    className="min-w-0 flex-1 rounded-xl bg-transparent py-3.5 pl-3 pr-2 text-base text-[#251838] outline-none disabled:cursor-not-allowed disabled:opacity-60"
                  />
                  <button
                    type="button"
                    aria-controls="admin-password"
                    aria-label={passwordToggleLabel}
                    title={passwordToggleLabel}
                    onClick={() => setShowPassword((visible) => !visible)}
                    className="mr-1 flex size-11 shrink-0 items-center justify-center rounded-lg text-[#675483] transition hover:bg-[#f0e8fa] hover:text-[#4e3486] focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-[#704cb0]"
                  >
                    {showPassword ? <LuEyeOff aria-hidden="true" className="size-5" /> : <LuEye aria-hidden="true" className="size-5" />}
                  </button>
                </div>
              </div>
            </div>

            {error && (
              <p role="alert" className="mt-4 flex items-start gap-2 rounded-xl border border-[#f1c7cb] bg-[#fff5f5] px-3 py-2.5 text-sm text-[#a12535]">
                <LuCircleAlert aria-hidden="true" className="mt-0.5 size-4 shrink-0" />{error}
              </p>
            )}

            <button
              type="submit"
              disabled={loading}
              className="mt-6 flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-[#56368f] px-4 py-3 font-medium text-white transition hover:bg-[#462a79] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#704cb0] disabled:cursor-not-allowed disabled:opacity-60"
            >
              {loading ? "กำลังเข้าสู่ระบบ…" : "เข้าสู่ระบบ"}
              {!loading && <LuArrowRight aria-hidden="true" className="size-4" />}
            </button>

            <Link href="/" className="mt-5 inline-flex min-h-11 items-center gap-2 rounded text-sm text-[#614c78] transition hover:text-[#462a79] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#704cb0]">
              <LuArrowLeft aria-hidden="true" className="size-4" />
              กลับหน้าแรก
            </Link>
          </form>
        </div>
      </div>
    </main>
  );
}
