"use client";

import { type FormEvent, useState } from "react";
import WebAAdminTable, { type WebAAdminColumn, type WebAPageMeta } from "@/components/Gatpat/WebAAdminTable";
import { useAdminTablePage } from "@/components/Gatpat/useAdminTablePage";
import AdminSelect from "../AdminSelect";

type UserRow = { id: string; email: string; fullName: string | null; role: string; isActive: boolean; createdAt: string };
type UserList = { items: UserRow[]; meta: WebAPageMeta };

export default function GatpatUsersPage() {
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [form, setForm] = useState({ email: "", fullName: "", password: "", role: "STAFF" });
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const { data, loading, error, reload } = useAdminTablePage<UserList>(`/api/gatpat/admin/users?page=${page}&pageSize=${pageSize}`, "โหลดผู้ใช้ไม่สำเร็จ");

  async function create(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setBusy(true); setNotice("");
    try {
      const response = await fetch("/api/gatpat/admin/users", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(form) });
      const body = await response.json(); if (!response.ok) throw new Error(body.message || "สร้างบัญชีไม่สำเร็จ");
      setForm({ email: "", fullName: "", password: "", role: "STAFF" }); setNotice("สร้างบัญชีและผูกกับเว็บ A แล้ว"); reload();
    } catch (error) { setNotice(error instanceof Error ? error.message : "สร้างบัญชีไม่สำเร็จ"); }
    finally { setBusy(false); }
  }

  async function toggle(user: UserRow) {
    setBusy(true); setNotice("");
    try {
      const response = await fetch(`/api/gatpat/admin/users/${encodeURIComponent(user.id)}`, { method: "PATCH", headers: { "content-type": "application/json" }, body: JSON.stringify({ isActive: !user.isActive }) });
      const body = await response.json(); if (!response.ok) throw new Error(body.message || "เปลี่ยนสถานะไม่สำเร็จ");
      reload();
    } catch (error) { setNotice(error instanceof Error ? error.message : "เปลี่ยนสถานะไม่สำเร็จ"); }
    finally { setBusy(false); }
  }

  const columns: WebAAdminColumn<UserRow>[] = [
    { label: "ชื่อ", width: "20%", render: (user) => user.fullName || "—" },
    { label: "อีเมล", width: "30%", render: (user) => user.email },
    { label: "Role เว็บ A", width: "14%", render: (user) => user.role },
    { label: "สถานะ", width: "13%", render: (user) => user.isActive ? "ใช้งาน" : "ปิด" },
    {
      label: "จัดการบัญชี",
      render: (user) => (
        <button type="button" disabled={busy || loading} onClick={() => void toggle(user)} className="max-w-full rounded-lg border border-stroke px-3 py-2 text-sm">
          {user.isActive ? "ปิดบัญชีเว็บ A" : "เปิดบัญชีเว็บ A"}
        </button>
      ),
    },
  ];

  return <>
    <p className="text-sm font-medium text-primary">ระบบสมัครสอบ · เว็บ A</p><h1 className="mt-1 text-2xl font-bold text-dark dark:text-white">ผู้ใช้งานและสิทธิ์</h1><p className="mt-1 text-sm text-dark-6">Role เป็นสิทธิ์สมาชิกของ Web A แยกจากเว็บไซต์อื่น</p>
    <form onSubmit={create} className="mt-5 grid items-center gap-3 rounded-xl border border-stroke bg-white p-5 shadow-1 dark:border-stroke-dark dark:bg-gray-dark sm:max-lg:grid-cols-2 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_minmax(0,1.35fr)_minmax(7rem,0.8fr)_auto]">
      <h2 className="col-span-full text-lg font-semibold">สร้างบัญชีเจ้าหน้าที่</h2>
      <input className="min-w-0 rounded border p-3 text-sm" type="email" aria-label="อีเมล" placeholder="อีเมล" value={form.email} onChange={(event) => setForm({ ...form, email: event.target.value })} required />
      <input className="min-w-0 rounded border p-3 text-sm" aria-label="ชื่อ-นามสกุล" placeholder="ชื่อ-นามสกุล" value={form.fullName} onChange={(event) => setForm({ ...form, fullName: event.target.value })} required />
      <input className="min-w-0 rounded border p-3 text-sm" type="password" minLength={8} aria-label="รหัสผ่านอย่างน้อย 8 ตัว" placeholder="รหัสผ่านอย่างน้อย 8 ตัว" value={form.password} onChange={(event) => setForm({ ...form, password: event.target.value })} required />
      <AdminSelect value={form.role} onChange={(role) => setForm({ ...form, role })} options={["STAFF", "CHECKIN", "VIEWER", "ADMIN", "SUPERADMIN"].map((value) => ({ value, label: value }))} ariaLabel="บทบาทผู้ดูแล" />
      <button disabled={busy} className="justify-self-start whitespace-nowrap rounded-lg bg-primary px-5 py-3 font-semibold text-white sm:max-lg:col-span-2">สร้างผู้ใช้</button>
    </form>
    <div className="mt-6">
      <WebAAdminTable
        caption="บัญชีเจ้าหน้าที่ Web A"
        rows={data?.items ?? []}
        columns={columns}
        getRowKey={(user) => user.id}
        pagination={{
          meta: data?.meta ?? { page, pageSize, total: 0, totalPages: 1 },
          onPageChange: setPage,
          onPageSizeChange: (size) => { setPageSize(size); setPage(1); },
        }}
        loading={loading}
        emptyMessage="ไม่พบบัญชีเจ้าหน้าที่"
      />
    </div>
    {error && <p role="alert" className="mt-4 rounded border border-red/20 bg-white p-4 text-red">{error}</p>}
    {notice && <p role="status" className="mt-4 rounded border bg-white p-4">{notice}</p>}
  </>;
}
