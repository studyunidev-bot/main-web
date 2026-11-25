"use client";

import { useState, type FormEvent, type ReactNode } from "react";
import { toast } from "react-toastify";
import { LuPencil, LuPlus, LuSearch, LuTrash2 } from "react-icons/lu";
import AdminSelect from "@/components/ui/AdminSelect";
import WebBAdminInput from "../WebBAdminInput";
import { Badge, Button, Panel } from "../WebBAdminPrimitives";
import { adminTableCellClass as td, adminTableHeadClass as th } from "../WebBAdminTable";
import type { DemoAdmin } from "./admin-domain-types";
import { Section, defaultRolePermissions, permissionActions, permissionRows, type RolePermissions } from "./AdminSection";
import type { AdminAccessUser } from "./webb-admin-api";

type AssignableRole = { id: string; name: string; isActive: boolean };

export default function AdminUsersScreen({
  admins,
  setAdmins,
  settingsTabs,
  permissionRole,
  setPermissionRole,
  rolePermissionDraft,
  setRolePermissionDraft,
  rolePermissions,
  setRolePermissions,
  activeRole,
  logAction,
  liveMode = false,
  liveLoading = false,
  liveError = "",
  livePermissionRoles,
  liveRoles = [],
  onSearchAccounts,
  onAddMembership,
  onToggleMembership,
  onSaveLivePermissions,
}: {
  admins: DemoAdmin[];
  setAdmins: (next: DemoAdmin[] | ((current: DemoAdmin[]) => DemoAdmin[])) => void;
  settingsTabs: ReactNode;
  permissionRole: string;
  setPermissionRole: (value: string) => void;
  rolePermissionDraft: RolePermissions;
  setRolePermissionDraft: (next: RolePermissions | ((current: RolePermissions) => RolePermissions)) => void;
  rolePermissions: RolePermissions;
  setRolePermissions: (next: RolePermissions) => void;
  activeRole: string;
  logAction: (action: string, target: string, notice?: "success" | "info" | "none") => void;
  liveMode?: boolean;
  liveLoading?: boolean;
  liveError?: string;
  livePermissionRoles?: string[];
  liveRoles?: AssignableRole[];
  onSearchAccounts?: (query: string, roleId: string) => Promise<AdminAccessUser[]>;
  onAddMembership?: (userId: string, roleId: string) => Promise<boolean>;
  onToggleMembership?: (admin: DemoAdmin, isActive: boolean) => Promise<boolean>;
  onSaveLivePermissions?: (roleName: string, permissions: RolePermissions[string]) => Promise<boolean>;
}) {
  const [accountQuery, setAccountQuery] = useState("");
  const [accountRoleId, setAccountRoleId] = useState("");
  const [availableUsers, setAvailableUsers] = useState<AdminAccessUser[]>([]);
  const [selectedUserId, setSelectedUserId] = useState("");
  const [searchingAccounts, setSearchingAccounts] = useState(false);
  const [addingMembership, setAddingMembership] = useState(false);
  const [staffFormOpen, setStaffFormOpen] = useState(false);
  const [editingStaff, setEditingStaff] = useState<DemoAdmin | null>(null);
  const [staffName, setStaffName] = useState("");
  const [staffEmail, setStaffEmail] = useState("");
  const [staffPassword, setStaffPassword] = useState("");
  const [staffRoleId, setStaffRoleId] = useState("");
  const [savingStaff, setSavingStaff] = useState(false);

  async function mutateStaff(method: "POST" | "PATCH" | "DELETE", body: Record<string, unknown>) {
    const response = await fetch("/api/webb/admin/staff", {
      method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body),
    });
    const result = await response.json().catch(() => null);
    if (!response.ok || !result?.ok) throw new Error(result?.error || "จัดการบัญชีพนักงานไม่สำเร็จ");
    window.location.reload();
  }

  return (
        <Section
          id="admins"
          title="ผู้ดูแลและสิทธิ์"
          detail="จัดการบัญชีผู้ดูแล สถานะ และสิทธิ์ตามบทบาท"
          actionEnabledWhenReadOnly
          action={settingsTabs}
        >
          <div className="grid gap-4 xl:grid-cols-[.9fr_1.1fr]">
            <Panel className="!p-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-3"><h3 className="font-bold">บัญชีพนักงาน WebB</h3>
                  {liveMode && <Button variant="outline" onClick={() => {
                    setEditingStaff(null); setStaffName(""); setStaffEmail(""); setStaffPassword(""); setStaffRoleId(""); setStaffFormOpen(true);
                  }}><LuPlus className="mr-1 size-4" aria-hidden="true" />เพิ่มบัญชี</Button>}
                </div>
                {liveMode && <form className="flex flex-wrap items-end gap-2" onSubmit={async (event: FormEvent) => {
                  event.preventDefault();
                  if (accountQuery.trim().length < 2 || !accountRoleId || !onSearchAccounts) {
                    toast.error("กรอกชื่อหรืออีเมลอย่างน้อย 2 ตัวอักษร แล้วเลือกบทบาท");
                    return;
                  }
                  setSearchingAccounts(true);
                  try {
                    const users = await onSearchAccounts(accountQuery.trim(), accountRoleId);
                    setAvailableUsers(users);
                    setSelectedUserId(users[0]?.id || "");
                    if (!users.length) toast.info("ไม่พบบัญชีที่ยังไม่มีบทบาทนี้");
                  } catch (error) {
                    toast.error(error instanceof Error ? error.message : "ค้นหาบัญชีไม่สำเร็จ");
                  } finally { setSearchingAccounts(false); }
                }}>
                  <WebBAdminInput value={accountQuery} aria-label="ค้นหาบัญชีที่มีในระบบ" placeholder="ชื่อหรืออีเมล" disabled={liveLoading || searchingAccounts} onChange={(event) => setAccountQuery(event.target.value)} />
                  <AdminSelect value={accountRoleId} onChange={setAccountRoleId} ariaLabel="เลือกบทบาทให้บัญชี" options={liveRoles.filter((role) => role.isActive && role.name !== "Super Admin").map((role) => ({ value: role.id, label: role.name }))} className="min-w-36" />
                  <Button type="submit" variant="outline" disabled={liveLoading || searchingAccounts || !accountRoleId}>
                    <LuSearch aria-hidden="true" className="mr-2 size-4" />{searchingAccounts ? "กำลังค้นหา…" : "ค้นหาบัญชี"}
                  </Button>
                </form>}
              </div>
              {liveMode && staffFormOpen && <form className="mt-3 grid gap-3 rounded-xl border border-indigo-200 bg-indigo-50/40 p-3" onSubmit={async (event) => {
                event.preventDefault(); setSavingStaff(true);
                try {
                  await mutateStaff(editingStaff ? "PATCH" : "POST", editingStaff
                    ? { membershipId: editingStaff.id, fullName: staffName, email: staffEmail, roleId: staffRoleId }
                    : { fullName: staffName, email: staffEmail, password: staffPassword, roleId: staffRoleId });
                } catch (error) { toast.error(error instanceof Error ? error.message : "บันทึกบัญชีพนักงานไม่สำเร็จ"); }
                finally { setSavingStaff(false); }
              }}>
                <p className="font-semibold">{editingStaff ? "แก้ไขบัญชีพนักงาน" : "เพิ่มบัญชีพนักงาน"}</p>
                <WebBAdminInput aria-label="ชื่อพนักงาน" placeholder="ชื่อพนักงาน" value={staffName} onChange={(event) => setStaffName(event.target.value)} required />
                <WebBAdminInput aria-label="อีเมลพนักงาน" type="email" placeholder="อีเมล" value={staffEmail} onChange={(event) => setStaffEmail(event.target.value)} required />
                {!editingStaff && <WebBAdminInput aria-label="รหัสผ่านเริ่มต้น" type="password" placeholder="รหัสผ่านเริ่มต้นอย่างน้อย 8 ตัว" minLength={8} value={staffPassword} onChange={(event) => setStaffPassword(event.target.value)} required />}
                <AdminSelect value={staffRoleId} onChange={setStaffRoleId} ariaLabel="บทบาทพนักงาน" options={liveRoles.filter((role) => role.isActive && role.name !== "Super Admin").map((role) => ({ value: role.id, label: role.name }))} />
                <div className="flex gap-2"><Button type="submit" disabled={savingStaff || !staffRoleId}>{savingStaff ? "กำลังบันทึก…" : "บันทึกบัญชี"}</Button><Button type="button" variant="outline" onClick={() => setStaffFormOpen(false)}>ยกเลิก</Button></div>
              </form>}
              {liveMode && availableUsers.length > 0 && <div className="mt-3 flex flex-wrap items-end gap-2 rounded-xl bg-slate-50 p-3">
                <label className="grid min-w-64 flex-1 gap-1 text-xs font-semibold text-slate-600">บัญชีที่พบ
                  <AdminSelect value={selectedUserId} onChange={setSelectedUserId} ariaLabel="เลือกบัญชีเพื่อเพิ่มเป็นผู้ดูแล" options={availableUsers.map((user) => ({ value: user.id, label: `${user.fullName || user.email} · ${user.email}` }))} />
                </label>
                <Button disabled={!selectedUserId || addingMembership} onClick={async () => {
                  setAddingMembership(true);
                  try {
                    const saved = await onAddMembership?.(selectedUserId, accountRoleId);
                    if (saved) { setAvailableUsers([]); setAccountQuery(""); toast.success("เพิ่มบัญชีเป็นผู้ดูแล WebB แล้ว"); }
                  } finally { setAddingMembership(false); }
                }}><LuPlus aria-hidden="true" className="mr-2 size-4" />{addingMembership ? "กำลังเพิ่ม…" : "เพิ่มสมาชิก"}</Button>
              </div>}
              {liveMode && <p className="mt-2 text-xs text-slate-500">ค้นหาได้เฉพาะบัญชีที่มีอยู่และยังใช้งานได้ จากนั้นเลือกบทบาทสำหรับ WebB</p>}
              {liveLoading && <p role="status" className="mt-2 text-xs text-slate-500">กำลังโหลดข้อมูลผู้ดูแลจาก WebB…</p>}
              {liveError && <p role="alert" className="mt-2 text-xs text-rose-700">โหลดข้อมูลผู้ดูแลไม่สำเร็จ: {liveError}</p>}
              <div className="mt-3 space-y-2">
                {admins.map((admin) => (
                  <div
                    key={admin.id}
                    className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-100 px-3 py-2.5"
                  >
                    <div className="min-w-0">
                      <b className="text-sm">{admin.name}</b>
                      <p className="truncate text-xs text-slate-500">
                        {admin.email} · {admin.role}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <Badge
                        tone={admin.status === "ใช้งาน" ? "green" : "gray"}
                      >
                        {admin.status}
                      </Badge>
                      {liveMode && admin.role !== "Super Admin" && <>
                        <Button variant="outline" title={`แก้ไข ${admin.name}`} aria-label={`แก้ไข ${admin.name}`} onClick={() => {
                          setEditingStaff(admin); setStaffName(admin.name); setStaffEmail(admin.email); setStaffRoleId(liveRoles.find((role) => role.name === admin.role)?.id || ""); setStaffFormOpen(true);
                        }}><LuPencil className="size-4" aria-hidden="true" /></Button>
                        <Button variant="outline" title={`ลบสิทธิ์ ${admin.name} จาก WebB`} aria-label={`ลบสิทธิ์ ${admin.name} จาก WebB`} onClick={async () => {
                          if (!window.confirm(`ลบสิทธิ์ของ ${admin.name} ออกจาก WebB หรือไม่?`)) return;
                          try { await mutateStaff("DELETE", { membershipId: admin.id }); }
                          catch (error) { toast.error(error instanceof Error ? error.message : "ลบสิทธิ์ไม่สำเร็จ"); }
                        }}><LuTrash2 className="size-4 text-rose-600" aria-hidden="true" /></Button>
                      </>}
                      <Button
                        variant="outline"
                        disabled={admin.canActivate === false}
                        onClick={() => {
                          if (liveMode) {
                            void onToggleMembership?.(admin, admin.status !== "ใช้งาน").then((saved) => {
                              if (saved) toast.success("เปลี่ยนสถานะผู้ดูแลแล้ว");
                            });
                            return;
                          }
                          setAdmins((current) =>
                            current.map((item) =>
                              item.id === admin.id
                                ? {
                                    ...item,
                                    status: (item.status === "ใช้งาน"
                                      ? "ปิดใช้งาน"
                                      : "ใช้งาน") as DemoAdmin["status"],
                                  }
                                : item,
                            ),
                          );
                          logAction("เปลี่ยนสถานะผู้ดูแล", admin.id);
                        }}
                      >
                        เปลี่ยนสถานะ
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            </Panel>
            <Panel className="!p-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h3 className="font-bold">สิทธิ์ตามบทบาท</h3>
                  <p className="mt-1 text-xs text-slate-500">
                    เลือกบทบาทแล้วติ๊กสิทธิ์ที่ต้องการ
                  </p>
                </div>
                <label className="grid gap-1 text-xs font-semibold text-slate-600">
                  บทบาท
                  <AdminSelect
                    value={permissionRole}
                    onChange={setPermissionRole}
                    options={[
                      ...(liveMode ? (livePermissionRoles || []) : [
                        "Super Admin",
                        "Content",
                        "Support",
                        "Finance",
                      ]),
                    ].map((value) => ({ value, label: value }))}
                    className="min-w-40 font-normal"
                    ariaLabel="เลือกบทบาท"
                  />
                </label>
              </div>
              <div className="mt-3 overflow-x-auto">
                <table className="w-full min-w-[510px] text-left">
                  <thead>
                    <tr>
                      <th className={`${th} !px-2 !py-2`}>เมนู</th>
                      {permissionActions.map((action) => (
                        <th
                          className={`${th} !px-2 !py-2 text-center`}
                          key={action.key}
                        >
                          {action.label}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {permissionRows.map((row) => (
                      <tr key={row.key}>
                        <td className={`${td} !px-2 !py-2`}>
                          <b>{row.label}</b>
                        </td>
                        {permissionActions.map((action) => {
                          const notApplicable = row.key !== "exams" && (action.key === "review" || action.key === "publish");
                          const fallback =
                            (liveMode ? undefined : defaultRolePermissions[permissionRole])?.[row.key]?.[
                              action.key
                            ] ?? false;
                          const checked =
                            rolePermissionDraft[permissionRole]?.[row.key]?.[
                              action.key
                            ] ?? fallback;
                          return (
                            <td
                              key={action.key}
                              className={`${td} !px-2 !py-2 text-center`}
                            >
                              <WebBAdminInput
                                type="checkbox"
                                checked={checked}
                                disabled={
                                      notApplicable ||
                                  permissionRole === "Super Admin" ||
                                  activeRole !== "Super Admin"
                                }
                                onChange={(event) =>
                                  setRolePermissionDraft((current) => {
                                    const roleDefaults =
                                      defaultRolePermissions[permissionRole] ||
                                      defaultRolePermissions.Content;
                                    return {
                                      ...current,
                                      [permissionRole]: {
                                        ...roleDefaults,
                                        ...current[permissionRole],
                                        [row.key]: {
                                          ...roleDefaults[row.key],
                                          ...current[permissionRole]?.[row.key],
                                          [action.key]: event.target.checked,
                                        },
                                      },
                                    };
                                  })
                                }
                                aria-label={`${permissionRole} · ${row.label} · ${action.label}`}
                              />
                            </td>
                          );
                        })}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
                <p className="text-xs text-slate-500">
                  Super Admin มีสิทธิ์สูงสุดเสมอ ·
                  บันทึกแล้วจึงมีผลกับเมนูและการแก้ไข
                </p>
                <Button
                  disabled={
                    activeRole !== "Super Admin" ||
                    JSON.stringify(rolePermissionDraft) ===
                      JSON.stringify(rolePermissions)
                  }
                  onClick={() => {
                    if (liveMode) {
                      const grants = rolePermissionDraft[permissionRole];
                      if (!grants) return;
                      void onSaveLivePermissions?.(permissionRole, grants).then((saved) => {
                        if (saved) toast.success("บันทึกสิทธิ์ตามบทบาทแล้ว");
                      });
                      return;
                    }
                    setRolePermissions(rolePermissionDraft);
                    logAction("บันทึกสิทธิ์ตามบทบาท", permissionRole, "none");
                    toast.success("บันทึกสิทธิ์ตามบทบาทแล้ว");
                  }}
                >
                  บันทึกสิทธิ์
                </Button>
              </div>
            </Panel>
          </div>
        </Section>
  );
}
