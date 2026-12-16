"use client";

import { useEffect, useMemo, useState, type FormEvent } from "react";
import { toast } from "react-toastify";
import { LuBookOpenCheck, LuPencil, LuPlus } from "react-icons/lu";
import AdminSelect from "@/components/ui/AdminSelect";
import WebBAdminInput from "../WebBAdminInput";
import WebBAdminTextarea from "../WebBAdminTextarea";
import WebBAdminTable, { adminTableCellClass as td, adminTableHeadClass as th } from "../WebBAdminTable";
import { Button, Panel } from "../WebBAdminPrimitives";
import { Section } from "./AdminSection";
import { fetchAdminTaxonomyApi, saveAdminTaxonomyApi, seedOfficialExamTaxonomyApi, type AdminTaxonomyEntity, type AdminTaxonomyNode } from "./webb-admin-api";

const visibilityOptions = [
  { value: "DRAFT", label: "Draft" }, { value: "COMING_SOON", label: "Coming Soon" },
  { value: "AVAILABLE", label: "พร้อมแสดง" }, { value: "HIDDEN", label: "ซ่อน" }, { value: "RETIRED", label: "เลิกใช้" },
];
const emptyForm = { code: "", name: "", description: "", position: "0", visibility: "DRAFT", familyId: "", subjectGroupId: "" };
type FormState = typeof emptyForm;

