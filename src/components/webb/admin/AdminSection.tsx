"use client";

import { createContext, useContext, type ReactNode } from "react";
import { TrialExamEditorContext } from "./TrialExamEditorContext";
import { WebBAdminPermissionsContext, WebBAdminRoleContext, WebBAdminRoleKeyContext } from "../WebBAdminAccess";

export type ExamTab =
  | "overview"
  | "content"
  | "offers"
  | "access"
  | "activity"
  | "results"
  | "solutions";
export type PermissionResource =
  | "overview"
  | "exams"
  | "students"
  | "finance"
  | "results";
type SectionPermissionResource = PermissionResource | "audit";
export type PermissionAction = "view" | "add" | "edit" | "approve" | "review" | "publish";
export type RolePermissions = Record<
  string,
  Record<PermissionResource, Record<string, boolean>>
>;
export const permissionRows: { key: PermissionResource; label: string }[] = [
  { key: "overview", label: "ภาพรวม" },
  { key: "exams", label: "ชุดข้อสอบ / เฉลย" },
  { key: "students", label: "สมาชิก / สิทธิ์สอบ" },
  { key: "finance", label: "การเงิน" },
  { key: "results", label: "ผลสอบ / Ranking" },
];
export const permissionActions: { key: PermissionAction; label: string }[] = [
  { key: "view", label: "ดู" },
  { key: "add", label: "เพิ่ม" },
  { key: "edit", label: "แก้ไข" },
  { key: "approve", label: "อนุมัติ" },
  { key: "review", label: "ทบทวนข้อสอบ" },
  { key: "publish", label: "เผยแพร่ข้อสอบ" },
];
export const defaultRolePermissions: RolePermissions = {
  "Super Admin": Object.fromEntries(
    permissionRows.map(({ key }) => [
      key,
      { view: true, add: true, edit: true, approve: true },
    ]),
  ) as unknown as RolePermissions[string],
  Content: {
    overview: { view: true, add: false, edit: false, approve: false },
    exams: { view: true, add: true, edit: true, approve: false },
    students: { view: false, add: false, edit: false, approve: false },
    finance: { view: false, add: false, edit: false, approve: false },
    results: { view: true, add: false, edit: true, approve: false },
  },
  Support: {
    overview: { view: true, add: false, edit: false, approve: false },
    exams: { view: false, add: false, edit: false, approve: false },
    students: { view: true, add: false, edit: true, approve: true },
    finance: { view: false, add: false, edit: false, approve: false },
    results: { view: false, add: false, edit: false, approve: false },
  },
  Finance: {
    overview: { view: true, add: false, edit: false, approve: false },
    exams: { view: false, add: false, edit: false, approve: false },
    students: { view: false, add: false, edit: false, approve: false },
    finance: { view: true, add: false, edit: false, approve: true },
    results: { view: false, add: false, edit: false, approve: false },
  },
};

export function useAdminSectionAccess(resource?: SectionPermissionResource) {
  const { rolePermissions } = useContext(AdminScreenContext);
  const role = useContext(WebBAdminRoleContext);
  const roleKey = useContext(WebBAdminRoleKeyContext);
  const livePermissions = useContext(WebBAdminPermissionsContext);
  const isSuperAdmin = roleKey ? roleKey === "super-admin" : role === "Super Admin";
  const permissions: Partial<Record<SectionPermissionResource, Record<string, boolean>>> | undefined =
    roleKey ? livePermissions : rolePermissions[role];
  const access = resource ? permissions?.[resource] : undefined;
  return {
    role,
    canView: isSuperAdmin || access?.view === true,
    canEdit: isSuperAdmin || Boolean(access && (access.add || access.edit || access.approve)),
  };
}

