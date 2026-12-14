"use client";

import { useRef, useState, type ComponentType } from "react";
import { safeRandomUUID } from "@/lib/safe-uuid";
import type { TrialExamCreation } from "./TrialExamEditorContext";
import type { AdminCreatedTrialExam } from "./webb-admin-api";

export type TrialDraftEditor = {
  name: string;
  onNameChange?: (name: string) => void;
  saving: boolean;
  error: string;
  onCancel: () => void;
  onSave: (saveContent: (trial: AdminCreatedTrialExam) => Promise<void>) => Promise<void>;
};

export default function AdminTrialExamDraftFields<Model>({
  onCreate, onOpen, onCancel, editor: Editor, model,
}: TrialExamCreation & {
  onCancel: () => void;
  editor: ComponentType<{ model: Model; draft: TrialDraftEditor }>;
  model: Model;
}) {
  const [name, setName] = useState("");
  const request = useRef<{ name: string; id: string } | null>(null);
  const pending = useRef(false);
  const [created, setCreated] = useState<AdminCreatedTrialExam | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  async function submit(saveContent: (trial: AdminCreatedTrialExam) => Promise<void>) {
    const trimmedName = name.trim();
    if (pending.current || !trimmedName) return;

    pending.current = true;
    setSaving(true);
    setError("");
    let saved = created;
    try {
      if (!saved) {
        if (request.current?.name !== trimmedName) request.current = { name: trimmedName, id: safeRandomUUID() };
        saved = await onCreate({ name: trimmedName, requestId: request.current.id });
        setCreated(saved);
      }
      await saveContent(saved);
      onOpen(saved);
    } catch (cause) {
      const message = cause instanceof Error ? cause.message : "บันทึกชุดทดลองไม่สำเร็จ";
      setError(saved ? `สร้างชุดทดลองแล้ว · ${message}` : message);
      setSaving(false);
      pending.current = false;
    }
  }

  return <Editor model={model} draft={{ name, onNameChange: created ? undefined : setName, saving, error, onCancel, onSave: submit }} />;
}
