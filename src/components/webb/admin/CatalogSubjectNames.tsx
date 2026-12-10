"use client";

import { useEffect, useState, type FormEvent } from "react";
import { LuEyeOff, LuPencil, LuPlus, LuRotateCcw, LuTrash2 } from "react-icons/lu";
import WebBAdminInput from "../WebBAdminInput";
import WebBAdminTable, { adminTableCellClass, adminTableHeadClass } from "../WebBAdminTable";
import { confirmWebBAction } from "../confirm";
import { primaryButton, secondaryButton } from "./catalog-styles";
import { deleteAdminSubjectApi, fetchAdminSubjectDurationsApi, fetchAdminTaxonomyApi, saveAdminTaxonomyApi, setAdminSubjectVisibilityApi, updateAdminSubjectDetailsApi, type AdminSubjectDuration, type AdminTaxonomyNode } from "./webb-admin-api";

function supportsSubjectDuration(subject: AdminTaxonomyNode) {
  return subject.visibility !== "HIDDEN" && subject.visibility !== "RETIRED";
}

export default function CatalogSubjectNames({ familyId, canCreate, canEdit, hasSubjectDuration, canEditDuration, onSaved }: {
  familyId: string;
  canCreate: boolean;
  canEdit: boolean;
  canEditDuration: boolean;
  hasSubjectDuration: boolean;
  onSaved: () => Promise<void>;
}) {
  const [family, setFamily] = useState<AdminTaxonomyNode>();
  const [draft, setDraft] = useState<{ id?: string; code: string; name: string; duration?: string; questionCount?: string }>();
  const [savedSettings, setSavedSettings] = useState<AdminSubjectDuration>();
  const [settingsError, setSettingsError] = useState("");
  const [search, setSearch] = useState("");
  const [lastAddedSubjectId, setLastAddedSubjectId] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [status, setStatus] = useState("");
  const savedSubject = family?.subjects?.find(({ id }) => id === draft?.id);
  const validCode = Boolean(draft && (draft.code === savedSubject?.code || /^[A-Za-z0-9_-]{2,40}$/.test(draft.code.trim())));
  const durationSubjectId = hasSubjectDuration && savedSubject && supportsSubjectDuration(savedSubject) ? savedSubject.id : undefined;
  const initialSettings = savedSettings?.subjectId === durationSubjectId ? savedSettings : undefined;
  const initialMinutes = initialSettings?.durationMinutes;
  const initialQuestionCount = initialSettings?.questionCount;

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

  useEffect(() => {
    if (!durationSubjectId) return;
    let active = true;
    void fetchAdminSubjectDurationsApi(familyId).then(({ data }) => {
      const target = data.find(({ subjectId }) => subjectId === durationSubjectId);
      if (!target) throw new Error("ไม่พบการตั้งค่าของวิชานี้");
      if (active) setSavedSettings(target);
    }).catch((cause: unknown) => {
      if (active) setSettingsError(cause instanceof Error ? cause.message : "โหลดการตั้งค่าวิชาไม่สำเร็จ");
    });
    return () => { active = false; };
  }, [durationSubjectId, familyId]);

  function openDraft(next: NonNullable<typeof draft>) {
    if (draft?.id !== next.id) {
      setSavedSettings(undefined);
      setSettingsError("");
    }
    setDraft(next);
    setError("");
    setStatus("");
  }

  async function applyChange(id: string | undefined, success: string, change: () => Promise<AdminTaxonomyNode | null | false>) {
    if (saving) return;
    setSaving(true);
    setError("");
    setStatus("");
    try {
      const updated = await change();
      if (updated === false) return;
      setFamily((current) => current && {
        ...current,
        subjects: !id && updated ? [updated, ...(current.subjects ?? [])]
          : current.subjects?.flatMap((subject) => subject.id === id ? updated ? [updated] : [] : [subject]),
      });
      if (!id && updated) {
        setSearch("");
        setLastAddedSubjectId(updated.id);
      }
      setDraft((current) => current?.id === id ? undefined : current);
      setStatus(success);
      await onSaved();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "บันทึกการเปลี่ยนแปลงวิชาย่อยไม่สำเร็จ");
    } finally {
      setSaving(false);
    }
  }

  function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!draft || !validCode || !draft.name.trim()) return;
    const { id, code, name, duration, questionCount } = draft;
    if (id && (canEdit || (canEditDuration && durationSubjectId))) {
      const durationChanged = canEditDuration && initialMinutes !== undefined && duration !== undefined &&
        duration !== (initialMinutes?.toString() ?? "");
      const countChanged = canEditDuration && initialQuestionCount !== undefined && questionCount !== undefined &&
        questionCount !== (initialQuestionCount?.toString() ?? "");
      const settingsChanged = durationChanged || countChanged;
      const nameChanged = canEdit && name.trim() !== savedSubject?.name;
      const codeChanged = canEdit && code.trim() !== savedSubject?.code;
      void applyChange(id, settingsChanged ? "บันทึกการตั้งค่าวิชาแล้ว" : "บันทึกรหัสและชื่อวิชาย่อยแล้ว", async () =>
        (await updateAdminSubjectDetailsApi(id, {
          ...(nameChanged || codeChanged || !settingsChanged ? { name } : {}),
          ...(codeChanged ? { code } : {}),
          ...(durationChanged ? { durationMinutes: Number(duration) } : {}),
          ...(countChanged ? { questionCount: Number(questionCount) } : {}),
        })).data);
    } else if (!id && canCreate) {
      void applyChange(undefined, "", async () => (await saveAdminTaxonomyApi({
        entity: "subject", data: { familyId, code, name, visibility: "DRAFT" },
      })).data);
    }
  }

  function remove(subject: AdminTaxonomyNode, hide: boolean) {
    const action = hide ? "ซ่อน" : "ลบ";
    void applyChange(subject.id, `${action}วิชาย่อยแล้ว`, async () => {
      const confirmed = await confirmWebBAction({
        title: `${action}วิชาย่อยนี้หรือไม่?`,
        text: hide
          ? `${subject.name} (${subject.code}) จะออกจากรายการเลือกวิชา โดยชุดสอบและประวัติเดิมยังคงอยู่`
          : `${subject.name} (${subject.code}) จะถูกลบออกจากคลังข้อสอบ`,
        confirmText: `${action}วิชา`,
      });
      if (!confirmed) return false;
      if (hide) return (await setAdminSubjectVisibilityApi(subject.id, "HIDDEN")).data;
      await deleteAdminSubjectApi(familyId, subject.id);
      return null;
    });
  }

  return (
    <section id="catalog-subject-names" aria-label="จัดการวิชาย่อย" className="space-y-3 rounded-xl border border-indigo-100 bg-slate-50 p-3 sm:p-4">
      {error && <p role="alert" className="text-sm text-rose-700">{error}</p>}
      {status && <p role="status" className="text-sm text-emerald-700">{status}</p>}
      {!family && !error && <p role="status" className="text-sm">กำลังโหลดวิชาย่อย…</p>}
      {draft && (
        <form key={draft.id ?? "new"} onSubmit={save} className="flex flex-wrap items-end gap-2">
          <label className="grid min-w-0 flex-1 gap-1 text-sm font-semibold">
            รหัสวิชา
            <WebBAdminInput
              autoFocus required minLength={2} maxLength={40} disabled={saving} value={draft.code} readOnly={Boolean(draft.id && !canEdit)}
              aria-invalid={!validCode} aria-describedby="catalog-subject-code-hint"
              onChange={(event) => setDraft({ ...draft, code: event.target.value })}
            />
          </label>
          <label className="grid min-w-0 flex-1 gap-1 text-sm font-semibold">
            ชื่อวิชาย่อย
            <WebBAdminInput
              aria-label="ชื่อวิชาย่อย"
              required maxLength={120} disabled={saving} value={draft.name} readOnly={Boolean(draft.id && !canEdit)}
              onChange={(event) => setDraft({ ...draft, name: event.target.value })}
            />
          </label>
          {durationSubjectId && <label className="grid w-36 gap-1 text-sm font-semibold">
            เวลาสอบ (นาที)
            <WebBAdminInput type="number" min={1} max={1440} step={1} value={draft.duration ?? initialMinutes?.toString() ?? ""}
              readOnly={!canEditDuration} disabled={saving || initialMinutes === undefined}
              required={canEditDuration && initialMinutes != null}
              onChange={(event) => setDraft({ ...draft, duration: event.target.value })} />
          </label>}
          {durationSubjectId && <label className="grid w-28 gap-1 text-sm font-semibold">
            จำนวนข้อ
            <WebBAdminInput type="number" min={1} max={10000} step={1} value={draft.questionCount ?? initialQuestionCount?.toString() ?? ""}
              readOnly={!canEditDuration} disabled={saving || initialQuestionCount === undefined}
              required={canEditDuration && initialQuestionCount != null} aria-describedby="catalog-subject-question-count-hint"
              onChange={(event) => setDraft({ ...draft, questionCount: event.target.value })} />
          </label>}
          <button type="button" className={secondaryButton} disabled={saving} onClick={() => setDraft(undefined)}>ยกเลิก</button>
          <button type="submit" className={primaryButton} disabled={saving || !validCode || !draft.name.trim()}>
            {saving ? "กำลังบันทึก…" : "บันทึกวิชาย่อย"}
          </button>
          <p id="catalog-subject-code-hint" className="w-full text-xs text-slate-500">ใช้ตัวอักษรอังกฤษ ตัวเลข ขีดกลาง หรือขีดล่าง 2–40 ตัว</p>
          {durationSubjectId && <p id="catalog-subject-question-count-hint" className="w-full text-xs text-slate-500">จำนวนข้อใช้แสดงในหน้าซื้อข้อสอบ</p>}
          {durationSubjectId && settingsError && <p role="alert" className="w-full text-sm text-rose-700">{settingsError}</p>}
          {!draft.id && <p className="w-full text-xs text-slate-500">บันทึกเป็น Draft ในประเภทสอบนี้</p>}
        </form>
      )}
      {family && (
        <WebBAdminTable
          rows={family.subjects ?? []}
          ariaLabel="รายชื่อวิชาย่อย"
          getSearchText={(subject) => `${subject.code} ${subject.name}`}
          searchPlaceholder="ค้นหาชื่อหรือรหัสวิชา"
          searchQuery={search}
          onSearchQueryChange={setSearch}
          resetKey={lastAddedSubjectId}
          toolbar={canCreate && (
            <button type="button" className={`${secondaryButton} inline-flex items-center gap-1.5`} disabled={saving}
              onClick={() => openDraft({ code: "", name: "" })}>
              <LuPlus className="size-4" aria-hidden="true" /> เพิ่มวิชาย่อย
            </button>
          )}
          hideCsvExport
        >
          {(subjects) => (
            <table className="w-full text-left">
              <thead><tr>
                <th className={adminTableHeadClass}>รหัส</th>
                <th className={adminTableHeadClass}>ชื่อวิชาย่อย</th>
                {(canEdit || canEditDuration) && <th className={adminTableHeadClass}>การทำงาน</th>}
              </tr></thead>
              <tbody>
                {subjects.map((subject) => (
                  <tr key={subject.id}>
                    <td className={adminTableCellClass}>{subject.code}</td>
                    <td className={adminTableCellClass}>
                      <span>{subject.name}</span>
                      {subject.visibility === "HIDDEN" && <span className="ml-2 text-xs text-slate-500">ซ่อนแล้ว</span>}
                    </td>
                    {(canEdit || canEditDuration) && <td className={adminTableCellClass}>
                      <div className="flex flex-wrap gap-2">
                        {(canEdit || (canEditDuration && supportsSubjectDuration(subject))) && <button
                          type="button" className={secondaryButton} disabled={saving}
                          aria-label={`แก้ไข ${subject.name}`} title={`แก้ไขการตั้งค่า ${subject.name}`}
                          onClick={() => openDraft({ id: subject.id, code: subject.code, name: subject.name })}
                        >
                          <LuPencil className="size-4" aria-hidden="true" />
                        </button>}
                        {canEdit && subject._count?.examSets === 0 && (
                          <button type="button" className={`${secondaryButton} text-rose-700`} disabled={saving}
                            aria-label={`ลบ ${subject.name}`} title={`ลบ ${subject.name}`} onClick={() => remove(subject, false)}>
                            <LuTrash2 className="size-4" aria-hidden="true" />
                          </button>
                        )}
                        {canEdit && Boolean(subject._count?.examSets) && subject.visibility !== "HIDDEN" && subject.visibility !== "RETIRED" && (
                          <button type="button" className={secondaryButton} disabled={saving}
                            aria-label={`ซ่อน ${subject.name}`} title={`ซ่อน ${subject.name} ซึ่งมีชุดสอบผูกอยู่`} onClick={() => remove(subject, true)}>
                            <LuEyeOff className="size-4" aria-hidden="true" />
                          </button>
                        )}
                        {canEdit && subject.visibility === "HIDDEN" && (
                          <button type="button" className={secondaryButton} disabled={saving}
                            aria-label={`คืน ${subject.name} เป็น Draft`} title="คืนวิชาเป็น Draft"
                            onClick={() => void applyChange(subject.id, "คืนวิชาย่อยเป็น Draft แล้ว", async () => (await setAdminSubjectVisibilityApi(subject.id, "DRAFT")).data)}>
                            <LuRotateCcw className="size-4" aria-hidden="true" />
                          </button>
                        )}
                      </div>
                    </td>}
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