export function Section({
  id,
  title,
  detail,
  action,
  actionEnabledWhenReadOnly = false,
  actionFullWidth = false,
  headerNoWrap = false,
  childrenEnabledWhenReadOnly = false,
  children,
}: {
  id: string;
  title: string;
  detail?: string;
  action?: ReactNode;
  actionEnabledWhenReadOnly?: boolean;
  actionFullWidth?: boolean;
  headerNoWrap?: boolean;
  childrenEnabledWhenReadOnly?: boolean;
  children: ReactNode;
}) {
  const {
    screen: activeScreen,
    orderTab,
    examView,
    examTab,
    embedded,
  } = useContext(AdminScreenContext);
  const creatingTrial = useContext(TrialExamEditorContext)?.creation != null;
  const examTableSections = ["products"];
  const trialDetailSections =
    examTab === "content" ? ["content"] : ["products"];
  const realExamDetailSections: Record<ExamTab, string[]> = {
    overview: ["products"],
    content: ["content"],
    offers: ["products"],
    access: ["entitlements", "approvals"],
    activity: ["attempts", "results"],
    results: ["results"],
    solutions: ["solutions"],
  };
  const managedExamSections: Record<ExamTab, string[]> = {
    overview: [],
    content: ["content"],
    offers: ["products"],
    access: ["entitlements", "approvals"],
    activity: ["attempts"],
    results: ["results"],
    solutions: ["solutions"],
  };
  const sectionResource: Partial<Record<string, SectionPermissionResource>> = {
    overview: "overview",
    dashboard: "overview",
    settings: "overview",
    students: "students",
    entitlements: "students",
    approvals: "students",
    attempts: "students",
    orders: "finance",
    payments: "finance",
    finance: "finance",
    audit: "audit",
    products: "exams",
    content: "exams",
    solutions: "exams",
    results: "results",
  };
  const { role, canView, canEdit } = useAdminSectionAccess(sectionResource[id]);
  const visible =
    canView &&
    (activeScreen === "all" ||
      (activeScreen === "trial-exams" &&
        (creatingTrial ? id === "content" : examView === "table"
          ? examTableSections.includes(id)
          : trialDetailSections.includes(id))) ||
      (activeScreen === "real-exams" &&
        (examView === "table"
          ? examTableSections.includes(id)
          : realExamDetailSections[examTab].includes(id))) ||
      (activeScreen === "exam-management" &&
        managedExamSections[examTab].includes(id)) ||
      (activeScreen === "settings" && id === "settings") ||
      (activeScreen === "admins" && id === "admins") ||
      ((activeScreen === "orders" || activeScreen === "payments") &&
        id === "orders" &&
        orderTab === "orders") ||
      ((activeScreen === "orders" || activeScreen === "payments") &&
        id === "payments" &&
        orderTab === "payments") ||
      (activeScreen === id && id !== "orders" && id !== "payments"));
  if (!visible) return null;
  const hasHeading = Boolean(title.trim() || detail?.trim());
  const hasSectionHeader = hasHeading || Boolean(action);
  return (
    <section
      id={id}
      className={
        embedded
          ? "h-full flex flex-col min-h-0"
          : `scroll-mt-24 ${hasSectionHeader ? "space-y-4" : ""}`
      }
    >
      {!embedded ? (
        hasHeading || action ? (
          <div
            className={`shrink-0 flex flex-wrap items-end justify-between gap-3 ${
              headerNoWrap ? "2xl:flex-nowrap" : ""
            }`}
          >
            {hasHeading && (
              <div>
                {title.trim() && <h2 className="text-xl font-bold text-slate-900">{title}</h2>}
                {detail?.trim() && <p className="mt-1 text-sm text-slate-500">{detail}</p>}
              </div>
            )}
            {action && (
              <fieldset
                disabled={!canEdit && !actionEnabledWhenReadOnly}
                className={`m-0 min-w-0 border-0 p-0 ${actionFullWidth ? "w-full" : ""}`}
              >
                {action}
              </fieldset>
            )}
          </div>
        ) : null
      ) : action ? (
        <div className="shrink-0 flex justify-end pb-2">
          <fieldset
            disabled={!canEdit && !actionEnabledWhenReadOnly}
            className="m-0 min-w-0 border-0 p-0"
          >
            {action}
          </fieldset>
        </div>
      ) : null}
      <fieldset
        disabled={!canEdit && !childrenEnabledWhenReadOnly}
        className={
          embedded
            ? `m-0 min-w-0 border-0 p-0 flex-1 min-h-0 flex flex-col ${hasSectionHeader ? "mt-2" : ""}`
            : "m-0 min-w-0 space-y-4 border-0 p-0"
        }
      >
        <legend className="sr-only">{title}</legend>
        {children}
      </fieldset>
      {!canEdit && (
        <p className="rounded-lg bg-slate-100 px-3 py-2 text-xs text-slate-600">
          บทบาท {role} ดูข้อมูลได้ แต่ไม่มีสิทธิ์แก้ไขส่วนนี้
        </p>
      )}
    </section>
  );
}
export const managedExamTabResource: Partial<Record<ExamTab, PermissionResource>> = {
  content: "exams",
  offers: "exams",
  access: "students",
  activity: "students",
  results: "results",
};
export const AdminScreenContext = createContext({
  screen: "all",
  orderTab: "orders" as "orders" | "payments",
  examView: "table" as "table" | "detail",
  examTab: "overview" as ExamTab,
  rolePermissions: defaultRolePermissions,
  embedded: false,
});
