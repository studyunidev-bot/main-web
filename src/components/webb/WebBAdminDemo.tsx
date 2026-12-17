"use client";

import { useInputsChanged } from "@/hooks/use-inputs-changed";
import { matchesSolutionResource } from "./mock-publication";

import { mapAdminFixtureAttempts } from "./demo-store";
import { projectClientOrders } from "./admin/order-projection";
import { projectStudents, projectResults } from "./admin/owner-projection";
import { setMockOrderStatus, refundMockOrder } from "./admin/mock-order-actions";

import Link from "next/link";
import {
  useContext,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type FormEvent,
  type SetStateAction,
} from "react";
import { LuX } from "react-icons/lu";
import { WEBB_PRODUCTS, formatThaiDateTimeValue, toDateInputValue } from "./data";
import { confirmWebBAction } from "./confirm";
import { toast } from "react-toastify";
import { WebBAdminRoleContext } from "./WebBAdminAccess";
import { defaultSocialSettings, defaultWebBHomeSettings, readDemoOrders, readDemoStudents, readDemoRankings, readDemoPurchases, reconcileCanonicalOrders, removeDemoStudent, setDemoOrderStatusById, productsOverlap, type DemoPurchase, type DemoStudentProfile, type DemoRankingResult, type SocialSettings, type WebBHomeSettings } from "./demo-store";
import { useAdminMockData } from "./admin/useAdminMockData";
import { useWebbAdminCatalog } from "./admin/useWebbAdminCatalog";
import { createAdminStudentApi, deleteAdminStudentApi, fetchAdminOrdersApi, fetchAdminStudentsApi, updateAdminStudentApi, updateAdminOrderApi, fetchAdminAttemptsApi, fetchAdminDashboardApi, updateAdminAttemptApi, fetchAdminResultsApi, fetchAdminEntitlementsApi, fetchAdminAccessApi, createAdminMembershipApi, patchAdminAccessApi, fetchAdminExamPartsApi, uploadAdminExamArtifactApi, type AdminAccessApiData, type AdminOrdersQuery, type AdminStudentsQuery } from "./admin/webb-admin-api";
import type { AdminResultsPage } from "./admin/admin-results-api";
import { isWebbLiveMode } from "./webb-runtime-mode.ts";
import { createExamVersionDraft, getExamVersion, refreshExamVersions } from "./admin/exam-version-store";
import { buildPdfDraftPartSnapshots, findMatchingPdfDraftVersion } from "./admin/admin-exam-upload-contract";
import {
  AdminScreenContext,
  defaultRolePermissions,
  permissionActions,
  permissionRows,
  managedExamTabResource,
  type RolePermissions,
  type ExamTab,
} from "./admin/AdminSection";
import AdminAuditScreen from "./admin/AdminAuditScreen";
import AdminFinanceScreen from "./admin/AdminFinanceScreen";
import AdminSettingsScreen from "./admin/AdminSettingsScreen";
import AdminStudentsScreen from "./admin/AdminStudentsScreen";
import AdminOrdersScreen from "./admin/AdminOrdersScreen";
import AdminPaymentsScreen from "./admin/AdminPaymentsScreen";
import AdminEntitlementsScreen from "./admin/AdminEntitlementsScreen";
import AdminApprovalsScreen from "./admin/AdminApprovalsScreen";
import AdminAttemptsScreen from "./admin/AdminAttemptsScreen";
import AdminOverviewScreen from "./admin/AdminOverviewScreen";
import AdminExamManagementHeader from "./admin/AdminExamManagementHeader";
import {
  AdminDetailModal,
  AdminEntitlementGrantModal,
  AdminSolutionModals,
  type AdminDetailModalValue,
  type SolutionDraftState,
} from "./admin/AdminModals";
import WebBAdminSolutionsScreen from "./WebBAdminSolutionsScreen";
import WebBAdminProductsScreen from "./WebBAdminProductsScreen";
import WebBAdminContentScreen from "./WebBAdminContentScreen";
import WebBAdminResultsScreen from "./WebBAdminResultsScreen";
import AdminUsersScreen from "./admin/AdminUsersScreen";
import { normalizeOrders, paysoFeeBreakdown } from "./admin/order-model";
import { normalizeStudentEducation } from "./admin/student-model";
import { isProductBoundToExamSet, resolveBoundExamSetId } from "./admin/admin-catalog-selection";
import { initialOrders, initialStudents } from "./admin/admin-fixtures";
import { initialProducts, initialExamSectionSettings, initialExamSets, initialTickets, initialAttempts, initialAdmins, initialLogs, initialWebhookEvents } from "./admin/admin-domain-fixtures";
import {
  buildFinanceTrends,
  buildRankingExampleRows,
  resultFilterOptions,
  resultOverviewRows,
  thaiResultDateKey,
  type RankingRow,
} from "./admin/admin-results-model";
import { addAdminStudent, buildExamSummary, checkAdminPaymentProvider, compressHomeCover, deleteAdminStudent, downloadCsv, grantAdminManualEntitlement, revokeAdminManualEntitlement, saveAdminExamDocument, simulateAdminWebhook, updateAdminMockPurchaseForOrder } from "./admin/admin-mutations";
import { useAdminSolutions } from "./admin/useAdminSolutions";
import { useAdminExamContent } from "./admin/useAdminExamContent";
import type {
  DemoProduct,
  DemoExamSectionSetting,
  DemoTicket,
  DemoAttempt,
  DemoAdmin,
  DemoLog,
  DemoExamDocument,
  DemoExamSet,
  DemoSolution,
  ResultOverviewRow,
} from "./admin/admin-domain-types";
import type { DemoOrder, DemoStudent } from "./admin/admin-types";
export type { DemoOrder, DemoStudent } from "./admin/admin-types";
import { readAdminMockPurchases, readAdminMockRankings, WEBB_ADMIN_MOCK_UPDATED } from "./webb-admin-mock-store";

function mapLiveAdminAccessPermissions(access: AdminAccessApiData): RolePermissions {
  return Object.fromEntries(access.roles.map((role) => [
    role.name,
    Object.fromEntries(permissionRows.map(({ key: resource }) => [
      resource,
      {
        ...(role.permissions[resource] || {}),
        ...Object.fromEntries(permissionActions.map(({ key: action }) => [
          action,
          role.key === "super-admin" || role.permissions[resource]?.[action] === true,
        ])),
        ...(resource === "exams" && role.key === "super-admin" ? { review: true, publish: true } : {}),
      },
    ])),
  ])) as RolePermissions;
}

function mapLiveAdminMemberships(access: AdminAccessApiData): DemoAdmin[] {
  return access.memberships.map((membership) => {
    const role = access.roles.find((item) => item.id === membership.roleId);
    const accountCanActivate = membership.user.isActive && !membership.user.deletedAt && Boolean(role?.isActive);
    return {
      id: membership.id,
      name: membership.user.fullName || membership.user.email,
      email: membership.user.email,
      role: role?.name || "ไม่พบบทบาท",
      status: membership.isActive && accountCanActivate ? "ใช้งาน" : "ปิดใช้งาน",
      canActivate: Boolean(accountCanActivate),
    };
  });
}