export default function AdminTaxonomyScreen({ focusFamilyId }: { focusFamilyId?: string } = {}) {
  const [families, setFamilies] = useState<AdminTaxonomyNode[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [entity, setEntity] = useState<AdminTaxonomyEntity>("family");
  const [editing, setEditing] = useState<AdminTaxonomyNode | null>(null);
  const [form, setForm] = useState<FormState>(emptyForm);
  const [saving, setSaving] = useState(false);
  const [seedingBlueprints, setSeedingBlueprints] = useState(false);
  const [filterFamilyId, setFilterFamilyId] = useState(focusFamilyId || "");

  function applySettings(result: Awaited<ReturnType<typeof fetchAdminTaxonomyApi>>) {
    setFamilies(result.data);
      setError("");
  }
  function loadError(cause: unknown) {
    setFamilies([]);
      setError(cause instanceof Error ? cause.message : "โหลดข้อมูลหมวดข้อสอบไม่สำเร็จ");
  }
  async function reload() {
    setLoading(true);
    try { applySettings(await fetchAdminTaxonomyApi()); }
    catch (cause) { loadError(cause); }
    finally { setLoading(false); }
  }
  useEffect(() => {
    let active = true;
    void fetchAdminTaxonomyApi().then((data) => { if (active) applySettings(data); })
      .catch((cause) => { if (active) loadError(cause); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);

  const familyOptions = useMemo(() => families.map((row) => ({ value: row.id, label: `${row.name} (${row.code})` })), [families]);
  const groups = useMemo(() => families.flatMap((family) => (family.groups || []).map((group) => ({ ...group, familyId: family.id, familyName: family.name }))), [families]);
  const subjects = useMemo(() => families.flatMap((family) => (family.subjects || []).map((subject) => ({ ...subject, familyId: family.id, familyName: family.name }))), [families]);
  const rows = entity === "family" ? families : entity === "group" ? groups : subjects;
  const visibleRows = entity === "family" || !filterFamilyId ? rows : rows.filter((row) => row.familyId === filterFamilyId);
  const groupsInFormFamily = groups.filter((group) => group.familyId === form.familyId);

  function startCreate() {
    setEditing(null);
    setForm({ ...emptyForm, familyId: filterFamilyId || focusFamilyId || families[0]?.id || "" });
  }
  function startEdit(row: AdminTaxonomyNode) {
    setEditing(row);
    setForm({ code: row.code, name: row.name, description: row.description || "", position: String(row.position), visibility: row.visibility,
      familyId: row.familyId || "", subjectGroupId: row.subjectGroupId || "" });
  }
  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    try {
      const data: Record<string, unknown> = { code: form.code, name: form.name, description: form.description, position: Number(form.position), visibility: form.visibility };
      if (entity !== "family") data.familyId = form.familyId;
      if (entity === "subject") data.subjectGroupId = form.subjectGroupId || null;
      await saveAdminTaxonomyApi({ entity, ...(editing ? { id: editing.id } : {}), data });
      toast.success(editing ? "บันทึกการแก้ไขแล้ว" : "เพิ่มข้อมูลแล้ว");
      setEditing(null); setForm(emptyForm);
      await reload();
    } catch (cause) { toast.error(cause instanceof Error ? cause.message : "บันทึกข้อมูลไม่สำเร็จ"); }
    finally { setSaving(false); }
  }
  async function addOfficialBlueprints() {
    setSeedingBlueprints(true);
    try {
      const result = await seedOfficialExamTaxonomyApi();
      const { families: familyCount, groups: groupCount, subjects: subjectCount } = result.data;
      toast.success(`เพิ่มรายการ Draft แล้ว · หมวด ${familyCount} · กลุ่มวิชา ${groupCount} · วิชา ${subjectCount}`);
      await reload();
    } catch (cause) {
      toast.error(cause instanceof Error ? cause.message : "เพิ่มโครงสร้างข้อสอบทางการไม่สำเร็จ");
    } finally { setSeedingBlueprints(false); }
  }

  return <Section id="exam-catalog" title="หมวดข้อสอบและวิชา" detail="จัดการ Family, กลุ่มวิชา, วิชา และสถานะการแสดงผลจากข้อมูล WebB จริง">
    <div className="space-y-4">
      {error && <Panel><p role="alert" className="text-sm text-rose-700">โหลด Catalog จาก Live API ไม่สำเร็จ: {error}</p><Button variant="outline" onClick={() => void reload()}>ลองโหลดอีกครั้ง</Button></Panel>}
      <div className="flex flex-wrap gap-2" role="tablist" aria-label="ชนิดข้อมูล Catalog">
        {([ ["family", "หมวดข้อสอบ"], ["group", "กลุ่มวิชา"], ["subject", "วิชา"] ] as const).map(([key, label]) => <Button key={key} variant={entity === key ? "primary" : "outline"} onClick={() => { setEntity(key); setEditing(null); setForm(emptyForm); }}>{label}</Button>)}
        <Button variant="outline" disabled={loading || saving || seedingBlueprints || Boolean(error)} onClick={() => void addOfficialBlueprints()}>
          <LuBookOpenCheck aria-hidden="true" className="size-4" /> {seedingBlueprints ? "กำลังเพิ่มหมวดสอบ…" : "เพิ่ม TPAT · A-Level · NETSAT แบบ Draft"}
        </Button>
        <div className="min-w-64 flex-1"><AdminSelect value={filterFamilyId} onChange={setFilterFamilyId} options={[{ value: "", label: "ทุกหมวดข้อสอบ" }, ...familyOptions]} ariaLabel="กรองหมวดข้อสอบ" /></div>
      </div>
      <p className="text-xs text-slate-500">สร้างเฉพาะรายชื่อและกลุ่มวิชาจาก Blueprint ทางการเป็น Draft; ไม่มีการสร้างชุดสอบ ราคา จำนวนข้อ คำถาม หรือเฉลยอัตโนมัติ</p>
      <div className="grid gap-4 xl:grid-cols-[1.2fr_.8fr]">
        <Panel>
          <WebBAdminTable rows={visibleRows} getSearchText={(row) => `${row.code} ${row.name} ${row.description || ""}`} ariaLabel="รายการหมวดข้อสอบ กลุ่มวิชา และวิชา" emptyMessage={loading ? "กำลังโหลดจาก PostgreSQL…" : "ยังไม่มีข้อมูลใน Catalog"}>
            {(pageRows) => <div className="overflow-x-auto"><table className="w-full min-w-[600px] text-left"><thead><tr>{["รหัส", "ชื่อ", "สถานะ Catalog", "ลำดับ", "จัดการ"].map((label) => <th className={th} key={label}>{label}</th>)}</tr></thead><tbody>
              {pageRows.map((row) => <tr key={row.id}><td className={td}><code>{row.code}</code></td><td className={td}><b>{row.name}</b><small className="mt-1 block text-slate-500">{"familyName" in row ? `${row.familyName}${row.subjectGroupId ? ` · ${groups.find((group) => group.id === row.subjectGroupId)?.name || ""}` : ""}` : row.description}</small></td><td className={td}>{visibilityOptions.find((option) => option.value === row.visibility)?.label || row.visibility}</td><td className={td}>{row.position}</td><td className={td}><Button variant="outline" ariaLabel={`แก้ไข ${row.name}`} title={`แก้ไข ${row.name}`} onClick={() => startEdit(row)}><LuPencil aria-hidden="true" className="size-4" /> แก้ไข</Button></td></tr>)}
            </tbody></table></div>}
          </WebBAdminTable>
        </Panel>
        <Panel>
          <h2 className="font-bold">{editing ? "แก้ไขข้อมูล" : "เพิ่มข้อมูล"} · {entity === "family" ? "หมวดข้อสอบ" : entity === "group" ? "กลุ่มวิชา" : "วิชา"}</h2>
          <form className="mt-4 grid gap-3" onSubmit={save}>
            {entity !== "family" && <label className="grid gap-1 text-sm font-medium">หมวดข้อสอบ<AdminSelect value={form.familyId} onChange={(familyId) => setForm((old) => ({ ...old, familyId, subjectGroupId: "" }))} options={[{ value: "", label: "เลือกหมวดข้อสอบ" }, ...familyOptions]} ariaLabel="เลือกหมวดข้อสอบ" /></label>}
            {entity === "subject" && <label className="grid gap-1 text-sm font-medium">กลุ่มวิชา (ไม่บังคับ)<AdminSelect value={form.subjectGroupId} onChange={(subjectGroupId) => setForm((old) => ({ ...old, subjectGroupId }))} options={[{ value: "", label: "ไม่จัดกลุ่ม" }, ...groupsInFormFamily.map((group) => ({ value: group.id, label: group.name }))]} ariaLabel="เลือกกลุ่มวิชา" /></label>}
            <label className="grid gap-1 text-sm font-medium">รหัส<WebBAdminInput required maxLength={40} value={form.code} onChange={(event) => setForm((old) => ({ ...old, code: event.target.value }))} /></label>
            <label className="grid gap-1 text-sm font-medium">ชื่อ<WebBAdminInput required maxLength={120} value={form.name} onChange={(event) => setForm((old) => ({ ...old, name: event.target.value }))} /></label>
            <label className="grid gap-1 text-sm font-medium">รายละเอียด<WebBAdminTextarea value={form.description} onChange={(event) => setForm((old) => ({ ...old, description: event.target.value }))} rows={3} /></label>
            <div className="grid gap-3 sm:grid-cols-2"><label className="grid gap-1 text-sm font-medium">สถานะ Catalog<AdminSelect value={form.visibility} onChange={(visibility) => setForm((old) => ({ ...old, visibility }))} options={visibilityOptions} ariaLabel="สถานะ Catalog" /></label><label className="grid gap-1 text-sm font-medium">ลำดับ<WebBAdminInput type="number" min="0" step="1" value={form.position} onChange={(event) => setForm((old) => ({ ...old, position: event.target.value }))} /></label></div>
            <div className="flex justify-end gap-2"><Button type="button" variant="outline" onClick={startCreate}><LuPlus aria-hidden="true" className="size-4" /> รายการใหม่</Button><Button type="submit" disabled={saving || loading || Boolean(error) || (entity !== "family" && !form.familyId)}>{saving ? "กำลังบันทึก…" : "บันทึกลงฐานข้อมูล"}</Button></div>
          </form>
        </Panel>
      </div>
    </div>
  </Section>;
}
