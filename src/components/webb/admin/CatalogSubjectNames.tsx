"use client";

import { useEffect, useState, type FormEvent } from "react";
import { LuPencil } from "react-icons/lu";
import WebBAdminInput from "../WebBAdminInput";
import WebBAdminTable, { adminTableCellClass, adminTableHeadClass } from "../WebBAdminTable";
import { primaryButton, secondaryButton } from "./catalog-styles";
import { fetchAdminTaxonomyApi, renameAdminSubjectApi, type AdminTaxonomyNode } from "./webb-admin-api";

export default function CatalogSubjectNames({ familyId, onSaved }: {
  familyId: string;
  onSaved: () => Promise<void>;
}) {
  const [family, setFamily] = useState<AdminTaxonomyNode>();
  const [draft, setDraft] = useState<{ id: string; code: string; name: string }>();
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [status, setStatus] = useState("");

  useEffect(() => {
    let active = true;
    void fetchAdminTaxonomyApi(familyId).then(({ data }) => {
      const selected = data.find((item) => item.id === familyId);
      if (!selected) throw new Error("ไม่พบหมวดวิชา");
      if (active) setFamily(selected);
    }).catch((cause: unknown) => {
      if (active) setError(cause instanceof Error ? cause.message : "โหลดวิชาย่อยไม่สำเร็จ");
    });
    return () => { active = false; };
  }, [familyId]);

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!draft || !draft.name.trim() || saving) return;
    setSaving(true);
    setError("");
    setStatus("");
    try {
      const { data: updated } = await renameAdminSubjectApi(draft.id, draft.name);
      setFamily((current) => current && {
        ...current,
        subjects: current.subjects?.map((subject) => subject.id === updated.id ? updated : subject),
      });
      setDraft(undefined);
      setStatus("บันทึกชื่อวิชาย่อยแล้ว");
      await onSaved();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "บันทึกชื่อวิชาย่อยไม่สำเร็จ");
    } finally {
      setSaving(false);
    }
  }

  return (
    <section id="catalog-subject-names" aria-label="แก้ชื่อวิชาย่อย" className="space-y-3 rounded-xl border border-indigo-100 bg-slate-50 p-3 sm:p-4">
      {error && <p role="alert" className="text-sm text-rose-700">{error}</p>}
      {status && <p role="status" className="text-sm text-emerald-700">{status}</p>}
      {!family && !error && <p role="status" className="text-sm">กำลังโหลดวิชาย่อย…</p>}
      {draft && (
        <form onSubmit={(event) => void save(event)} className="flex flex-wrap items-end gap-2">
          <label className="grid min-w-0 flex-1 gap-1 text-sm font-semibold">
            ชื่อวิชาย่อย <span className="sr-only">{draft.code}</span>
            <WebBAdminInput
              aria-label="ชื่อวิชาย่อย"
              autoFocus required maxLength={120} disabled={saving} value={draft.name}
              onChange={(event) => setDraft({ ...draft, name: event.target.value })}
            />
          </label>
          <button type="button" className={secondaryButton} disabled={saving} onClick={() => setDraft(undefined)}>ยกเลิก</button>
          <button type="submit" className={primaryButton} disabled={saving || !draft.name.trim()}>
            {saving ? "กำลังบันทึก…" : "บันทึกชื่อ"}
          </button>
        </form>
      )}
      {family && (
        <WebBAdminTable
          rows={family.subjects ?? []}
          ariaLabel="รายชื่อวิชาย่อย"
          getSearchText={(subject) => `${subject.code} ${subject.name}`}
          searchPlaceholder="ค้นหาชื่อหรือรหัสวิชา"
          hideCsvExport
        >
          {(subjects) => (
            <table className="w-full text-left">
              <thead><tr>
                <th className={adminTableHeadClass}>รหัส</th>
                <th className={adminTableHeadClass}>ชื่อวิชาย่อย</th>
                <th className={adminTableHeadClass}>แก้ไข</th>
              </tr></thead>
              <tbody>
                {subjects.map((subject) => (
                  <tr key={subject.id}>
                    <td className={adminTableCellClass}>{subject.code}</td>
                    <td className={adminTableCellClass}>{subject.name}</td>
                    <td className={adminTableCellClass}>
                      <button
                        type="button" className={secondaryButton}
                        disabled={saving}
                        aria-label={`แก้ชื่อ ${subject.name}`} title={`แก้ชื่อ ${subject.name}`}
                        onClick={() => { setDraft(subject); setError(""); setStatus(""); }}
                      >
                        <LuPencil className="size-4" aria-hidden="true" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </WebBAdminTable>
      )}
    </section>
  );
}
