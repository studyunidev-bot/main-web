"use client";

import { createContext, useState, type ReactNode } from "react";
import type { AdminCreatedTrialExam } from "./webb-admin-api";

export type TrialExamCreation = {
  onCreate: (input: { requestId: string; name: string }) => Promise<AdminCreatedTrialExam>;
  onOpen: (trial: AdminCreatedTrialExam) => void;
};

export const TrialExamEditorContext = createContext<{
  creation: TrialExamCreation | null;
  setCreation: (creation: TrialExamCreation | null) => void;
} | null>(null);

export function TrialExamEditorProvider({ children }: { children: ReactNode }) {
  const [creation, setCreation] = useState<TrialExamCreation | null>(null);
  return <TrialExamEditorContext.Provider value={{ creation, setCreation }}>{children}</TrialExamEditorContext.Provider>;
}