export default function WebBAdminDemo({
  activeScreen = "overview",
  initialExamTab,
  initialExamView,
  initialProductId,
  initialSetId,
  initialPartId,
  initialFamilyId,
  embedded = false,
  onStepChange,
  offerTable = false,
  hideProductSelector = false,
  hideSetPartSettings = false,
}: {
  activeScreen?: string;
  initialExamTab?: string;
  initialExamView?: string;
  initialProductId?: string;
  initialSetId?: string;
  initialPartId?: string;
  initialFamilyId?: string;
  embedded?: boolean;
  onStepChange?: (tab: "content", productId?: string) => void;
  offerTable?: boolean;
  hideProductSelector?: boolean;
  hideSetPartSettings?: boolean;
}) {
  const liveDataMode = isWebbLiveMode();
  const activeRole = useContext(WebBAdminRoleContext);
  const [orderTab] = useState<"orders" | "payments">(
    activeScreen === "payments" ? "payments" : "orders",
  );
  const [examView, setExamViewState] = useState<"table" | "detail">(
    initialExamView === "detail" || initialExamView === "table"
      ? initialExamView
      : activeScreen === "exam-management" && !offerTable
        ? "detail"
        : "table",
  );
  const [examTab, setExamTabState] = useState<ExamTab>(() =>
    ["overview", "content", "offers", "access", "activity", "results", "solutions"].includes(initialExamTab || "")
      ? (initialExamTab as ExamTab)
      : activeScreen === "trial-exams" ? "content" : "overview",
  );
  const updateExamRouteState = useCallback((changes: Record<string, string | undefined>) => {
    if (embedded || typeof window === "undefined") return;
    const url = new URL(window.location.href);
    for (const [key, value] of Object.entries(changes)) {
      if (value) url.searchParams.set(key, value);
      else url.searchParams.delete(key);
    }
    if (url.href !== window.location.href) window.history.pushState(null, "", url.toString());
  }, [embedded]);
  function setExamView(next: SetStateAction<"table" | "detail">) {
    const resolved = typeof next === "function" ? next(examView) : next;
    setExamViewState(resolved);
    updateExamRouteState({ view: resolved });
  }
  function setExamTab(next: SetStateAction<ExamTab>) {
    const resolved = typeof next === "function" ? next(examTab) : next;
    setExamTabState(resolved);
    updateExamRouteState({ tab: resolved });
  }
  const externalExamTabRef = useRef(initialExamTab);
  const [permissionRole, setPermissionRole] = useState("Content");
  const [liveAdminAccess, setLiveAdminAccess] = useState<AdminAccessApiData | null>(null);
  const [liveAdminAccessLoading, setLiveAdminAccessLoading] = useState(false);
  const [liveAdminAccessError, setLiveAdminAccessError] = useState("");
  const [liveRolePermissions, setLiveRolePermissions] = useState<RolePermissions>({});
  const [liveRolePermissionDraft, setLiveRolePermissionDraft] = useState<RolePermissions>({});
  const liveAdminAccessRequestRef = useRef(0);
  const [rolePermissions, setRolePermissions] = useAdminMockData<RolePermissions>(
    "role-permissions",
    defaultRolePermissions,
  );
  const [rolePermissionDraft, setRolePermissionDraft] =
    useState<RolePermissions>(defaultRolePermissions);
  const [fixtureOrders, setOrders] = useAdminMockData<DemoOrder[]>("orders", initialOrders, normalizeOrders);
  const [clientOrders, setClientOrders] = useState<DemoOrder[]>([]);
  const [adminOrderError, setAdminOrderError] = useState("");
  const [liveOrderPageRows, setLiveOrderPageRows] = useState<DemoOrder[]>([]);
  const [liveOrderPagination, setLiveOrderPagination] = useState<{ page: number; limit: number; total: number; totalPages: number } | null>(null);
  const [liveOrderListError, setLiveOrderListError] = useState("");
  const liveOrderListRequestRef = useRef(0);
  const [liveOrderRefresh, setLiveOrderRefresh] = useState(0);
  const orders = useMemo(() => [...clientOrders, ...fixtureOrders], [clientOrders, fixtureOrders]);
  useEffect(() => {
    if (liveDataMode && !["all", "overview", "dashboard", "orders", "payments", "finance"].includes(activeScreen)) return;
    const refresh = async () => {
      if (liveDataMode) {
        try {
          const result = await fetchAdminOrdersApi();
          if (!result || !Array.isArray(result.data)) throw new Error("รายการ Orders จาก WebB API ไม่ถูกต้อง");
          setClientOrders(result.data);
          setAdminOrderError("");
        } catch (error) {
          setClientOrders([]);
          setAdminOrderError(error instanceof Error ? error.message : "โหลด WebB Orders ไม่สำเร็จ");
        }
        return;
      }
      await reconcileCanonicalOrders().catch(() => false);
      setClientOrders(projectClientOrders(readDemoOrders(), (id) => WEBB_PRODUCTS.find((product) => product.id === id)?.name || id));
    };
    refresh();
    window.addEventListener("storage", refresh);
    window.addEventListener("webb-demo-orders-updated", refresh);
    const onVisible = () => { if (document.visibilityState === "visible") void refresh(); };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      window.removeEventListener("storage", refresh);
      window.removeEventListener("webb-demo-orders-updated", refresh);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [activeScreen, liveDataMode]);
  const [fixtureStudents, setStudents] = useAdminMockData<DemoStudent[]>(
    "students",
    initialStudents,
  );
  const [products, setProducts] = useAdminMockData<DemoProduct[]>(
    "products",
    initialProducts,
  );
  const [examSectionSettings, setExamSectionSettings] = useAdminMockData<
    DemoExamSectionSetting[]
  >("exam-section-settings", initialExamSectionSettings, undefined, { livePolicy: "ephemeral", liveValue: initialExamSectionSettings });
  const [trialExamSectionSettings, setTrialExamSectionSettings] =
    useAdminMockData<DemoExamSectionSetting[]>(
      "trial-exam-section-settings",
      initialExamSectionSettings.filter((section) => section.id === "tgat1"),
      undefined,
      { livePolicy: "ephemeral", liveValue: initialExamSectionSettings.filter((section) => section.id === "tgat1") },
    );
  const [examSets, setExamSets] = useAdminMockData<DemoExamSet[]>(
    "exam-sets",
    initialExamSets,
    undefined,
    { livePolicy: "ephemeral", liveValue: initialExamSets },
  );
  const usesCatalog = ["products", "trial-exams", "real-exams", "exam-management", "content", "solutions"].includes(activeScreen);
  const { live: liveCatalog, ready: catalogReady, error: catalogError, updateProduct, createProduct, deleteProduct, createTrialOffering, setTrialOfferingStatus } =
    useWebbAdminCatalog({ setProducts, setExamSets, enabled: usesCatalog });
  const [tickets, setTickets] = useAdminMockData<DemoTicket[]>(
    "tickets",
    initialTickets,
  );
  const [liveDashboardPendingTickets, setLiveDashboardPendingTickets] = useState<number | null>(null);
  const [liveDashboardPendingOrders, setLiveDashboardPendingOrders] = useState<number | null>(null);
  const [liveDashboardHeldResults, setLiveDashboardHeldResults] = useState<number | null>(null);
  const [fixtureAttempts] = useAdminMockData<DemoAttempt[]>(
    "attempts",
    initialAttempts,
  );
  const [liveAttempts, setLiveAttempts] = useState<DemoAttempt[]>([]);
  const [attemptQuery, setAttemptQuery] = useState("");
  const [attemptStatusFilter, setAttemptStatusFilter] = useState("ทั้งหมด");
  const [liveAttemptPage, setLiveAttemptPage] = useState(0);
  const [liveAttemptPageSize, setLiveAttemptPageSize] = useState(10);
  const [liveAttemptPagination, setLiveAttemptPagination] = useState({ page: 0, pageSize: 10, totalItems: 0, pageCount: 1 });
  const [liveResultsPage, setLiveResultsPage] = useState<AdminResultsPage | null>(null);
  const [liveResultsLoading, setLiveResultsLoading] = useState(false);
  const [liveResultsError, setLiveResultsError] = useState("");
  const attempts = liveDataMode ? liveAttempts : fixtureAttempts;
  const [demoPurchases, setDemoPurchases] = useState<DemoPurchase[]>([]);
  const [liveEntitlementsLoading, setLiveEntitlementsLoading] = useState(false);
  const [liveEntitlementsError, setLiveEntitlementsError] = useState("");
  const [studentQuery, setStudentQuery] = useState("");
  const [studentGradeFilter, setStudentGradeFilter] = useState("ทุกระดับชั้น");
  const [studentStatusFilter, setStudentStatusFilter] = useState("ทุกสถานะ");
  const [studentEntitlementFilter, setStudentEntitlementFilter] = useState("ทุกสิทธิ์");
  const [canonicalStudents, setCanonicalStudents] = useState<DemoStudentProfile[]>([]);
  const [liveStudents, setLiveStudents] = useState<DemoStudent[]>([]);
  const [liveStudentsLoading, setLiveStudentsLoading] = useState(false);
  const [liveStudentsError, setLiveStudentsError] = useState("");
  const [liveStudentPage, setLiveStudentPage] = useState(0);
  const [liveStudentPageSize, setLiveStudentPageSize] = useState(10);
  const [liveStudentPagination, setLiveStudentPagination] = useState({ page: 0, pageSize: 10, totalItems: 0, pageCount: 1 });
  const liveStudentsRequestRef = useRef(0);
  const [canonicalResults, setCanonicalResults] = useState<DemoRankingResult[]>([]);
  const [canonicalPurchases, setCanonicalPurchases] = useState<DemoPurchase[]>([]);
  const projectedStudents = useMemo(() => projectStudents(fixtureStudents, canonicalStudents, canonicalPurchases), [fixtureStudents, canonicalStudents, canonicalPurchases]);
  const students = liveDataMode ? liveStudents : projectedStudents;
  const composedResultRows = useMemo(() => projectResults(resultOverviewRows, canonicalResults, canonicalStudents), [canonicalResults, canonicalStudents]);
  useEffect(() => {
    if (liveDataMode) return;
    const sync = () => {
      setCanonicalStudents(readDemoStudents()); setCanonicalResults(readDemoRankings()); setCanonicalPurchases(readDemoPurchases());
    };
    sync();
    window.addEventListener("storage", sync);
    window.addEventListener("webb-demo-students-updated", sync);
    window.addEventListener("webb-demo-ranking-updated", sync);
    window.addEventListener("webb-demo-purchases-updated", sync);
    return () => { window.removeEventListener("storage", sync); window.removeEventListener("webb-demo-students-updated", sync); window.removeEventListener("webb-demo-ranking-updated", sync); window.removeEventListener("webb-demo-purchases-updated", sync); };
  }, [liveDataMode]);
  const loadLiveStudents = useCallback(async () => {
    if (!liveDataMode) return false;
    const requestId = ++liveStudentsRequestRef.current;

      const query: AdminStudentsQuery = activeScreen === "students" ? {
        q: studentQuery,
        ...(studentGradeFilter !== "ทุกระดับชั้น" ? { education: studentGradeFilter } : {}),
        ...(studentStatusFilter !== "ทุกสถานะ" ? { status: studentStatusFilter as AdminStudentsQuery["status"] } : {}),
        ...(studentEntitlementFilter !== "ทุกสิทธิ์" ? { entitlement: studentEntitlementFilter as AdminStudentsQuery["entitlement"] } : {}),
        page: liveStudentPage + 1,
        limit: liveStudentPageSize,
      } : { page: 1, limit: 500 };
    return fetchAdminStudentsApi(query).then((result) => {
      if (requestId !== liveStudentsRequestRef.current) return false;
      if (!Array.isArray(result.data)) throw new Error("รูปแบบข้อมูลผู้เรียนจาก API ไม่ถูกต้อง");
      setLiveStudents(result.data);
      const pagination = result.pagination;
      if (pagination) {
        const pageCount = Math.max(1, pagination.totalPages);
        setLiveStudentPagination({ page: pagination.page - 1, pageSize: pagination.limit, totalItems: pagination.total, pageCount });
        if (activeScreen === "students" && liveStudentPage >= pageCount && pageCount > 0) setLiveStudentPage(pageCount - 1);
      }
      return true;
    }).catch((error: unknown) => {
      if (requestId !== liveStudentsRequestRef.current) return false;
      const message = error instanceof Error ? error.message : "โหลดข้อมูลผู้เรียนจาก WebB ไม่สำเร็จ";
      setLiveStudents([]);
      setLiveStudentsError(message);
      return false;
    }).finally(() => { if (requestId === liveStudentsRequestRef.current) setLiveStudentsLoading(false); });
  }, [activeScreen, liveDataMode, liveStudentPage, liveStudentPageSize, studentEntitlementFilter, studentGradeFilter, studentQuery, studentStatusFilter]);
  const loadLiveAdminAccess = useCallback(async () => {
    if (!liveDataMode) return false;
    const requestId = ++liveAdminAccessRequestRef.current;

    return fetchAdminAccessApi().then((result) => {
      if (requestId !== liveAdminAccessRequestRef.current) return false;
      setLiveAdminAccess(result.data);
      const permissions = mapLiveAdminAccessPermissions(result.data);
      setLiveRolePermissions(permissions);
      setLiveRolePermissionDraft(permissions);
      setPermissionRole((current) => result.data.roles.some((role) => role.name === current)
        ? current : result.data.roles[0]?.name || "");
      return true;
    }).catch((error: unknown) => {
      if (requestId !== liveAdminAccessRequestRef.current) return false;
      setLiveAdminAccess(null);
      setLiveRolePermissions({});
      setLiveRolePermissionDraft({});
      setLiveAdminAccessError(error instanceof Error ? error.message : "โหลดข้อมูลสิทธิ์ผู้ดูแลจาก WebB ไม่สำเร็จ");
      return false;
    }).finally(() => {
      if (requestId === liveAdminAccessRequestRef.current) setLiveAdminAccessLoading(false);
    });
  }, [liveDataMode]);

  const refreshLiveStudents = useCallback(() => {
    setLiveStudentsLoading(true);
    setLiveStudentsError("");
    return loadLiveStudents();
  }, [loadLiveStudents]);
  const enabledStudents = liveDataMode && ["students", "dashboard", "overview"].includes(activeScreen);
  if (useInputsChanged(enabledStudents, loadLiveStudents) && enabledStudents) {
    setLiveStudentsLoading(true);
    setLiveStudentsError("");
  }
  useEffect(() => {
    if (!enabledStudents) return;
    void loadLiveStudents();
    return () => { liveStudentsRequestRef.current += 1; };
  }, [enabledStudents, loadLiveStudents]);
  useEffect(() => {
    if (!liveDataMode || !["all", "dashboard", "overview"].includes(activeScreen)) return;
    let active = true;
    void fetchAdminDashboardApi().then((result) => {
      if (active && Number.isInteger(result.data.pendingTickets) && result.data.pendingTickets >= 0) {
        setLiveDashboardPendingTickets(result.data.pendingTickets);
      } else if (active) {
        setLiveDashboardPendingTickets(null);
      }
      if (active && Number.isInteger(result.data.pendingOrders) && result.data.pendingOrders >= 0) {
        setLiveDashboardPendingOrders(result.data.pendingOrders);
      } else if (active) {
        setLiveDashboardPendingOrders(null);
      }
      if (active && Number.isInteger(result.data.heldResults) && result.data.heldResults >= 0) {
        setLiveDashboardHeldResults(result.data.heldResults);
      } else if (active) {
        setLiveDashboardHeldResults(null);
      }
    }).catch((error) => {
      if (!active) return;
      setLiveDashboardPendingTickets(null);
      setLiveDashboardPendingOrders(null);
      setLiveDashboardHeldResults(null);
      toast.error(error instanceof Error ? error.message : "โหลดภาพรวม WebB ไม่สำเร็จ");
    });
    return () => { active = false; };
  }, [activeScreen, liveDataMode]);
  const refreshLiveAdminAccess = useCallback(() => {
    setLiveAdminAccessLoading(true);
    setLiveAdminAccessError("");
    return loadLiveAdminAccess();
  }, [loadLiveAdminAccess]);
  const enabledAdminAccess = liveDataMode && activeScreen === "admins";
  if (useInputsChanged(enabledAdminAccess, loadLiveAdminAccess) && enabledAdminAccess) {
    setLiveAdminAccessLoading(true);
    setLiveAdminAccessError("");
  }
  useEffect(() => {
    if (!enabledAdminAccess) return;
    void loadLiveAdminAccess();
    return () => { liveAdminAccessRequestRef.current += 1; };
  }, [enabledAdminAccess, loadLiveAdminAccess]);
  useEffect(() => {
    if (!liveDataMode || (!["attempts", "dashboard", "overview"].includes(activeScreen) && !(activeScreen === "exam-management" && examTab === "activity"))) return;
    let active = true;
    const query = activeScreen === "attempts" || (activeScreen === "exam-management" && examTab === "activity") ? {
      q: attemptQuery,
      ...(attemptStatusFilter !== "ทั้งหมด" ? { status: attemptStatusFilter } : {}),
      page: liveAttemptPage + 1,
      limit: liveAttemptPageSize,
    } : undefined;
    void fetchAdminAttemptsApi(query).then((result) => {
      if (!active) return;
      setLiveAttempts(result.data);
      setLiveAttemptPagination(result.pagination
        ? { page: result.pagination.page - 1, pageSize: result.pagination.pageSize, totalItems: result.pagination.totalItems, pageCount: result.pagination.pageCount }
        : { page: 0, pageSize: Math.max(1, result.data.length), totalItems: result.data.length, pageCount: 1 });
    }).catch((error) => {
      if (!active) return;
      setLiveAttempts([]);
      setLiveAttemptPagination({ page: 0, pageSize: liveAttemptPageSize, totalItems: 0, pageCount: 1 });
      toast.error(error instanceof Error ? error.message : "โหลดประวัติการสอบจาก WebB ไม่สำเร็จ");
    });
    return () => { active = false; };
  }, [activeScreen, examTab, liveDataMode, attemptQuery, attemptStatusFilter, liveAttemptPage, liveAttemptPageSize]);
  const [demoRankings, setDemoRankings] = useState<
    ReturnType<typeof readAdminMockRankings>
  >([]);
  const [admins, setAdmins] = useAdminMockData<DemoAdmin[]>("admins", initialAdmins);
  const [logs, setLogs] = useAdminMockData<DemoLog[]>("logs", initialLogs);
  const [orderQuery, setOrderQuery] = useState("");
  const [orderStatusFilter, setOrderStatusFilter] = useState("ทั้งหมด");
  const [liveOrderPage, setLiveOrderPage] = useState(0);
  const [liveOrderPageSize, setLiveOrderPageSize] = useState(10);
  const [webhookTypeFilter, setWebhookTypeFilter] = useState("ทั้งหมด");
  const [webhookStatusFilter, setWebhookStatusFilter] = useState("ทั้งหมด");
  const [entitlementStudentId, setEntitlementStudentId] = useState(
    initialStudents.find((student) => student.status === "ใช้งาน")?.id || "",
  );
  const [entitlementStatusFilter, setEntitlementStatusFilter] =
    useState("ทั้งหมด");
  const [entitlementModalOpen, setEntitlementModalOpen] = useState(false);
  const [newEntitlementStatus, setNewEntitlementStatus] =
    useState<DemoPurchase["examStatus"]>("available");
  const [detail, setDetail] = useState<AdminDetailModalValue>(null);
  const [examDocuments, setExamDocuments] = useAdminMockData<DemoExamDocument[]>(
    "exam-documents",
    [],
    undefined,
    { livePolicy: "ephemeral", liveValue: [] },
  );
  const [selectedExamProductId, setSelectedExamProductId] = useState(
    () =>
      (activeScreen === "exam-management" && initialProductId
        ? initialProductId
        : initialProductId && initialProducts.some((product) => product.id === initialProductId)
          ? initialProductId
        : activeScreen === "real-exams" && initialFamilyId === "tpat"
          ? "tpat1"
          : activeScreen === "real-exams"
            ? initialProducts.find((product) => !product.trial)?.id
            : initialProducts.find((product) => product.trial)?.id) ||
      initialProducts[0]?.id ||
      "",
  );
  const [selectedExamSetId, setSelectedExamSetId] = useState(
    () =>
    (initialSetId || ((activeScreen === "trial-exams"
        ? initialProducts.find((product) => product.trial)?.id
        : initialProductId) ||
        initialProducts.find((product) => !product.trial)?.id ||
        initialProducts[0]?.id ||
        "") + ":A"),
  );

  if (useInputsChanged(activeScreen, examTab, liveDataMode, selectedExamProductId, selectedExamSetId) && (liveDataMode && (activeScreen === "entitlements" || (activeScreen === "exam-management" && examTab === "access")))) {
    setLiveEntitlementsLoading(true);
    setLiveEntitlementsError("");
  }
  useEffect(() => {
    const shouldLoadEntitlements = liveDataMode && (
      activeScreen === "entitlements" ||
      (activeScreen === "exam-management" && examTab === "access")
    );
    if (!shouldLoadEntitlements) return;
    let active = true;

    fetchAdminEntitlementsApi({ productId: selectedExamProductId, examSetId: selectedExamSetId })
      .then((result) => { if (active) setDemoPurchases(result.data); })
      .catch((error) => {
        if (!active) return;
        setDemoPurchases([]);
        setLiveEntitlementsError(error instanceof Error ? error.message : "โหลดสิทธิ์สอบไม่สำเร็จ");
      })
      .finally(() => { if (active) setLiveEntitlementsLoading(false); });
    return () => { active = false; };
  }, [activeScreen, examTab, liveDataMode, selectedExamProductId, selectedExamSetId]);
  const [selectedDocumentPartId, setSelectedDocumentPartId] = useState("");
  const [pendingExamFile, setPendingExamFile] = useState<File | null>(null);
  const today = new Date();
  const [fromDate, setFromDate] = useState(
    toDateInputValue(new Date(today.getFullYear(), today.getMonth(), 1)),
  );
  const [toDate, setToDate] = useState(toDateInputValue(today));
  useEffect(() => {
    if (!liveDataMode || activeScreen !== "orders") return;
    let active = true;
    const requestId = ++liveOrderListRequestRef.current;
    const query: AdminOrdersQuery = {
      q: orderQuery.trim() || undefined,
      status: orderStatusFilter,
      from: fromDate || undefined,
      to: toDate || undefined,
      page: liveOrderPage + 1,
      limit: liveOrderPageSize,
    };
    void fetchAdminOrdersApi(query).then((result) => {
      if (!active || requestId !== liveOrderListRequestRef.current) return;
      setLiveOrderPageRows(result.data);
      setLiveOrderPagination(result.pagination);
      setLiveOrderListError("");
    }).catch((error) => {
      if (!active || requestId !== liveOrderListRequestRef.current) return;
      setLiveOrderPageRows([]);
      setLiveOrderPagination(null);
      setLiveOrderListError(error instanceof Error ? error.message : "โหลดรายการ Orders จาก WebB ไม่สำเร็จ");
    });
    return () => { active = false; };
  }, [activeScreen, liveDataMode, orderQuery, orderStatusFilter, fromDate, toDate, liveOrderPage, liveOrderPageSize, liveOrderRefresh]);
  const [publishedResults, setPublishedResults] = useAdminMockData(
    "mock-published-results",
    true,
    undefined,
    { livePolicy: "ephemeral", liveValue: true },
  );
  const [openSales, setOpenSales] = useAdminMockData("open-sales", true, undefined, {
    livePolicy: "ephemeral",
    liveValue: true,
  });
  const [socialSettings, setSocialSettings] = useState<SocialSettings>(
    defaultSocialSettings,
  );
  const [homePageSettings, setHomePageSettings] = useState<WebBHomeSettings>(
    defaultWebBHomeSettings,
  );
  const paymentProvider = "Payso";
  const [webhookEvents, setWebhookEvents] = useAdminMockData(
    "webhooks",
    initialWebhookEvents,
    undefined,
    { livePolicy: "ephemeral", liveValue: initialWebhookEvents },
  );
  const [solutionDraft, setSolutionDraft] = useState<SolutionDraftState | null>(null);
  const [resultsView, setResultsView] = useState<"overview" | "ranking">(
    "overview",
  );
  const [selectedResultReport, setSelectedResultReport] =
    useState<ResultOverviewRow | null>(null);
  const [selectedResultPart, setSelectedResultPart] = useState<string | null>(null);
  const [selectedSolutionDetail, setSelectedSolutionDetail] =
    useState<DemoSolution | null>(null);
  const [rankingGradeFilter, setRankingGradeFilter] = useState("ทุกระดับชั้น");
  const [rankingProvinceFilter, setRankingProvinceFilter] =
    useState("ทุกจังหวัด");
  const [rankingTimeFilter, setRankingTimeFilter] = useState("ทุกช่วงเวลา");
  const [resultProductFilter, setResultProductFilter] =
    useState("ทุกประเภทสอบ");
  const [resultSetFilter, setResultSetFilter] = useState("ทุกชุด");
  const [resultPackageFilter, setResultPackageFilter] = useState("ทุกแพ็กเกจ");
  const [resultGradeFilter, setResultGradeFilter] = useState("ทุกระดับชั้น");
  const [resultProvinceFilter, setResultProvinceFilter] =
    useState("ทุกจังหวัด");
  const [resultStatusFilter, setResultStatusFilter] = useState("ทุกสถานะ");
  const [resultSearch, setResultSearch] = useState("");
  const [resultDateFrom, setResultDateFrom] = useState("");
  const [resultDateTo, setResultDateTo] = useState("");
  const [liveResultsPageNumber, setLiveResultsPageNumber] = useState(1);
  const [liveResultsPageSize, setLiveResultsPageSize] = useState(10);

  useEffect(() => {
    if (!liveDataMode || (activeScreen !== "results" && !(activeScreen === "exam-management" && examTab === "results"))) return;
    const controller = new AbortController();
    const timer = window.setTimeout(() => {
      setLiveResultsLoading(true);
      setLiveResultsError("");
      setLiveResultsPage(null);
      void fetchAdminResultsApi({
        page: liveResultsPageNumber,
        limit: liveResultsPageSize,
        q: resultSearch,
        from: resultDateFrom || undefined,
        to: resultDateTo || undefined,
        ...(activeScreen === "exam-management" ? {
          productId: selectedExamProductId,
          examSetId: selectedExamSetId,
        } : {}),
      }).then((result) => {
        if (!controller.signal.aborted) setLiveResultsPage(result);
      }).catch((error) => {
        if (controller.signal.aborted) return;
        setLiveResultsPage(null);
        setLiveResultsError(error instanceof Error ? error.message : "โหลดผลสอบจากระบบไม่สำเร็จ");
      }).finally(() => {
        if (!controller.signal.aborted) setLiveResultsLoading(false);
      });
    }, 250);
    return () => { window.clearTimeout(timer); controller.abort(); };
  }, [activeScreen, embedded, examTab, liveDataMode, liveResultsPageNumber, liveResultsPageSize, resultDateFrom, resultDateTo, resultSearch, selectedExamProductId, selectedExamSetId]);

  if (useInputsChanged(resultDateFrom, resultDateTo, resultSearch)) setLiveResultsPageNumber(1);

  function logAction(
    action: string,
    target: string,
    notice: "success" | "info" | "none" = "success",
  ) {
    const time = formatThaiDateTimeValue(new Date());
    setLogs((current) => [
      { time, actor: `ผู้ดูแลระบบ · ${activeRole}`, action, target },
      ...current,
    ]);
    if (notice === "success") toast.success(`${action} · ${target}`);
    if (notice === "info") toast.info(`${action} · ${target}`);
  }

  const {
    selectedExamSet,
    answerKeyProductId,
    answerKeySetName,
    sectionSettingsDraft,
    settingsParts,
    settingsPartId,
    setSelectedLiveSettingsPartId,
    setSectionSettingsDraft,
    saveSectionSettings,
    getManagedExamPlan,
    answerKeyPlan,
    showPartialScoreColumn,
    selectedTgatPartIndex,
    tgatQuestionRanges,
    answerKeyQuestionNumberOffset,
    isTgat3Product,
    tgat3Rules,
    setTgat3Rules,
    answerKey,
    setAnswerKey,
    answerScoringRules,
    setAnswerScoringRules,
    reviewedAnswers,
    setReviewedAnswers,
    hasExamFileForSet,
  } = useAdminExamContent({
    activeScreen,
    selectedExamProductId,
    selectedExamSetId,
    initialSetId,
    initialPartId,
    products,
    examSets,
    setExamSets,
    examSectionSettings,
    setExamSectionSettings,
    trialExamSectionSettings,
    setTrialExamSectionSettings,
    examDocuments,
    logAction,
  });

  useEffect(() => {
    if (!solutionDraft && !(offerTable && examView === "detail")) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      setSolutionDraft(null);
      if (offerTable) setExamView("table");
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [solutionDraft, offerTable, examView]);

  useEffect(() => {
    if (!detail) return;
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") setDetail(null);
    };
    window.addEventListener("keydown", closeOnEscape);
    return () => window.removeEventListener("keydown", closeOnEscape);
  }, [detail]);

  if (useInputsChanged(selectedExamProductId, selectedExamSetId, initialSetId, examSets)) {
    const defaultSet =
      examSets.find(
        (set) => set.productId === selectedExamProductId && set.name === "A",
      ) || examSets.find((set) => set.productId === selectedExamProductId);
    const currentSet = examSets.find(
      (set) =>
        set.id === selectedExamSetId &&
        (set.productId === selectedExamProductId ||
          (initialSetId && set.id === initialSetId)),
    );
    if (defaultSet && (!currentSet || currentSet.productId !== selectedExamProductId)) {
      setSelectedExamSetId(defaultSet.id);
    }
  }

  useEffect(() => {
    if (embedded) return;
    const syncExamRouteState = () => {
      const params = new URLSearchParams(window.location.search);
      const tab = params.get("tab");
      if (["overview", "content", "offers", "access", "activity", "results", "solutions"].includes(tab || "")) {
        setExamTabState(tab as ExamTab);
      } else {
        setExamTabState(activeScreen === "trial-exams" ? "content" : "overview");
      }
      const view = params.get("view");
      setExamViewState(view === "detail" || view === "table"
        ? view
        : activeScreen === "exam-management" && !offerTable
          ? "detail"
          : "table");
      const requestedProduct = params.get("product");
      const fallbackProduct = activeScreen === "trial-exams"
        ? (products.find((product) => product.trial && examSets.some((set) => set.productId === product.id))?.id || initialProducts.find((product) => product.trial)?.id)
        : activeScreen === "real-exams" && initialFamilyId === "tpat"
          ? "tpat1"
          : initialProducts.find((product) => !product.trial)?.id;
      const productId = products.some((product) => product.id === requestedProduct)
        ? requestedProduct!
        : fallbackProduct || initialProducts[0]?.id || "";
      setSelectedExamProductId(productId);
      const requestedSet = params.get("set");
      setSelectedExamSetId(resolveBoundExamSetId(examSets, productId, requestedSet));
    };
    window.addEventListener("popstate", syncExamRouteState);
    return () => window.removeEventListener("popstate", syncExamRouteState);
  }, [activeScreen, embedded, examSets, initialFamilyId, offerTable, products]);


  if (useInputsChanged(rolePermissions)) setRolePermissionDraft(rolePermissions);

  useEffect(() => {
    if (liveDataMode) return;
    const syncPurchases = () => setDemoPurchases(readAdminMockPurchases());
    syncPurchases();
    window.addEventListener("storage", syncPurchases);
    window.addEventListener(WEBB_ADMIN_MOCK_UPDATED, syncPurchases);
    return () => {
      window.removeEventListener("storage", syncPurchases);
      window.removeEventListener(WEBB_ADMIN_MOCK_UPDATED, syncPurchases);
    };
  }, [liveDataMode]);

  useEffect(() => {
    if (liveDataMode) return;
    const syncRankings = () => setDemoRankings(readAdminMockRankings());
    syncRankings();
    window.addEventListener("storage", syncRankings);
    window.addEventListener(WEBB_ADMIN_MOCK_UPDATED, syncRankings);
    return () => {
      window.removeEventListener("storage", syncRankings);
      window.removeEventListener(WEBB_ADMIN_MOCK_UPDATED, syncRankings);
    };
  }, [liveDataMode]);

  const dateFilteredOrders = orders.filter(
    (order) =>
      (!fromDate || order.day >= fromDate) && (!toDate || order.day <= toDate),
  );
  const catalogProducts = liveCatalog && !catalogReady ? [] : products;
  const examProducts =
    activeScreen === "trial-exams"
      ? catalogProducts.filter((product) => product.trial && examSets.some((set) => set.productId === product.id))
      : activeScreen === "exam-management"
        ? liveCatalog
          ? catalogProducts.filter((product) => {
              const targetSetId = selectedExamSetId || initialSetId;
              if (targetSetId) {
                return (
                  product.examSetId === targetSetId ||
                  (targetSetId.startsWith("tgat-") &&
                    ["tgat1", "tgat2", "tgat3", "tgat23", "tgat-full"].includes(product.id))
                );
              }
              return ["tgat1", "tgat2", "tgat3", "tgat23", "tgat-full"].includes(product.id);
            })
          : catalogProducts.filter(
            (product) =>
              ["tgat1", "tgat2", "tgat3", "tgat23", "tgat-full"].includes(
                product.id,
              ) || Boolean(product.sectionIds?.length),
          )
        : activeScreen === "real-exams"
          ? catalogProducts.filter((product) =>
              initialFamilyId === "tpat"
                ? product.id.startsWith("tpat")
                : !product.trial || product.id === "tgat1",
            )
          : catalogProducts;
  const visibleExamProducts =
    examView === "detail" &&
    (activeScreen === "trial-exams" ||
      activeScreen === "real-exams" ||
      activeScreen === "exam-management")
      ? examProducts.filter((product) => product.id === selectedExamProductId &&
        (activeScreen !== "trial-exams" || product.examSetId === selectedExamSetId))
      : examProducts;
  const selectedExamProduct =
    catalogProducts.find((product) => product.id === selectedExamProductId &&
      (activeScreen !== "trial-exams" || !selectedExamSetId || product.examSetId === selectedExamSetId)) ||
    visibleExamProducts[0] ||
    null;
  const {
    solutions,
    setSolutions,
    loading: solutionsLoading,
    error: solutionsError,
    saveSolutionDraft: saveSolutionDraftAction,
  } = useAdminSolutions({
    selectedExamProduct,
    selectedExamSet,
    enabled:
      activeScreen === "solutions" ||
      activeScreen === "all" ||
      (activeScreen === "exam-management" && examTab === "solutions"),
    preferPublished: activeScreen === "solutions" || (activeScreen === "exam-management" && examTab === "solutions"),
    catalogReady,
    catalogError,
  });
  function hasActiveAttempt(productName: string) {
    return attempts.some(
      (attempt) =>
        attempt.status === "กำลังสอบ" &&
        productsOverlap(attempt.product, productName),
    );
  }

  const answerEntryLocked =
    activeRole !== "Super Admin" &&
    !!selectedExamProduct &&
    hasActiveAttempt(selectedExamProduct.name);

  const examSummary = (product: DemoProduct) =>
    buildExamSummary({
      product,
      demoPurchases,
      tickets,
      attempts,
      productsOverlap,
    });

  const matchesSelectedExam = (value: string) => {
    if (!selectedExamProduct) return true;
    const text = value.toLowerCase();
    if (selectedExamProduct.id === "tgat-full")
      return text.includes("full tgat") || /tgat[123]/.test(text);
    return (
      text.includes(selectedExamProduct.name.toLowerCase()) ||
      text.includes(selectedExamProduct.id.toLowerCase())
    );
  };
  const scopedAttempts = (
    examView === "detail"
      ? attempts.filter((attempt) => matchesSelectedExam(attempt.product))
      : attempts
  ).filter(
    (attempt) =>
      attemptStatusFilter === "ทั้งหมด" ||
      attempt.status === attemptStatusFilter,
  );
  const scopedSolutions =
    activeScreen === "exam-management" && examTab === "solutions"
      ? solutions
      : examView !== "detail" || !selectedExamProduct
        ? solutions
        : solutions.filter(
            (solution) =>
              solution.productId ? matchesSolutionResource(solution, { productId: selectedExamProduct.id, examSet: answerKeySetName, version: selectedExamSet?.version || selectedExamProduct.version }) :
              solution.product.toLowerCase().includes("ทุกชุด") ||
              (matchesSelectedExam(solution.product) &&
                solution.product.includes("ชุด " + answerKeySetName)),
          );

  const filteredOrders = useMemo(
    () =>
      dateFilteredOrders.filter(
        (row) =>
          `${row.ref} ${row.student} ${row.product} ${row.status} ${row.method}`
            .toLowerCase()
            .includes(orderQuery.toLowerCase()) &&
          (orderStatusFilter === "ทั้งหมด" ||
            row.status === orderStatusFilter),
      ),
    [dateFilteredOrders, orderQuery, orderStatusFilter],
  );
  const ordersForScreen = liveDataMode && activeScreen === "orders"
    ? liveOrderPageRows
    : filteredOrders;
  const filteredWebhookEvents = useMemo(
    () =>
      webhookEvents.filter(
        (event) =>
          (webhookTypeFilter === "ทั้งหมด" ||
            event.type === webhookTypeFilter) &&
          (webhookStatusFilter === "ทั้งหมด" ||
            event.status === webhookStatusFilter),
      ),
    [webhookEvents, webhookTypeFilter, webhookStatusFilter],
  );
  const filteredStudents = useMemo(
    () =>
      students.filter((row) =>
        `${row.id} ${row.name} ${row.email} ${row.school}`
          .toLowerCase()
          .includes(studentQuery.toLowerCase()) &&
        (studentGradeFilter === "ทุกระดับชั้น" ||
          normalizeStudentEducation(row.grade) === studentGradeFilter) &&
        (studentStatusFilter === "ทุกสถานะ" || row.status === studentStatusFilter) &&
        (studentEntitlementFilter === "ทุกสิทธิ์" ||
          (studentEntitlementFilter === "มีสิทธิ์สอบ"
            ? row.entitlements > 0
            : row.entitlements === 0)),
      ),
    [students, studentQuery, studentGradeFilter, studentStatusFilter, studentEntitlementFilter],
  );

  const { financeChartData, financeChartMetrics } = useMemo(
    () => buildFinanceTrends(dateFilteredOrders, fromDate, toDate),
    [dateFilteredOrders, fromDate, toDate],
  );

  const isFullTgatRanking = selectedExamProduct?.id === "tgat-full";
  const rankingColumns = isFullTgatRanking
    ? ["TGAT1", "TGAT2", "TGAT3", "รวม"]
    : ["คะแนน"];
  const storedRankingRows = demoRankings
    .filter(
      (row) =>
        (!selectedExamProduct || selectedExamProduct.id === row.productId) &&
        (!row.examSet || row.examSet === answerKeySetName) &&
        (!selectedExamProduct || row.version === selectedExamProduct.version),
    )
    .sort((left, right) => right.score - left.score);
  const rankingExampleRows: RankingRow[] = buildRankingExampleRows(
    storedRankingRows,
    selectedExamProduct,
  );
  const rankingScoreForSelected = (
    row: (typeof rankingExampleRows)[number],
  ) => {
    if (storedRankingRows.length) return row.total;
    if (selectedExamProduct?.id === "tgat1") return Number(row.tgat1);
    if (selectedExamProduct?.id === "tgat2") return Number(row.tgat2);
    if (selectedExamProduct?.id === "tgat3") return Number(row.tgat3);
    if (selectedExamProduct?.id === "tgat23")
      return Number(row.tgat2) + Number(row.tgat3);
    return row.total;
  };
  const filteredRankingRows = rankingExampleRows.filter(
    (row) =>
      (rankingGradeFilter === "ทุกระดับชั้น" ||
        row.grade === rankingGradeFilter) &&
      (rankingProvinceFilter === "ทุกจังหวัด" ||
        row.province === rankingProvinceFilter) &&
      (rankingTimeFilter === "ทุกช่วงเวลา" ||
        row.submittedAt === rankingTimeFilter),
  );
  const isScopedSetResults =
    activeScreen === "exam-management" && embedded && examTab === "results";
  const selectedResultScoreMaximum =
    isScopedSetResults && selectedExamProductId === "tgat23" ? 200 : 100;
  const resultScoreForRow = (row: ResultOverviewRow) => {
    if (!isScopedSetResults) return row.total;
    if (selectedExamProductId === "tgat1") return Number(row.tgat1);
    if (selectedExamProductId === "tgat2") return Number(row.tgat2);
    if (selectedExamProductId === "tgat3") return Number(row.tgat3);
    if (selectedExamProductId === "tgat23") return Number(row.tgat2) + Number(row.tgat3);
    return row.total;
  };
  const normalizedResultSearch = resultSearch.trim().toLocaleLowerCase("th");
  const isLiveResultsScreen = liveDataMode && (activeScreen === "results" || isScopedSetResults);
  const filteredResultRows = isLiveResultsScreen
    ? liveResultsPage?.rows ?? []
    : composedResultRows.filter((row) => {
    const submittedDate = thaiResultDateKey(row.submittedAt);
    const matchesSearch =
      !normalizedResultSearch ||
      [row.student, row.id, row.product, row.packageName, row.set]
        .join(" ")
        .toLocaleLowerCase("th")
        .includes(normalizedResultSearch);
    return (
      matchesSearch &&
      (isScopedSetResults ||
        resultProductFilter === "ทุกประเภทสอบ" ||
        row.product === resultProductFilter) &&
      (isScopedSetResults || resultSetFilter === "ทุกชุด" ||
        row.set === resultSetFilter) &&
      (isScopedSetResults || resultPackageFilter === "ทุกแพ็กเกจ" ||
        row.packageName === resultPackageFilter) &&
      (resultGradeFilter === "ทุกระดับชั้น" ||
        row.grade === resultGradeFilter) &&
      (resultProvinceFilter === "ทุกจังหวัด" ||
        row.province === resultProvinceFilter) &&
      (resultStatusFilter === "ทุกสถานะ" ||
        row.status === resultStatusFilter) &&
      (!resultDateFrom || submittedDate >= resultDateFrom) &&
      (!resultDateTo || submittedDate <= resultDateTo)
    );
  });
  const averageResultScore = isLiveResultsScreen
    ? liveResultsPage?.report.averageScore ?? null
    : filteredResultRows.length
    ? filteredResultRows.reduce((sum, row) => sum + resultScoreForRow(row), 0) /
      filteredResultRows.length
    : 0;
  const highestResultScore = isLiveResultsScreen
    ? liveResultsPage?.report.highestScore ?? null
    : filteredResultRows.length
    ? Math.max(...filteredResultRows.map(resultScoreForRow))
    : null;
  const successfulResultCount = isLiveResultsScreen
    ? "—"
    : filteredResultRows.filter((row) => row.status === "ส่งสำเร็จ").length;

  const updateFixtureAttempts = async (update: (row: DemoAttempt) => DemoAttempt) => {
    try { await mapAdminFixtureAttempts(attempts, update); return true; }
    catch { toast.error("ไม่สามารถบันทึกประวัติสอบได้ กรุณาลองอีกครั้ง"); return false; }
  };

  const persistLiveStudent = async (student: DemoStudent, profile: import("./admin/student-model").AdminStudentProfile, status?: DemoStudent["status"]) => {
    try {
      const result = await updateAdminStudentApi(student.id, { ...profile, ...(status ? { status } : {}) });
      setLiveStudents((current) => current.map((row) => row.id === student.id ? result.data : row));
      return true;
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "บันทึกข้อมูลผู้เรียนไม่สำเร็จ");
      return false;
    }
  };

  const toggleLiveAdminMembership = async (admin: DemoAdmin, isActive: boolean) => {
    try {
      await patchAdminAccessApi({ kind: "membership", membershipId: admin.id, isActive });
      const reloaded = await refreshLiveAdminAccess();
      if (!reloaded) {
        toast.error("บันทึกสถานะแล้ว แต่โหลดข้อมูลผู้ดูแลล่าสุดไม่สำเร็จ");
        return false;
      }
      return true;
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "เปลี่ยนสถานะผู้ดูแลไม่สำเร็จ");
      return false;
    }
  };

  const saveLiveAdminRolePermissions = async (roleName: string, permissions: RolePermissions[string]) => {
    const role = liveAdminAccess?.roles.find((item) => item.name === roleName);
    if (!role) {
      toast.error("ไม่พบบทบาทในข้อมูล WebB ที่บันทึกจริง");
      return false;
    }
    try {
      await patchAdminAccessApi({ kind: "role", roleId: role.id, permissions });
      const reloaded = await refreshLiveAdminAccess();
      if (!reloaded) {
        toast.error("บันทึกสิทธิ์แล้ว แต่โหลดข้อมูลบทบาทล่าสุดไม่สำเร็จ");
        return false;
      }
      return true;
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "บันทึกสิทธิ์ผู้ดูแลไม่สำเร็จ");
      return false;
    }
  };

  const searchLiveAdminAccounts = async (query: string, roleId: string) => {
    const result = await fetchAdminAccessApi({ q: query, roleId });
    return result.availableUsers || [];
  };

  const addLiveAdminMembership = async (userId: string, roleId: string) => {
    try {
      await createAdminMembershipApi(userId, roleId);
      const reloaded = await refreshLiveAdminAccess();
      if (!reloaded) {
        toast.error("เพิ่มสมาชิกแล้ว แต่โหลดข้อมูลผู้ดูแลล่าสุดไม่สำเร็จ");
        return false;
      }
      return true;
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "เพิ่มผู้ดูแลไม่สำเร็จ");
      return false;
    }
  };

  const checkStudentHasTransactions = (student: DemoStudent) => {
    if (student.hasActivity !== undefined) return student.hasActivity;
    if (student.entitlements > 0) return true;
    const nameMatches = (name?: string) => name && name.toLowerCase() === student.name.toLowerCase();
    const userMatches = (username?: string) => student.username && username && username.toLowerCase() === student.username.toLowerCase();
    const hasOrder = orders.some((order) => nameMatches(order.student) || userMatches(order.username));
    if (hasOrder) return true;
    const hasAttempt = attempts.some((att) => nameMatches(att.student) || userMatches(att.username));
    if (hasAttempt) return true;
    const hasPurchase = demoPurchases.some(
      (p) => userMatches(p.profileSnapshot?.username) || (p.profileSnapshot?.email && p.profileSnapshot.email.toLowerCase() === student.email.toLowerCase())
    );
    return hasPurchase;
  };

  const deleteStudent = async (student: DemoStudent) => {
    const hasTransactions = checkStudentHasTransactions(student);
    if (hasTransactions) {
      toast.error("ไม่สามารถลบผู้เรียนที่มีประวัติการทำรายการได้ กรุณาใช้การระงับบัญชีแทน");
      return;
    }
    const confirmed = await confirmWebBAction({
      title: "ลบข้อมูลผู้เรียน",
      text: `ต้องการลบข้อมูลของ ${student.name} หรือไม่? บัญชีจะถูกลบออกจากระบบอย่างถาวร`,
      confirmText: "ลบข้อมูล",
    });
    if (!confirmed) return;

    if (liveDataMode) {
      try {
        await deleteAdminStudentApi(student.id);
        setLiveStudents((current) => current.filter((row) => row.id !== student.id));
        void refreshLiveStudents();
        logAction("ลบข้อมูลผู้เรียนออกจากระบบ", student.id, "none");
        toast.success("ลบข้อมูลผู้เรียนสำเร็จ");
      } catch (error) {
        toast.error(error instanceof Error ? error.message : "ลบข้อมูลผู้เรียนไม่สำเร็จ");
      }
      return;
    }
    if (canonicalStudents.some((row) => row.id === student.id)) {
      await removeDemoStudent(student.id);
      logAction("ลบข้อมูลผู้เรียนออกจากระบบ", student.id, "none");
      toast.success("ลบข้อมูลผู้เรียนสำเร็จ");
      return;
    }
    return deleteAdminStudent({
      student,
      setStudents,
      setOrders,
      attempts,
      tickets,
      setDemoPurchases,
      setDemoRankings,
      logAction,
      hasTransactions,
    });
  };

  const grantManualEntitlement = (
    student: DemoStudent,
    productId = selectedExamProduct?.id || "tgat-full",
    examSet = selectedExamSet?.name || "A",
    examStatus: DemoPurchase["examStatus"] = "available",
  ) => {
    if (canonicalStudents.some((row) => row.id === student.id)) { toast.info("บัญชีผู้เรียนนี้จัดการจากข้อมูลผู้เรียน"); return; }
    return grantAdminManualEntitlement({
      student,
      productId,
      examSet,
      examStatus,
      selectedExamProduct,
      setDemoPurchases,
      setStudents,
      setEntitlementModalOpen,
      logAction,
    });
  };

  const revokeManualEntitlement = (
    student: DemoStudent,
    productId = selectedExamProduct?.id || "tgat-full",
    examSet = selectedExamSet?.name || "A",
  ) => {
    if (canonicalStudents.some((row) => row.id === student.id)) { toast.info("บัญชีผู้เรียนนี้จัดการจากข้อมูลผู้เรียน"); return; }
    return revokeAdminManualEntitlement({
      student,
      productId,
      examSet,
      setDemoPurchases,
      setStudents,
      logAction,
    });
  };

  const updateMockPurchaseForOrder = (order: DemoOrder, status: DemoOrder["status"]) =>
    updateAdminMockPurchaseForOrder({
      order,
      status,
      students,
      selectedExamProduct,
      setDemoPurchases,
    });

  function handleHomeCoverUpload(file: File | undefined, onReady: (src: string) => void) {
    if (!file) return;
    void compressHomeCover(file)
      .then(onReady)
      .catch((error: unknown) => {
        toast.error(error instanceof Error ? error.message : "อัปโหลดรูปภาพไม่สำเร็จ");
      });
  }

  const saveExamDocument = async (examVersionId?: string): Promise<string | void> => {
    if (isWebbLiveMode()) {
      if (!pendingExamFile) { toast.error("เลือกไฟล์ PDF ก่อนบันทึก"); return; }
      const matchesProductSet = Boolean(
        selectedExamProduct && selectedExamSet &&
        isProductBoundToExamSet(selectedExamProduct, selectedExamSet) &&
        (activeScreen !== "trial-exams" || selectedExamProduct.examSetId === selectedExamSet.id),
      );
      if (!matchesProductSet || !selectedExamProduct || !selectedExamSet) {
        toast.error("เลือก Product และ Exam Set ที่สัมพันธ์กันก่อนบันทึก PDF");
        return;
      }
      try {
        const definitions = await fetchAdminExamPartsApi(selectedExamSet.id);
        const requiredParts = buildPdfDraftPartSnapshots(selectedExamProduct.requiredPartIds || [], definitions);
        if (activeScreen === "trial-exams" && requiredParts.length < 1) {
          throw new Error("ข้อสอบทดลองต้องมี Required Part จากชุดนี้ก่อนบันทึก PDF");
        }
        const selectedPart = requiredParts.find((part) =>
          part.partId === selectedDocumentPartId || part.partCode === selectedDocumentPartId,
        ) || (requiredParts.length > 0 ? requiredParts[0] : undefined);
        if (!selectedPart) throw new Error("เลือก Part ของ PDF จากรายการ Product ก่อนบันทึก");

        const versions = await refreshExamVersions(selectedExamSet.id, selectedExamProduct.id);
        const selectedExisting = examVersionId
          ? versions.find((version) => version.manifest.examVersionId === examVersionId && version.manifest.status === "draft") ?? null
          : null;
        const selectedExistingHasPdfPart = Boolean(
          selectedExisting?.manifest.parts?.some(
            (part) =>
              (part.partId === selectedPart.partId || part.partCode === selectedPart.partCode) &&
              part.contentMode === "pdf",
          ),
        );
        const reusableDraft = findMatchingPdfDraftVersion(
          versions,
          selectedExamProduct.id,
          selectedExamSet.id,
          requiredParts.map((part) => part.partId),
        );
        const version =
          (selectedExistingHasPdfPart ? selectedExisting : null) ||
          reusableDraft ||
          selectedExisting ||
          await createExamVersionDraft({
            productId: selectedExamProduct.id,
            examSetId: selectedExamSet.id,
            versionLabel: `${selectedExamSet.name} · Draft ${versions.length + 1}`,
            parts: requiredParts,
          });
        const versionPart =
          version.manifest.parts?.find(
            (part) =>
              (part.partId === selectedPart.partId || part.partCode === selectedPart.partCode) &&
              part.contentMode === "pdf",
          ) ||
          version.manifest.parts?.find(
            (part) => part.partId === selectedPart.partId || part.partCode === selectedPart.partCode,
          ) ||
          version.manifest.parts?.find((part) => part.contentMode === "pdf") ||
          selectedPart;

        const artifactRef = await uploadAdminExamArtifactApi(pendingExamFile, version.manifest.examVersionId, versionPart.partId);
        await refreshExamVersions(selectedExamSet.id, selectedExamProduct.id);
        setExamDocuments((current) => [{
          id: artifactRef.id,
          productId: selectedExamProduct.id,
          examSetId: selectedExamSet.id,
          examVersionId: version.manifest.examVersionId,
          trial: activeScreen === "trial-exams",
          productName: selectedExamProduct.name,
          examSet: selectedExamSet.name,
          sectionId: versionPart.partId,
          sectionTitle: versionPart.title,
          name: pendingExamFile.name,
          size: pendingExamFile.size,
          status: "รอตรวจ",
          addedAt: formatThaiDateTimeValue(new Date()),
          artifactRef,
        }, ...current.filter((document) => document.id !== artifactRef.id)]);
        setPendingExamFile(null);
        toast.success(`บันทึก PDF ใน ${version.manifest.versionLabel} · ${versionPart.title} แล้ว`);
        return version.manifest.examVersionId;
      } catch (error) {
        toast.error(error instanceof Error ? error.message : "บันทึก PDF ใน Draft ไม่สำเร็จ");
        return;
      }
    }
    const selectedPlan = selectedExamSet
      ? getManagedExamPlan(selectedExamProductId, selectedExamSet.name, selectedExamSet.sectionIds)
      : null;
    const partId = selectedPlan?.sections.some((part) => part.id === selectedDocumentPartId)
      ? selectedDocumentPartId
      : selectedPlan?.sections[0]?.id || "";
    const version = examVersionId ? getExamVersion(examVersionId) : null;
    if (!version || version.productId !== selectedExamProductId ||
      version.manifest.examSetId !== selectedExamSetId || version.manifest.status !== "draft") {
      toast.error("เลือก Draft Version ที่ตรงกับ Product และ Exam Set ก่อนบันทึก PDF");
      return;
    }
    return saveAdminExamDocument({
      pendingExamFile,
      examProducts,
      selectedExamProductId,
      getManagedExamPlan,
      selectedDocumentPartId: partId,
      activeScreen,
      selectedExamSet,
      selectedExamSetId,
      selectedExamVersion: {
        id: version.manifest.examVersionId,
        productId: version.productId,
        examSetId: version.manifest.examSetId,
        status: version.manifest.status,
      },
      setExamDocuments,
      setExamSets,
      setProducts,
      setPendingExamFile,
      logAction,
    });
  };

  const simulateWebhook = () =>
    simulateAdminWebhook({
      dateFilteredOrders,
      setWebhookEvents,
      logAction,
    });

  const checkPaymentProvider = () =>
    checkAdminPaymentProvider({
      paymentProvider,
      setWebhookEvents,
      logAction,
    });

  function selectManagedExamProduct(productId: string) {
    setSelectedExamProductId(productId);
    setLiveResultsPageNumber(1);
    const set = examSets.find(
      (item) => item.productId === productId && item.name === "A",
    );
    if (set) setSelectedExamSetId(set.id);
    setPendingExamFile(null);
    updateExamRouteState({ product: productId, set: set?.id });
  }

  function selectTrialExamSet(productId: string, examSetId: string) {
    setSelectedExamProductId(productId);
    setSelectedExamSetId(examSetId);
    setPendingExamFile(null);
    updateExamRouteState({ product: productId, set: examSetId });
  }

  function openProductPricing(productId: string) {
    const set = examSets.find(
      (item) => item.productId === productId && item.name === "A",
    );
    setSelectedExamProductId(productId);
    if (set) setSelectedExamSetId(set.id);
    setPendingExamFile(null);
    setExamViewState("detail");
    setExamTabState("offers");
    updateExamRouteState({
      product: productId,
      set: set?.id,
      view: "detail",
      tab: "offers",
    });
  }

  const saveSolutionDraft = (event: FormEvent<HTMLFormElement>) =>
    saveSolutionDraftAction({
      event,
      solutionDraft,
      answerKeySetName,
      getManagedExamPlan,
      setSolutionDraft,
      logAction,
    });

  const exportOrders = async () => {
    if (liveDataMode) {
      const params = new URLSearchParams();
      if (fromDate) params.set("from", fromDate);
      if (toDate) params.set("to", toDate);
      if (activeScreen !== "finance") {
        if (orderQuery.trim()) params.set("q", orderQuery.trim());
        if (orderStatusFilter !== "ทั้งหมด") params.set("status", orderStatusFilter);
      }
      try {
        const response = await fetch(`/api/webb/admin/orders/export?${params}`, { credentials: "same-origin", cache: "no-store" });
        if (!response.ok) throw new Error((await response.json().catch(() => null))?.error || "ส่งออก Orders ไม่สำเร็จ");
        const url = URL.createObjectURL(await response.blob());
        const link = document.createElement("a");
        link.href = url;
        link.download = "webb-orders.csv";
        link.click();
        window.setTimeout(() => URL.revokeObjectURL(url), 1_000);
      } catch (error) {
        toast.error(error instanceof Error ? error.message : "ส่งออก Orders ไม่สำเร็จ");
      }
      return;
    }
    downloadCsv(
      "web-b-demo-orders.csv",
      [
        "เลขคำสั่งซื้อ",
        "ผู้เรียน",
        "สินค้า",
        "ราคาสินค้า",
        "ยอดเรียกเก็บรวม Payso",
        "ส่วนเพิ่มในยอดชำระ",
        "ค่าบริการ Payso ก่อน VAT",
        "VAT 7% ของค่าบริการ",
        "ยอดรับสุทธิ",
        "วิธีชำระ",
        "สถานะ",
      ],
      filteredOrders.map((r) => {
        const fee = paysoFeeBreakdown(r);
        return [r.ref, r.student, r.product, r.base, r.charged, r.charged - r.base, fee.feeBeforeVat, fee.vat, r.charged - fee.totalDeduction, r.method, r.status];
      }),
    );
  };

  const settingsTabs = (
    <nav className="flex flex-wrap gap-2" aria-label="ตั้งค่าระบบและผู้ดูแล">
      <Link
        href="/webb/admin/settings"
        aria-current={activeScreen === "settings" ? "page" : undefined}
        className={`rounded-xl px-4 py-2.5 text-sm font-semibold ${activeScreen === "settings" ? "bg-[#211d4f] text-white" : "border border-slate-200 bg-white text-slate-700"}`}
      >
        ตั้งค่าระบบ
      </Link>
      <Link
        href="/webb/admin/admins"
        aria-current={activeScreen === "admins" ? "page" : undefined}
        className={`rounded-xl px-4 py-2.5 text-sm font-semibold ${activeScreen === "admins" ? "bg-[#211d4f] text-white" : "border border-slate-200 bg-white text-slate-700"}`}
      >
        ผู้ดูแลและสิทธิ์
      </Link>
    </nav>
  );
  const orderTabs = (
    <nav aria-label="คำสั่งซื้อและการชำระเงิน" className="flex shrink-0 flex-nowrap gap-2">
      <Link
        href="/webb/admin/orders"
        aria-current={orderTab === "orders" ? "page" : undefined}
        className={`rounded-xl px-4 py-2.5 text-sm font-semibold ${orderTab === "orders" ? "bg-[#211d4f] text-white" : "border border-slate-200 bg-white text-slate-700"}`}
      >
        คำสั่งซื้อ
      </Link>
      <Link
        href="/webb/admin/payments"
        aria-current={orderTab === "payments" ? "page" : undefined}
        className={`rounded-xl px-4 py-2.5 text-sm font-semibold ${orderTab === "payments" ? "bg-[#211d4f] text-white" : "border border-slate-200 bg-white text-slate-700"}`}
      >
        ดูการชำระเงิน
      </Link>
    </nav>
  );

  const restrictExamTabs = activeScreen === "exam-management" && !embedded && activeRole !== "Super Admin";
  const tabResource = managedExamTabResource[examTab];
  if (restrictExamTabs && examTab !== "overview" && tabResource && rolePermissions[activeRole]?.[tabResource]?.view !== true) {
    setExamTabState("overview");
  }
  useEffect(() => {
    if (!restrictExamTabs) return;
    const tab = new URL(window.location.href).searchParams.get("tab") as ExamTab | null;
    const resource = tab && managedExamTabResource[tab];
    if (tab !== "overview" && resource && rolePermissions[activeRole]?.[resource]?.view !== true) {
      updateExamRouteState({ tab: "overview" });
    }
  }, [restrictExamTabs, activeRole, rolePermissions, examTab, updateExamRouteState]);

  useEffect(() => {
    if (!embedded || !initialExamTab) return;
    if (externalExamTabRef.current === initialExamTab) return;
    externalExamTabRef.current = initialExamTab;
    setExamTab(initialExamTab as ExamTab);
  }, [embedded, initialExamTab]);

  const examTabs: { id: ExamTab; label: string }[] =
    activeScreen === "exam-management"
      ? (
          [
            { id: "overview", label: "ภาพรวมชุด A" },
            { id: "content", label: "ข้อสอบและเฉลย" },
            { id: "offers", label: "รูปแบบการเปิดใช้" },
            { id: "access", label: "สิทธิ์และคำร้อง" },
            { id: "activity", label: "การเข้าสอบ" },
            { id: "results", label: "ผลสอบและ Ranking" },
            { id: "solutions", label: "สื่อเฉลย" },
          ] as { id: ExamTab; label: string }[]
        ).filter(
          (tab) =>
            activeRole === "Super Admin" ||
            tab.id === "overview" ||
            rolePermissions[activeRole]?.[
              managedExamTabResource[tab.id] || "exams"
            ]?.view === true,
        )
      : activeScreen === "trial-exams"
        ? [{ id: "content", label: "เอกสารและเฉลย" }]
        : [
            { id: "overview", label: "ข้อมูลชุด" },
            { id: "content", label: "ข้อสอบและเฉลย" },
            { id: "access", label: "สิทธิ์และคำร้อง" },
            { id: "activity", label: "ประวัติสอบและผลสอบ" },
            { id: "solutions", label: "สื่อเฉลย" },
          ];
  const canManageExamContent =
    activeRole === "Super Admin" ||
    rolePermissions[activeRole]?.exams?.view === true;

  return (
    <AdminScreenContext.Provider
      value={{
        screen: activeScreen,
        orderTab,
        examView,
        examTab,
        rolePermissions,
        embedded,
      }}
    >
      <div
        className={
          embedded
            ? "flex-1 min-h-0 flex flex-col h-full text-slate-900"
            : `${activeScreen === "overview" ? "-mt-6 " : ""}space-y-7 text-slate-900`
        }
      >
        <AdminExamManagementHeader
          activeScreen={activeScreen}
          initialFamilyId={initialFamilyId}
          embedded={embedded}
          hideProductSelector={hideProductSelector}
          offerTable={offerTable}
          examTab={examTab}
          setExamTab={setExamTab}
          examTabs={examTabs}
          publishedResults={publishedResults}
          selectedExamProductId={selectedExamProductId}
          selectManagedExamProduct={selectManagedExamProduct}
          examProducts={examProducts}
          products={products}
          examSets={examSets}
          hasExamFileForSet={hasExamFileForSet}
          canManageExamContent={canManageExamContent}
          onStepChange={onStepChange}
          examView={examView}
          setExamView={setExamView}
          selectedExamProduct={selectedExamProduct}
          setPendingExamFile={setPendingExamFile}
        />

        <AdminDetailModal detail={detail} onClose={() => setDetail(null)} />

        <AdminEntitlementGrantModal
          open={entitlementModalOpen}
          onClose={() => setEntitlementModalOpen(false)}
          selectedExamProduct={selectedExamProduct}
          selectedExamSet={selectedExamSet}
          students={students}
          entitlementStudentId={entitlementStudentId}
          setEntitlementStudentId={setEntitlementStudentId}
          newEntitlementStatus={newEntitlementStatus}
          setNewEntitlementStatus={setNewEntitlementStatus}
          onGrant={grantManualEntitlement}
        />

        <AdminOverviewScreen
          orders={orders}
          students={students}
          tickets={tickets}
          pendingTicketCount={liveDataMode ? liveDashboardPendingTickets : undefined}
          pendingOrderCount={liveDataMode ? liveDashboardPendingOrders : undefined}
          heldResultCount={liveDataMode ? liveDashboardHeldResults : undefined}
          attempts={attempts}
          products={products}
          onOrderDetail={(order) => setDetail({ type: "order", value: order })}
        />

        <AdminStudentsScreen
          students={students}
          filteredStudents={filteredStudents}
          studentQuery={studentQuery}
          setStudentQuery={(value) => { setStudentQuery(value); setLiveStudentPage(0); }}
          studentGradeFilter={studentGradeFilter}
          setStudentGradeFilter={(value) => { setStudentGradeFilter(value); setLiveStudentPage(0); }}
          studentStatusFilter={studentStatusFilter}
          setStudentStatusFilter={(value) => { setStudentStatusFilter(value); setLiveStudentPage(0); }}
          studentEntitlementFilter={studentEntitlementFilter}
          setStudentEntitlementFilter={(value) => { setStudentEntitlementFilter(value); setLiveStudentPage(0); }}
          loading={liveDataMode && liveStudentsLoading}
          loadError={liveDataMode ? liveStudentsError : ""}
          onReloadStudents={() => { void refreshLiveStudents(); }}
          serverPagination={liveDataMode ? {
            ...liveStudentPagination,
            onPageChange: setLiveStudentPage,
            onPageSizeChange: (pageSize) => { setLiveStudentPage(0); setLiveStudentPageSize(pageSize); },
          } : undefined}
          canCreate={true}
          canEdit={true}
          onAddStudent={async (profile, initialPassword) => {
            if (liveDataMode) {
              try {
                const result = await createAdminStudentApi(profile, initialPassword);
                setLiveStudents((current) => [result.data, ...current.filter((student) => student.id !== result.data.id)]);
                return true;
              } catch (error) {
                toast.error(error instanceof Error ? error.message : "สร้างบัญชีผู้เรียนไม่สำเร็จ");
                return false;
              }
            }
            const duplicate = fixtureStudents.some((row) => row.email.toLowerCase() === profile.email || row.username?.toLowerCase() === profile.username.toLowerCase() || row.citizenId === profile.citizenId);
            if (duplicate) { toast.error("อีเมล ชื่อผู้ใช้ หรือเลขประจำตัวประชาชนนี้มีในรายการแล้ว"); return false; }
            void addAdminStudent({ profile, setStudents, logAction });
            return true;
          }}
          onEditStudent={async (student, profile) => {
            if (liveDataMode) {
              const saved = await persistLiveStudent(student, profile);
              if (saved) logAction("แก้ไขข้อมูลผู้เรียน", student.id, "none");
              return saved;
            }
            if (canonicalStudents.some((row) => row.id === student.id)) { toast.info("บัญชี Live ต้องแก้ไขผ่าน Live Student API"); return false; }
            const duplicate = fixtureStudents.some((row) => row.id !== student.id && (row.email.toLowerCase() === profile.email || row.username?.toLowerCase() === profile.username.toLowerCase() || row.citizenId === profile.citizenId));
            if (duplicate) { toast.error("อีเมล ชื่อผู้ใช้ หรือเลขประจำตัวประชาชนนี้มีในรายการแล้ว"); return false; }
            setStudents((current) => current.map((row) => row.id === student.id ? { ...row, name: `${profile.firstName} ${profile.lastName}`, username: profile.username,
              citizenId: profile.citizenId, firstName: profile.firstName, lastName: profile.lastName, email: profile.email, phone: profile.phone,
              province: profile.province, school: profile.school, grade: profile.education, education: profile.education } : row));
            logAction("แก้ไขข้อมูลผู้เรียน", student.id, "none");
            return true;
          }}
          onDetail={(student) => {
            setDetail({ type: "student", value: student });
            logAction("เปิดดูโปรไฟล์ผู้เรียน", student.id, "none");
          }}
          onToggleStatus={(student) => {
            if (liveDataMode) {
              const status: DemoStudent["status"] = student.status === "ใช้งาน" ? "ระงับ" : "ใช้งาน";
              void persistLiveStudent(student, {
                username: student.username || "", citizenId: student.citizenId || "", firstName: student.firstName || student.name.split(" ")[0] || "",
                lastName: student.lastName || student.name.split(" ").slice(1).join(" "), email: student.email, phone: student.phone || "",
                province: student.province || "", school: student.school || "", education: student.education || student.grade,
              }, status).then((saved) => { if (saved) logAction(status === "ระงับ" ? "ระงับบัญชีผู้เรียน" : "เปิดใช้บัญชีผู้เรียน", student.id); });
              return;
            }
            if (canonicalStudents.some((row) => row.id === student.id)) { toast.info("บัญชีผู้เรียนนี้จัดการจากข้อมูลผู้เรียน"); return; }
            const status: DemoStudent["status"] = student.status === "ใช้งาน" ? "ระงับ" : "ใช้งาน";
            setStudents((current) => current.map((row) => row.id === student.id ? { ...row, status } : row));
            logAction(status === "ระงับ" ? "ระงับบัญชีผู้เรียน" : "เปิดใช้บัญชีผู้เรียน", student.id);
          }}
          onDelete={deleteStudent}
          hasTransactions={checkStudentHasTransactions}
        />

        <div
          className={
            offerTable && examView === "detail"
              ? "fixed inset-0 z-[130] flex items-center justify-center bg-slate-950/60 p-3 sm:p-6"
              : undefined
          }
          onMouseDown={(event) => {
            if (
              offerTable &&
              examView === "detail" &&
              event.target === event.currentTarget
            )
              setExamView("table");
          }}
        >
          <div
            role={offerTable && examView === "detail" ? "dialog" : undefined}
            aria-modal={offerTable && examView === "detail" ? true : undefined}
            className={
              offerTable && examView === "detail"
                ? "max-h-[94vh] w-full max-w-5xl overflow-y-auto rounded-2xl bg-white p-4 shadow-2xl sm:p-6"
                : undefined
            }
          >
            {offerTable && examView === "detail" && (
              <div className="mb-4 flex items-center justify-between border-b border-slate-200 pb-3">
                <h2 className="text-lg font-bold">
                  ตั้งค่า {selectedExamProduct?.name}{selectedExamSet?.name && ` · ชุด ${selectedExamSet.name}`}
                </h2>
                <button
                  type="button"
                  onClick={() => setExamView("table")}
                  className="rounded-xl border border-slate-200 px-3 py-2 text-sm font-semibold"
                  aria-label="ปิดหน้าตั้งค่า"
                >
                  ปิด <LuX aria-hidden="true" className="size-4" />
                </button>
              </div>
            )}
            <WebBAdminProductsScreen
              model={{
                offerTable,
                activeScreen,
                initialFamilyId,
                selectedExamProduct,
                examView,
                selectedExamSet,
                openSales,
                updateProduct,
                createProduct,
                liveCatalog,
                catalogReady,
                allExamProducts: products,
                examSets,
                visibleExamProducts,
                examSummary,
                setSelectedExamProductId,
                setExamView,
                setExamTab,
                setPendingExamFile,
                logAction,
                selectManagedExamProduct,
                selectTrialExamSet,
                deleteProduct,
                createTrialOffering,
                setTrialOfferingStatus,
                openProductPricing,
              }}
            />
          </div>
        </div>

        <WebBAdminContentScreen
          model={{
            activeScreen,
            embedded,
            hideSetPartSettings,
            selectedExamProduct,
            selectedExamSet,
            sectionSettingsDraft,
            settingsParts,
            settingsPartId,
            setSelectedLiveSettingsPartId,
            saveSectionSettings,
            setSectionSettingsDraft,
            hasActiveAttempt,
            getManagedExamPlan,
            selectedDocumentPartId,
            setSelectedDocumentPartId,
            setPendingExamFile,
            pendingExamFile,
            saveExamDocument,
            examDocuments,
            setExamDocuments,
            setExamSets,
            setProducts,
            logAction,
            answerKeyProductId,
            selectedTgatPartIndex,
            tgatQuestionRanges,
            isTgat3Product,
            tgat3Rules,
            answerKeyQuestionNumberOffset,
            answerKeyPlan,
            answerEntryLocked,
            setTgat3Rules,
            setAnswerKey,
            setAnswerScoringRules,
            setReviewedAnswers,
            answerKey,
            reviewedAnswers,
            answerScoringRules,
            showPartialScoreColumn,
            answerKeySetName,
            admins,
            activeRole,
            canAddVersion: activeRole === "Super Admin" || rolePermissions[activeRole]?.exams?.add === true,
            canEditVersion: activeRole === "Super Admin" || rolePermissions[activeRole]?.exams?.edit === true,
            canReviewVersion: liveDataMode
              ? liveAdminAccess?.roles.some((role) => role.name === activeRole &&
                (role.key === "super-admin" || role.permissions.exams?.review === true || role.permissions.exams?.approve === true)) === true
              : activeRole === "Super Admin" || rolePermissions[activeRole]?.exams?.approve === true,
            canPublishVersion: liveDataMode
              ? liveAdminAccess?.roles.some((role) => role.name === activeRole &&
                (role.key === "super-admin" || role.permissions.exams?.publish === true)) === true
              : activeRole === "Super Admin" || rolePermissions[activeRole]?.exams?.approve === true,
          }}
        />

        <AdminOrdersScreen
          orderTabs={orderTabs}
          exportOrders={exportOrders}
          fromDate={fromDate}
          setFromDate={(value) => { setFromDate(value); setLiveOrderPage(0); }}
          toDate={toDate}
          setToDate={(value) => { setToDate(value); setLiveOrderPage(0); }}
          orderQuery={orderQuery}
          setOrderQuery={(value) => { setOrderQuery(value); setLiveOrderPage(0); }}
          orderStatusFilter={orderStatusFilter}
          setOrderStatusFilter={(value) => { setOrderStatusFilter(value); setLiveOrderPage(0); }}
          filteredOrders={ordersForScreen}
          orders={orders}
          serverPagination={liveDataMode && activeScreen === "orders" && liveOrderPagination ? {
            totalItems: liveOrderPagination.total,
            pageSize: liveOrderPageSize,
            page: liveOrderPagination.page - 1,
            pageCount: Math.max(1, liveOrderPagination.totalPages),
            onPageChange: setLiveOrderPage,
            onPageSizeChange: (size) => { setLiveOrderPageSize(size); setLiveOrderPage(0); },
          } : undefined}
          onDetail={(order) => setDetail({ type: "order", value: order })}
          onSetStatus={async (order, status) => {
            if (liveDataMode) {
              if (!order.canonicalId || !["หมดอายุ", "ยกเลิก", "ไม่สำเร็จ"].includes(status)) { toast.error("คำสั่งซื้อนี้ไม่รองรับการเปลี่ยนสถานะดังกล่าว"); return; }
              try {
                const result = await updateAdminOrderApi(order.canonicalId, status);
                setClientOrders((current) => current.map((row) => row.canonicalId === result.data.canonicalId ? { ...row, status: result.data.status } : row));
                setLiveOrderRefresh((current) => current + 1);
              } catch (error) { toast.error(error instanceof Error ? error.message : "เปลี่ยนสถานะคำสั่งซื้อไม่สำเร็จ"); }
              return;
            }
            if (order.canonicalId) {
              if (!await setDemoOrderStatusById(order.canonicalId, status).catch(() => null)) toast.error("ไม่สามารถบันทึกสถานะรายการได้ กรุณาลองอีกครั้ง");
            } else setMockOrderStatus(order, status, setOrders, logAction);
          }}
          onRefund={async (order) => {
            const confirmed = await confirmWebBAction({
              title: "⚠️ ยืนยันการบังคับยกเลิกบิล (การกระทำอันตราย)",
              text: `คำเตือน: บิล ${order.ref} จะถูกบังคับยกเลิกและถอนสิทธิ์สอบทันที แม้ว่านักเรียนกำลังทำข้อสอบอยู่ รอบสอบที่ทำค้างจะถูกระงับทันที และระบบจะบันทึกประวัติผู้กดยกเลิกลงใน Audit Log\n\nคุณแน่ใจหรือไม่ว่าต้องการบังคับยกเลิกบิลนี้?`,
              confirmText: "บังคับยกเลิกบิล",
              danger: true,
            });
            if (!confirmed) return;
            if (liveDataMode) {
              if (!order.canonicalId) { toast.error("ไม่พบรหัสคำสั่งซื้อในระบบ"); return; }
              try {
                const result = await updateAdminOrderApi(order.canonicalId, "ยกเลิก");
                setClientOrders((current) => current.map((row) => row.canonicalId === result.data.canonicalId ? { ...row, status: result.data.status } : row));
                setLiveOrderRefresh((current) => current + 1);
                toast.success("ยกเลิกบิลและถอนสิทธิ์สอบสำเร็จ นักเรียนสามารถสั่งซื้อใหม่ได้แล้ว");
              } catch (error) { toast.error(error instanceof Error ? error.message : "ยกเลิกบิลไม่สำเร็จ"); }
              return;
            }
            if (order.canonicalId) {
              if (!await setDemoOrderStatusById(order.canonicalId, "ยกเลิก").catch(() => null)) toast.error("ไม่สามารถบันทึกการยกเลิกได้ กรุณาลองอีกครั้ง");
            } else refundMockOrder(order, { updatePurchase: updateMockPurchaseForOrder, setOrders, setStudents, logAction });
          }}
          allowRefund={true}
          dataError={liveOrderListError || adminOrderError}
        />

        <AdminPaymentsScreen
          orderTabs={orderTabs}
          paymentProvider={paymentProvider}
          checkPaymentProvider={checkPaymentProvider}
          webhookEvents={webhookEvents}
          filteredWebhookEvents={filteredWebhookEvents}
          webhookTypeFilter={webhookTypeFilter}
          setWebhookTypeFilter={setWebhookTypeFilter}
          webhookStatusFilter={webhookStatusFilter}
          setWebhookStatusFilter={setWebhookStatusFilter}
          onRecheck={(eventId) => {
            setWebhookEvents((current) => current.map((event) => event.id === eventId ? { ...event, status: "ตรวจซ้ำแล้ว · ไม่สร้างสิทธิ์ซ้ำ" } : event));
            logAction("จำลองตรวจ Webhook ซ้ำ", eventId);
          }}
        />

        <AdminEntitlementsScreen
          isExamManagement={activeScreen === "exam-management"}
          selectedExamProduct={selectedExamProduct}
          selectedExamSet={selectedExamSet}
          demoPurchases={demoPurchases}
          entitlementStatusFilter={entitlementStatusFilter}
          setEntitlementStatusFilter={setEntitlementStatusFilter}
          students={students}
          onAddEntitlement={() => setEntitlementModalOpen(true)}
          onRevoke={revokeManualEntitlement}
          liveMode={liveDataMode}
          liveLoading={liveEntitlementsLoading}
          liveError={liveEntitlementsError}
        />

        <AdminApprovalsScreen
          isExamManagement={activeScreen === "exam-management"}
          isDetail={examView === "detail"}
          selectedExamProduct={selectedExamProduct}
          canManage={activeRole === "Super Admin" || rolePermissions[activeRole]?.students?.approve === true}
        />

        <AdminAttemptsScreen
          scopedAttempts={scopedAttempts}
          attemptStatusFilter={attemptStatusFilter}
          setAttemptStatusFilter={(value) => { setAttemptStatusFilter(value); setLiveAttemptPage(0); }}
          searchQuery={liveDataMode ? attemptQuery : undefined}
          onSearchQueryChange={liveDataMode ? (value) => { setAttemptQuery(value); setLiveAttemptPage(0); } : undefined}
          serverPagination={liveDataMode && activeScreen === "attempts" ? {
            ...liveAttemptPagination,
            onPageChange: setLiveAttemptPage,
            onPageSizeChange: (pageSize) => { setLiveAttemptPageSize(pageSize); setLiveAttemptPage(0); },
          } : undefined}
          onDetail={(attempt) => {
            setDetail({ type: "attempt", value: attempt });
            logAction("เปิดบันทึกการเข้าสอบ", attempt.id, "none");
          }}
          onPause={async (attempt) => {
            if (liveDataMode) {
              if (!attempt.canonicalId) { toast.error("ไม่พบ Attempt ID จากฐานข้อมูล"); return; }
              try {
                await updateAdminAttemptApi(attempt.canonicalId);
                setLiveAttempts((current) => current.map((row) => row.id === attempt.id ? { ...row, resultPublished: false } : row));
                logAction("พักการแสดงผลสอบ", attempt.id);
              } catch (error) { toast.error(error instanceof Error ? error.message : "พักผลสอบไม่สำเร็จ"); }
              return;
            }
            const saved = await updateFixtureAttempts((row) => row.id === attempt.id ? {
              ...row,
              status: "ยกเลิก" as const,
              events: [...(row.events || []), {
                time: formatThaiDateTimeValue(new Date()),
                action: "พักผลสอบผิดปกติ",
                detail: "ผู้ดูแลระงับการแสดงผลสอบ",
              }],
            } : row);
            if (saved) logAction("พักผลสอบผิดปกติ", attempt.id);
          }}
        />

        <WebBAdminResultsScreen
          model={{
            isLiveResultsScreen,
            liveResultsLoading,
            liveResultsError,
            liveResultsPagination: liveResultsPage ? {
              totalItems: liveResultsPage.totalItems,
              pageSize: liveResultsPage.pageSize,
              page: liveResultsPage.page - 1,
              pageCount: liveResultsPage.pageCount,
              onPageChange: (page) => setLiveResultsPageNumber(page + 1),
              onPageSizeChange: (pageSize) => { setLiveResultsPageSize(pageSize); setLiveResultsPageNumber(1); },
            } : undefined,
            liveResultsTotal: liveResultsPage?.totalItems ?? 0,
            liveResultsPageData: liveResultsPage,
            isScopedSetResults,
            activeScreen,
            updateFixtureAttempts,
            selectedExamProduct,
            matchesSelectedExam,
            answerKeySetName,
            logAction,
            publishedResults,
            setPublishedResults,
            resultsView,
            setResultsView,
            resultSearch,
            setResultSearch,
            selectedExamProductId,
            selectManagedExamProduct,
            examProducts,
            resultProductFilter,
            setResultProductFilter,
            resultFilterOptions,
            resultSetFilter,
            setResultSetFilter,
            resultPackageFilter,
            setResultPackageFilter,
            resultGradeFilter,
            setResultGradeFilter,
            resultProvinceFilter,
            setResultProvinceFilter,
            resultStatusFilter,
            setResultStatusFilter,
            resultDateFrom,
            resultDateTo,
            setResultDateFrom,
            setResultDateTo,
            filteredResultRows,
            averageResultScore,
            selectedResultScoreMaximum,
            highestResultScore,
            successfulResultCount,
            setSelectedResultReport,
            filteredRankingRows,
            rankingGradeFilter,
            setRankingGradeFilter,
            rankingProvinceFilter,
            setRankingProvinceFilter,
            rankingExampleRows,
            rankingTimeFilter,
            setRankingTimeFilter,
            rankingColumns,
            isFullTgatRanking,
            rankingScoreForSelected,
            selectedResultReport,
            setSelectedResultPart,
            selectedResultPart,
          }}
        />

        <WebBAdminSolutionsScreen
          model={{
            activeScreen,
            loading: solutionsLoading,
            error: solutionsError,
            setSolutionDraft,
            selectedExamProduct,
            availableProducts: catalogProducts.filter((product) => !product.trial),
            availableExamSets: examSets,
            selectedExamProductId,
            setSelectedExamProductId,
            setSelectedExamSetId,
            embedded,
            selectedExamSet,
            scopedSolutions,
            setSelectedSolutionDetail,
            setSolutions,
            logAction,
          }}
        />

        <AdminSolutionModals
          activeScreen={activeScreen}
          solutionDraft={solutionDraft}
          setSolutionDraft={setSolutionDraft}
          saveSolutionDraft={saveSolutionDraft}
          maxQuestion={
            selectedExamProduct
              ? getManagedExamPlan(selectedExamProduct.id, answerKeySetName)
                  .questionCount
              : undefined
          }
          selectedSolutionDetail={selectedSolutionDetail}
          setSelectedSolutionDetail={setSelectedSolutionDetail}
        />

        <AdminFinanceScreen
          fromDate={fromDate}
          setFromDate={setFromDate}
          toDate={toDate}
          setToDate={setToDate}
          exportOrders={exportOrders}
          financeChartData={financeChartData}
          financeChartMetrics={financeChartMetrics}
          dateFilteredOrders={dateFilteredOrders}
          liveMode={liveDataMode}
          onOrderDetail={(order) => setDetail({ type: "order", value: order })}
        />

        <AdminUsersScreen
          admins={liveDataMode ? (liveAdminAccess ? mapLiveAdminMemberships(liveAdminAccess) : []) : admins}
          setAdmins={setAdmins}
          settingsTabs={settingsTabs}
          permissionRole={permissionRole}
          setPermissionRole={setPermissionRole}
          rolePermissionDraft={liveDataMode ? liveRolePermissionDraft : rolePermissionDraft}
          setRolePermissionDraft={liveDataMode ? setLiveRolePermissionDraft : setRolePermissionDraft}
          rolePermissions={liveDataMode ? liveRolePermissions : rolePermissions}
          setRolePermissions={setRolePermissions}
          activeRole={activeRole}
          logAction={logAction}
          liveMode={liveDataMode}
          liveLoading={liveDataMode && liveAdminAccessLoading}
          liveError={liveDataMode ? liveAdminAccessError : ""}
          livePermissionRoles={liveAdminAccess?.roles.map((role) => role.name)}
          liveRoles={liveAdminAccess?.roles || []}
          onSearchAccounts={liveDataMode ? searchLiveAdminAccounts : undefined}
          onAddMembership={liveDataMode ? addLiveAdminMembership : undefined}
          onToggleMembership={liveDataMode ? toggleLiveAdminMembership : undefined}
          onSaveLivePermissions={liveDataMode ? saveLiveAdminRolePermissions : undefined}
        />

        <AdminAuditScreen enabled={liveDataMode && activeScreen === "audit"} />

        <AdminSettingsScreen
          settingsTabs={settingsTabs}
          openSales={openSales}
          setOpenSales={setOpenSales}
          socialSettings={socialSettings}
          setSocialSettings={setSocialSettings}
          homePageSettings={homePageSettings}
          setHomePageSettings={setHomePageSettings}
          paymentProvider={paymentProvider}
          simulateWebhook={simulateWebhook}
          checkPaymentProvider={checkPaymentProvider}
          handleHomeCoverUpload={handleHomeCoverUpload}
          logAction={logAction}
          showReset={activeScreen === "settings" && activeRole === "Super Admin"}
        />
      </div>
    </AdminScreenContext.Provider>
  );
}
