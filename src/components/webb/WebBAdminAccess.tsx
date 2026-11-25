"use client";

import { getAdminRole, setAdminRole, isAdminSignedIn } from "./admin/mock-access";

import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { toast } from "react-toastify";
import AdminSelect from "@/components/ui/AdminSelect";
import { isLiveWebbAdmin } from "./admin/webb-admin-api";

export const WebBAdminRoleContext = createContext("Super Admin");
export const WebBAdminRoleKeyContext = createContext<string | null>(null);
export const WebBAdminPermissionsContext = createContext<Record<string, Record<string, boolean>>>({});
const WebBAdminRoleSetterContext = createContext<(role: string) => void>(() => {});

export function WebBAdminRoleSelector() {
  const role = useContext(WebBAdminRoleContext);
  const setRole = useContext(WebBAdminRoleSetterContext);
  if (isLiveWebbAdmin()) return null;
  const roleLabels: Record<string, string> = {
    "Super Admin": "ผู้ดูแลระบบสูงสุด",
    Content: "ฝ่ายเนื้อหา",
    Support: "ฝ่ายสนับสนุน",
    Finance: "ฝ่ายการเงิน",
  };
  return (
    <label className="flex shrink-0 items-center gap-2 rounded-lg border border-stroke px-2.5 py-1.5 text-xs text-dark-6 dark:border-stroke-dark dark:text-dark-6">
      <span className="hidden sm:inline">จำลองบทบาท</span>
      <AdminSelect
        ariaLabel="จำลองบทบาทผู้ดูแล"
        value={role}
        options={Object.entries(roleLabels).map(([value, label]) => ({ value, label }))}
        onChange={(nextRole) => {
          setRole(nextRole);
          setAdminRole(nextRole);
          window.dispatchEvent(new Event("webb-admin-demo-role-updated"));
          toast.info(`เปลี่ยนบทบาทผู้ดูแลเป็น ${roleLabels[nextRole] || nextRole}`);
        }}
        className="min-w-32 font-semibold"
      />
    </label>
  );
}

type CachedAdminSession = {
  role: string;
  roleKey: string | null;
  permissions: Record<string, Record<string, boolean>>;
  verifiedAt: number;
};

let cachedAdminSession: CachedAdminSession | null = null;

export default function WebBAdminAccess({ children }: { children: ReactNode }) {
  const router = useRouter();
  const [allowed, setAllowed] = useState(() => Boolean(cachedAdminSession));
  const [role, setRole] = useState(() => cachedAdminSession?.role || "Super Admin");
  const [roleKey, setRoleKey] = useState<string | null>(() => cachedAdminSession?.roleKey ?? null);
  const [permissions, setPermissions] = useState<Record<string, Record<string, boolean>>>(() => cachedAdminSession?.permissions || {});
  const [bootstrap, setBootstrap] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => {
    if (isLiveWebbAdmin()) {
      if (cachedAdminSession && Date.now() - cachedAdminSession.verifiedAt < 60_000) {
        setRole(cachedAdminSession.role);
        setRoleKey(cachedAdminSession.roleKey);
        setPermissions(cachedAdminSession.permissions);
        setAllowed(true);
        return;
      }
      const callbackUrl = `${window.location.pathname}${window.location.search}${window.location.hash}`;
      fetch("/api/webb/admin/session", { credentials: "same-origin" }).then(async (response) => {
        if (response.status === 401) {
          cachedAdminSession = null;
          setAllowed(false);
          router.replace(`/auth/sign-in?${new URLSearchParams({ callbackUrl }).toString()}`);
          return;
        }
        const result = await response.json().catch(() => null);
        if (!response.ok) { setError(result?.error || "ตรวจสอบสิทธิ์ผู้ดูแลไม่สำเร็จ"); return; }
        if (result.role) {
          const nextRole = result.role;
          const nextRoleKey = typeof result.roleKey === "string" ? result.roleKey : null;
          const nextPermissions = result.permissions && typeof result.permissions === "object" && !Array.isArray(result.permissions) ? result.permissions : {};
          cachedAdminSession = {
            role: nextRole,
            roleKey: nextRoleKey,
            permissions: nextPermissions,
            verifiedAt: Date.now(),
          };
          setRole(nextRole);
          setRoleKey(nextRoleKey);
          setPermissions(nextPermissions);
          setAllowed(true);
        }
        else if (result.canBootstrap) { cachedAdminSession = null; setAllowed(false); setBootstrap(true); }
        else { cachedAdminSession = null; setAllowed(false); setError("บัญชีนี้ยังไม่มีสิทธิ์ผู้ดูแล WebB กรุณาติดต่อผู้ดูแลระบบ"); }
      }).catch(() => {
        if (!cachedAdminSession) setError("ไม่สามารถเชื่อมต่อระบบสิทธิ์ผู้ดูแล WebB ได้");
      });
      return;
    }
    setRole(getAdminRole());
    if (isAdminSignedIn()) {
      setAllowed(true);
      return;
    }
    const callbackUrl = `${window.location.pathname}${window.location.search}${window.location.hash}`;
    router.replace(`/auth/sign-in?${new URLSearchParams({ callbackUrl }).toString()}`);
  }, [router]);
  async function bootstrapWebbAdmin() {
    if (busy) return;
    setBusy(true); setError("");
    try {
      const response = await fetch("/api/webb/admin/session", { method: "POST", credentials: "same-origin" });
      const result = await response.json().catch(() => null);
      if (!response.ok) { setError(result?.error || "เริ่มต้นสิทธิ์ผู้ดูแลไม่สำเร็จ"); setBusy(false); return; }
      setRole(result.role || "Super Admin");
      setRoleKey(result.roleKey || "super-admin");
      setPermissions(result.permissions && typeof result.permissions === "object" && !Array.isArray(result.permissions) ? result.permissions : {});
      setAllowed(true); setBootstrap(false);
    } catch { setError("ไม่สามารถเชื่อมต่อระบบสิทธิ์ผู้ดูแล WebB ได้"); }
    setBusy(false);
  }
  if (!allowed)
    return (
      <div className="grid min-h-screen place-items-center p-6 text-sm text-slate-500">
        {bootstrap ? <div className="max-w-md space-y-4 text-center">
          <h1 className="text-lg font-semibold text-slate-800">ตั้งค่าสิทธิ์ผู้ดูแล WebB</h1>
          <p>บัญชี Staff Super Admin ที่เข้าสู่ระบบอยู่จะได้รับสิทธิ์ WebB Super Admin เป็นบัญชีแรก</p>
          <button type="button" onClick={bootstrapWebbAdmin} disabled={busy} className="rounded-lg bg-blue-600 px-4 py-2 font-semibold text-white disabled:opacity-60">
            {busy ? "กำลังตั้งค่า…" : "เริ่มต้น WebB Admin"}
          </button>
          {error && <p role="alert" className="text-red-600">{error}</p>}
        </div> : error ? <p role="alert" className="max-w-md text-center text-red-600">{error}</p> : "กำลังตรวจสอบบัญชี…"}
      </div>
    );
  return (
    <WebBAdminRoleContext.Provider value={role}>
      <WebBAdminRoleKeyContext.Provider value={roleKey}>
        <WebBAdminPermissionsContext.Provider value={permissions}>
          <WebBAdminRoleSetterContext.Provider value={setRole}>
            {children}
          </WebBAdminRoleSetterContext.Provider>
        </WebBAdminPermissionsContext.Provider>
      </WebBAdminRoleKeyContext.Provider>
    </WebBAdminRoleContext.Provider>
  );
}
