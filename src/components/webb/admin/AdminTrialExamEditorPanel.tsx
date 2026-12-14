"use client";

import { useId, type FormEvent, type ReactNode } from "react";
import WebBAdminInput from "../WebBAdminInput";
import { Button, Panel } from "../WebBAdminPrimitives";

export function AdminTrialExamNameField({ value, onChange, onReset, onCommit, invalid, required }: {
  value: string;
  onChange?: (value: string) => void;
  onReset?: () => void;
  onCommit?: () => void;
  invalid?: boolean;
  required?: boolean;
}) {
  return (
    <label className="grid min-w-0 gap-1 text-xs font-semibold">
      ชื่อชุดทดลอง
      <WebBAdminInput
        className="min-w-0 font-normal"
        value={value}
        maxLength={120}
        required={required}
        readOnly={!onChange}
        aria-invalid={invalid || undefined}
        onChange={(event) => onChange?.(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === "Escape") onReset?.();
          if (event.key === "Enter" && onCommit) {
            event.preventDefault();
            onCommit();
          }
        }}
      />
    </label>
  );
}

export default function AdminTrialExamEditorPanel({
  description, name, onNameChange, onNameReset, nameInvalid = false, nameRequired = false,
  saving = false, lockFields = false, saveDisabled = false, onSave, actions, beforeName, settings, children,
}: {
  description: string;
  name: string;
  onNameChange?: (name: string) => void;
  onNameReset?: () => void;
  nameInvalid?: boolean;
  nameRequired?: boolean;
  saving?: boolean;
  lockFields?: boolean;
  saveDisabled?: boolean;
  onSave: () => void;
  actions?: ReactNode;
  beforeName?: ReactNode;
  settings?: ReactNode;
  children?: ReactNode;
}) {
  const titleId = useId();

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!saving && !saveDisabled) onSave();
  }

  return (
    <Panel>
      <form onSubmit={submit} noValidate aria-labelledby={titleId}>
        <fieldset disabled={lockFields} className="min-w-0">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 id={titleId} className="font-bold">คลังข้อสอบและเฉลยคำตอบ</h3>
              <p className="mt-1 text-xs text-slate-500">{description}</p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {actions}
              <Button type="submit" disabled={saving || saveDisabled}>บันทึกทั้งหมด</Button>
            </div>
          </div>
          {beforeName}
          <div className={`mt-4 grid grid-cols-1 gap-3 ${settings ? "lg:grid-cols-[minmax(0,1.5fr)_repeat(4,minmax(0,1fr))] lg:items-end" : "max-w-xl"}`}>
            <AdminTrialExamNameField
              value={name}
              onChange={saving ? undefined : onNameChange}
              onReset={onNameReset}
              invalid={nameInvalid}
              required={nameRequired}
            />
            {settings}
          </div>
          {children}
          {lockFields && <p role="status" className="mt-3 text-xs text-slate-600">กำลังบันทึก…</p>}
        </fieldset>
      </form>
    </Panel>
  );
}
