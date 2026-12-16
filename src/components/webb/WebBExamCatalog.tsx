"use client";

import Image from "next/image";
import Link from "next/link";
import { createPortal } from "react-dom";
import { toast } from "react-toastify";
import { LuCircleAlert, LuCircleCheck, LuInfo } from "react-icons/lu";
import {
  useContext,
  useEffect,
  useRef,
  useState,
  type FormEvent,
  type MouseEvent as ReactMouseEvent,
} from "react";
import AdminSelect from "@/components/ui/AdminSelect";
import { selectMainExamFamilies, SUBJECT_CATALOG_FAMILY_CODES } from "./catalog-family-list";
import { downloadCsvData } from "./WebBAdminTable";
import { WebBAdminPermissionsContext, WebBAdminRoleContext, WebBAdminRoleKeyContext } from "./WebBAdminAccess";
import { WEBB_MOCK_IMAGE } from "./data";
import {
  type TutorSubject,
  getTutorsForCategory,
  saveTutorsForCategory,
} from "./webb-tutors";
import WebBExam from "./WebBExam";
import CatalogSetAccess from "./admin/CatalogSetAccess";
import WebBAdminDemo from "./WebBAdminDemo";
import WebBModalPortal from "./WebBModalPortal";
import WebBFamilyContentModal from "./WebBFamilyContentModal";
import ExamSetPartEditorModal from "./ExamSetPartEditorModal";
import ExamSetDetailModal, { type ScoreCategoryEditorData } from "./ExamSetDetailModal";
import ExamSetFormModal from "./ExamSetFormModal";
import ExamSetDeleteSafetyModal from "./ExamSetDeleteSafetyModal";
import type { CatalogSetSettingsInput } from "./admin/CatalogSetSettingsForm";
import { lockBodyScroll, unlockBodyScroll } from "./scroll-lock";
import { confirmWebBAction } from "./confirm";
import WebBAdminInput from "./WebBAdminInput";
import { WEBB_PRODUCTS } from "./data";
import {
  WEBB_ADMIN_MOCK_UPDATED,
} from "./webb-admin-mock-store";
import {
  familyCanOpen,
  familySets,
  catalogFamilySaleStatus,
  isCatalogSetOnSale,
  getCatalogSetOffer,
  type CatalogStatus,
  type CatalogFamily,
  type CatalogFlow,
  type CatalogPartSettings,
  type CatalogSet,
  type CatalogSubject,
} from "./webb-exam-catalog-data";
import { refreshExamVersions } from "./admin/exam-version-store";
import type { DemoExamSet, DemoProduct } from "./admin/admin-domain-types";
import { isWebbLiveMode } from "./webb-runtime-mode";
import {
  fetchAdminTaxonomyApi,
  fetchAdminCatalogApi,
  fetchAdminEntitlementsApi,
  fetchAdminApprovalsApi,
  WEBB_ADMIN_RETRY_REQUESTS_UPDATED,
  fetchAdminAttemptsApi,
  fetchAdminResultsApi,
  fetchAdminResultsRankingApi,
  fetchAdminExamPartSettingsApi,
  fetchAdminExamContentStatusApi,
  createAdminExamPartApi,
  deleteAdminExamPartApi,
  createAdminExamSetApi,
  updateAdminExamSetApi,
  deleteAdminExamSetApi,
  fetchAdminSolutionsApi,
  saveAdminFamilyContentApi,
  publishAdminTgatFamilyApi,
  saveAdminTaxonomyApi,
  saveAdminExamPartSettingsApi,
  saveAdminExamPartCategoriesApi,
  fetchAdminExamPartTutorApi,
  saveAdminExamPartTutorApi,
  type AdminEntitlement,
  type AdminTaxonomyNode,
} from "./admin/webb-admin-api";

const inputClass =
  "w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-900 outline-none focus:border-indigo-400 disabled:bg-slate-100";
const secondaryButton =
  "rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50";
const primaryButton =
  "rounded-xl bg-[#211d4f] px-3.5 py-2.5 text-sm font-semibold text-white hover:bg-[#332e71] disabled:cursor-not-allowed disabled:bg-slate-300";
const choiceButton =
  "rounded-lg border px-3 py-2 text-sm font-semibold transition-colors";

import {
  type SetManagementTab,
  type PartModalState,
  type FamilyContentDraft,
  getTgatDefaultChoiceCount,
  buildCatalogFamiliesFromApi,
  setManagementTabs,
  managementTabIcons,
  flowText,
  compressCoverImage,
} from "./admin/catalog-adapters";

export default function WebBExamCatalog({
  focusFamilyId,
  focusSetId,
  initialTab = "overview",
  initialProductId = "tgat-full",
}: {
  focusFamilyId?: string;
  focusSetId?: string;
  initialTab?: SetManagementTab;
  initialProductId?: string;
} = {}) {
  const isSetPage = Boolean(focusFamilyId && focusSetId);
  const role = useContext(WebBAdminRoleContext);
  const roleKey = useContext(WebBAdminRoleKeyContext);
  const permissions = useContext(WebBAdminPermissionsContext);
  const canEdit = roleKey
    ? roleKey === "super-admin" || permissions.exams?.edit === true
    : role === "Super Admin" || role === "Content";
  const canEditManagedDuration = roleKey === "super-admin" || (permissions.exams?.edit === true && permissions.exams?.publish === true);
  const [families, setFamilies] = useState<CatalogFamily[]>([]);
  const [catalogLoadError, setCatalogLoadError] = useState("");
  const mainFamilies = selectMainExamFamilies(families);
  const [selectedId, setSelectedId] = useState(focusFamilyId || "");
  const [subjectId, setSubjectId] = useState("");
  const [setId, setSetId] = useState("");
  const [selectedSetIds, setSelectedSetIds] = useState<string[]>([]);
  const [salesAction, setSalesAction] = useState<
    "pause-selected" | "open-selected" | ""
  >("");
  const [saleChanging, setSaleChanging] = useState(false);
  const [saleError, setSaleError] = useState<{ setId: string; message: string } | null>(null);
  const [partModal, setPartModal] = useState<PartModalState | null>(null);
  const [familyContentDraft, setFamilyContentDraft] =
    useState<FamilyContentDraft | null>(null);
  const [familyContentSaving, setFamilyContentSaving] = useState(false);
  const [examSetFormModal, setExamSetFormModal] = useState<{
    isOpen: boolean;
    mode: "create" | "edit";
    set: CatalogSet | null;
  }>({ isOpen: false, mode: "create", set: null });
  const [deleteSafetyModal, setDeleteSafetyModal] = useState<{
    isOpen: boolean;
    set: CatalogSet | null;
  }>({ isOpen: false, set: null });
  const [message, setMessage] = useState("");
  const [managementTab, setManagementTab] = useState<SetManagementTab>(
    initialTab === "offers" ? "content" : initialTab,
  );
  const refreshSetActivity = useRef<() => Promise<void>>(async () => {});
  const [solutionsAvailable, setSolutionsAvailable] = useState(false);
  const [adminMockData, setAdminMockData] = useState({
    purchases: [] as AdminEntitlement[],
    requestTotal: null as number | null,
    pendingRetryCount: null as number | null,
    attempts: null as { total: number; submitted: number; inProgress: number } | null,
    currentResultCount: null as number | null,
    historyResultCount: null as number | null,
    rankingTotal: null as number | null,
    overviewSetId: "",
    solutions: [] as { id: string; product: string; active: boolean; title?: string }[],
  });
  const [examPreviewProductId, setExamPreviewProductId] = useState<string | null>(null);
  const [examPreviewSet, setExamPreviewSet] = useState<{ id: string; name: string; kind: "paid" | "trial" } | null>(null);
  const [portalTarget, setPortalTarget] = useState<HTMLElement | null>(null);
  const [loaded, setLoaded] = useState(false);
  const openerRef = useRef<HTMLElement | null>(null);
  const dialogRef = useRef<HTMLDivElement | null>(null);
  const closeButtonRef = useRef<HTMLButtonElement | null>(null);
  const querySetId = focusSetId || setId;

  useEffect(() => {
    if (typeof window !== "undefined") {
      const urlTab = new URLSearchParams(window.location.search).get("tab") as SetManagementTab | null;
      const validTabs: SetManagementTab[] = [
        "overview",
        "content",
        "offers",
        "access",
        "results",
        "solutions",
      ];
      if (urlTab && validTabs.includes(urlTab)) {
        setManagementTab(urlTab === "offers" ? "content" : urlTab);
        return;
      }
    }
    setManagementTab(initialTab === "offers" ? "content" : initialTab);
  }, [focusFamilyId, focusSetId, initialTab]);

  useEffect(() => {
    const onPopState = () => {
      const urlTab = new URLSearchParams(window.location.search).get("tab") as SetManagementTab | null;
      const validTabs: SetManagementTab[] = [
        "overview",
        "content",
        "offers",
        "access",
        "results",
        "solutions",
      ];
      if (urlTab && validTabs.includes(urlTab)) {
        setManagementTab(urlTab === "offers" ? "content" : urlTab);
      } else {
        setManagementTab("overview");
      }
    };
    window.addEventListener("popstate", onPopState);
    return () => window.removeEventListener("popstate", onPopState);
  }, []);

  const contentDirtyRef = useRef(false);
  const [contentSaveRevision, setContentSaveRevision] = useState(0);
  useEffect(() => {
    if (!partModal) contentDirtyRef.current = false;
  }, [partModal]);
  useEffect(() => {
    const onSaved = () => {
      contentDirtyRef.current = false;
      setContentSaveRevision((revision) => revision + 1);
      void refreshCatalogData();
    };
    window.addEventListener("webb-content-saved", onSaved);
    return () => window.removeEventListener("webb-content-saved", onSaved);
  }, []);
  async function closePartModal() {
    if (partModal?.mode === "manage" && contentDirtyRef.current && !await confirmWebBAction({
      title: "มีการเปลี่ยนแปลงที่ยังไม่ได้บันทึก",
      text: "ต้องการปิดหน้าต่างและละทิ้งการเปลี่ยนแปลงหรือไม่?",
      confirmText: "ละทิ้งและปิด",
    })) return;
    contentDirtyRef.current = false;
    setPartModal(null);
  }
  useEffect(() => {
    if (!partModal) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") void closePartModal();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [partModal]);

  useEffect(() => {
    let cancelled = false;
    let refreshRevision = 0;
    const refresh = async () => {
      const revision = ++refreshRevision;
      try {
        const [taxRes, catRes, entRes, appRes, pendingRes, attRes, resRes, historyRes] = await Promise.all([
          fetchAdminTaxonomyApi().catch(() => null),
          fetchAdminCatalogApi().catch(() => null),
          fetchAdminEntitlementsApi(querySetId ? { examSetId: querySetId, ...(isSetPage ? { catalog: "1" } : {}) } : {}).catch(() => null),
          querySetId ? fetchAdminApprovalsApi({ examSetId: querySetId, limit: 1 }).catch(() => null) : null,
          querySetId ? fetchAdminApprovalsApi({ examSetId: querySetId, status: "รอตรวจ", limit: 1 }).catch(() => null) : null,
          querySetId ? fetchAdminAttemptsApi({ page: 1, examSetId: querySetId, limit: 1 }).catch(() => null) : null,
          querySetId ? fetchAdminResultsApi({ page: 1, examSetId: querySetId, limit: 1 }).catch(() => null) : null,
          querySetId ? fetchAdminResultsApi({ page: 1, examSetId: querySetId, limit: 1, scope: "history" }).catch(() => null) : null,
        ]);

        if (cancelled || revision !== refreshRevision) return;

        if (taxRes?.ok && taxRes.data && catRes?.ok && catRes.data) {
          const liveFamilies = buildCatalogFamiliesFromApi(taxRes.data, catRes.data);
          setFamilies(liveFamilies);
          setCatalogLoadError(!entRes || (querySetId && [appRes, pendingRes, attRes, resRes, historyRes].some((result) => result === null))
            ? "ข้อมูลบางส่วนโหลดไม่สำเร็จ รายการที่ว่างอาจไม่ใช่ข้อมูลจริง กรุณาลองใหม่"
            : "");
        } else {
          setFamilies([]);
          setCatalogLoadError("โหลดข้อมูลคลังข้อสอบไม่สำเร็จ กรุณาลองใหม่");
          setLoaded(true);
          return;
        }

        const rankingVersionId = resRes?.report.rankingExamVersionId;
        const ranking = rankingVersionId ? await fetchAdminResultsRankingApi(rankingVersionId).catch(() => null) : null;
        if (cancelled || revision !== refreshRevision) return;
        setAdminMockData((current) => ({
          purchases: entRes?.data ?? [],
          requestTotal: appRes?.pagination.total ?? null,
          pendingRetryCount: pendingRes?.pagination.total ?? null,
          attempts: attRes?.pagination && attRes.statusCounts ? {
            total: attRes.pagination.totalItems,
            submitted: attRes.statusCounts.submitted ?? 0,
            inProgress: attRes.statusCounts.in_progress ?? 0,
          } : null,
          currentResultCount: resRes?.totalItems ?? null,
          historyResultCount: historyRes?.totalItems ?? null,
          rankingTotal: ranking && !ranking.suppressed ? ranking.data.length : null,
          overviewSetId: querySetId,
          solutions: current.solutions,
        }));
        setLoaded(true);
      } catch (err) {
        console.warn("Failed to load live data", err);
        if (!cancelled && revision === refreshRevision) {
          setFamilies([]);
          setCatalogLoadError("โหลดข้อมูลคลังข้อสอบไม่สำเร็จ กรุณาลองใหม่");
          setLoaded(true);
        }
      }
    };
    refreshSetActivity.current = refresh;
    void refresh();
    const handleSettingsUpdated = (event: Event) => {
      const customEvent = event as CustomEvent<{ examSetId: string; partId: string; settings: CatalogPartSettings }>;
      if (customEvent.detail) {
        const { examSetId, partId, settings } = customEvent.detail;
        setFamilies((current) =>
          current.map((family) => ({
            ...family,
            sets: family.sets.map((set) => {
              if (set.id !== examSetId) return set;
              const updatedPartSettings = { ...set.partSettings };
              updatedPartSettings[partId] = settings;
              const partRef = set.partRefs?.find((p) => p.id === partId);
              if (partRef) {
                updatedPartSettings[partRef.title] = settings;
                if (partRef.code) updatedPartSettings[partRef.code] = settings;
              }
              return {
                ...set,
                partSettings: updatedPartSettings,
              };
            }),
          })),
        );
      }
      void refresh();
    };
    window.addEventListener("webb-catalog-updated", refresh);
    window.addEventListener(WEBB_ADMIN_RETRY_REQUESTS_UPDATED, refresh);
    window.addEventListener("webb-exam-part-settings-updated", handleSettingsUpdated);
    return () => {
      cancelled = true;
      window.removeEventListener("webb-catalog-updated", refresh);
      window.removeEventListener(WEBB_ADMIN_RETRY_REQUESTS_UPDATED, refresh);
      window.removeEventListener("webb-exam-part-settings-updated", handleSettingsUpdated);
    };
  }, [querySetId, isSetPage]);

  useEffect(() => {
    if (!selectedId || isSetPage) return;
    lockBodyScroll();
    closeButtonRef.current?.focus();
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        setSelectedId("");
        requestAnimationFrame(() => openerRef.current?.focus());
      }
      if (event.key !== "Tab" || !dialogRef.current) return;
      const controls = Array.from(
        dialogRef.current.querySelectorAll<HTMLElement>(
          "a[href], button:not([disabled]), input:not([disabled]), select:not([disabled])",
        ),
      );
      if (!controls.length) return;
      const first = controls[0];
      const last = controls[controls.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };
    document.addEventListener("keydown", onKeyDown);
    return () => {
      unlockBodyScroll();
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [selectedId, isSetPage]);

  useEffect(() => {
    setPortalTarget(document.body);
  }, []);

  useEffect(() => {
    if (!examPreviewProductId) return;
    lockBodyScroll();
    return () => {
      unlockBodyScroll();
    };
  }, [examPreviewProductId]);

  const selected = families.find((family) => family.id === selectedId);
  const isTgatFamily = (selected?.code || selected?.id)?.toUpperCase() === "TGAT";
  const selectableSubjects = selected?.subjects.filter((subject) => subject.visibility !== "HIDDEN" && subject.visibility !== "RETIRED") ?? [];
  const focusedSubject =
    isSetPage && selected?.flow === "subject-first"
      ? selected.subjects.find((subject) =>
        subject.sets.some((set) => set.id === focusSetId),
      )
      : undefined;
  const selectedSubject =
    selected?.flow === "subject-first"
      ? focusedSubject ||
      selectableSubjects.find((subject) => subject.id === subjectId) ||
      selectableSubjects[0]
      : undefined;
  const sets =
    selected?.flow === "set-first"
      ? selected.sets
      : selectedSubject?.sets || [];
  const fallbackSet: CatalogSet = {
    id: "",
    name: "",
    parts: [],
    offers: [],
  };
  const selectedSet =
    (isSetPage
      ? sets.find((set) => set.id === focusSetId)
      : sets.find((set) => set.id === setId) || sets[0]) || fallbackSet;
  const publicationSetId = isSetPage && (managementTab === "overview" || managementTab === "content") && isWebbLiveMode() && selectedSet.primaryOffer?.state !== "trial"
    ? selectedSet.id : "";
  const [publicationStatus, setPublicationStatus] = useState<{
    setId: string;
    data: Awaited<ReturnType<typeof fetchAdminExamContentStatusApi>> | null;
  } | null>(null);
  const overviewPublication = publicationStatus?.setId === publicationSetId ? publicationStatus : null;
  const partIssues = new Map(overviewPublication?.data?.partIssues?.map(({ partId, message }) => [partId, message]));
  useEffect(() => {
    if (!publicationSetId) return;
    let active = true;
    setPublicationStatus(null);
    void fetchAdminExamContentStatusApi(publicationSetId).then((data) => {
      if (active) setPublicationStatus({ setId: publicationSetId, data });
    }).catch(() => {
      if (active) setPublicationStatus({ setId: publicationSetId, data: null });
    });
    return () => { active = false; };
  }, [publicationSetId, contentSaveRevision]);
  const primaryOffer = getCatalogSetOffer(selectedSet);
  const selectedSaleError = saleError?.setId === selectedSet.id ? saleError.message : "";
  const managementProductId = primaryOffer?.productId ?? selectedSet.offers[0]?.productId;
  const solutionsProductId = managementProductId;
  useEffect(() => {
    setSolutionsAvailable(false);
    if (!selectedSet.id || !solutionsProductId) return;
    let active = true;
    setAdminMockData((current) => ({ ...current, solutions: [] }));
    void (async () => {
      try {
        const versions = await refreshExamVersions(selectedSet.id, solutionsProductId);
        const newest = [...versions].sort((a, b) => b.revision - a.revision);
        const version = newest.find((row) => row.manifest.status === "draft") || newest.find((row) => row.manifest.status === "published") || newest[0];
        const solutions = version ? await fetchAdminSolutionsApi(version.manifest.examVersionId) : [];
        if (active) {
          setAdminMockData((current) => ({ ...current, solutions: solutions.map((solution) => ({ id: solution.id, product: selected?.name || "", active: solution.status === "RELEASED", title: String(solution.content.name || "สื่อเฉลย") })) }));
          setSolutionsAvailable(true);
        }
      } catch (error) {
        console.error("Unable to load exam solutions", error);
      }
    })();
    return () => { active = false; };
  }, [selectedSet.id, solutionsProductId, selected?.name]);
  const isTgatA =
    isSetPage && (
      selected?.id === "tgat" ||
      Boolean(selectedSet?.id && selectedSet.id.startsWith("tgat-")) ||
      Boolean(selectedSet?.parts && selectedSet.parts.length > 0)
    );
  const lockTgatAnswerRows =
    selected?.id === "tgat" && /^TGAT-?[123]\b/i.test(partModal?.part || "");
  const managedPartProductId = (() => {
    if (!partModal?.part) return undefined;
    const partName = partModal.part;
    if (primaryOffer?.productId) return primaryOffer.productId;
    const partOffer = selectedSet.offers.find((offer) =>
      offer.parts.some((part) => part.toLocaleLowerCase() === partName.toLocaleLowerCase())
    );
    const tgatMatch = partName.match(/^TGAT-?([123])\b/i);
    return partOffer?.productId || managementProductId || (tgatMatch ? `tgat${tgatMatch[1]}` : undefined);
  })();
  const isRelevantProduct = (id?: string, label = "") => {
    const normalizedLabel = label.toLocaleLowerCase();
    if (selectedSet?.id && id === selectedSet.id) return true;
    if (id && selectedSet?.offers.some((offer) => offer.productId === id || offer.id === id))
      return true;
    if (
      selectedSet?.offers.some((offer) =>
        normalizedLabel.includes(offer.name.toLocaleLowerCase()),
      )
    )
      return true;
    return (
      selectedSet?.parts.some((part) => {
        const partCode = part.match(/^(TGAT[123]|TPAT[1-5]|A-Level|NETSAT)/i)?.[0];
        return partCode ? new RegExp(partCode, "i").test(label) : false;
      }) || false
    );
  };
  const matchesSet = (examSet?: string) =>
    !selectedSet ||
    (examSet || "A").toLocaleUpperCase() ===
    selectedSet.name.toLocaleUpperCase();
  const scopedPurchases = adminMockData.purchases.filter(
    (purchase) =>
      (purchase.examSetId && selectedSet?.id && purchase.examSetId === selectedSet.id) ||
      (isRelevantProduct(purchase.productId, purchase.productId) && matchesSet(purchase.examSet)),
  );
  const matchesOverviewSet = adminMockData.overviewSetId === selectedSet?.id;
  const scopedRankingTotal = (matchesOverviewSet ? adminMockData.rankingTotal : null) ?? "—";
  const scopedAttempts = matchesOverviewSet ? adminMockData.attempts : null;
  const scopedRequestTotal = matchesOverviewSet ? adminMockData.requestTotal : null;
  const currentResultCount = (matchesOverviewSet ? adminMockData.currentResultCount : null) ?? "—";
  const historyResultCount = (matchesOverviewSet ? adminMockData.historyResultCount : null) ?? "—";
  const scopedEntitlementCount = scopedPurchases.filter((purchase) => !purchase.billCancelled && purchase.paymentStatus !== "refunded").length;
  const scopedSolutions = adminMockData.solutions;
  const unreadAccessCount = matchesOverviewSet ? adminMockData.pendingRetryCount ?? 0 : 0;

  function menuNeedsAttention(tabId: SetManagementTab) {
    if (!selectedSet) return false;
    if (tabId === "content") return selectedSet.parts.length === 0;
    if (tabId === "access") return unreadAccessCount > 0;
    return false;
  }

  function openManagementTab(tabId: SetManagementTab) {
    setManagementTab(tabId);
    if (typeof window !== "undefined") {
      const url = new URL(window.location.href);
      if (tabId === "overview") {
        url.searchParams.delete("tab");
      } else {
        url.searchParams.set("tab", tabId);
      }
      window.history.pushState(null, "", url.toString());
    }
  }

  function save(next: CatalogFamily[], notice: string) {
    setFamilies(next);
    window.dispatchEvent(new Event("webb-catalog-updated"));
    setMessage(notice);
    if (notice) toast.success(notice);
  }

  function updateFamily(
    change: (family: CatalogFamily) => CatalogFamily,
    notice: string,
  ) {
    if (!selected || !canEdit) return;
    save(
      families.map((family) => {
        if (family.id !== selected.id) return family;
        const updated = change(family);
        return updated.status === "open" && !familyCanOpen(updated)
          ? { ...updated, status: "draft" }
          : updated;
      }),
      notice,
    );
  }

  function openFamilyContentEditor(family: CatalogFamily) {
    const dbId = family.dbId || family.id;
    const code = (family.code || family.id).toUpperCase();
    const isAlevel = code.replaceAll("-", "") === "ALEVEL";
    const hasSeparateDuration = SUBJECT_CATALOG_FAMILY_CODES.includes(code.replaceAll("-", ""));
    if (!canEdit && !(isAlevel && canEditManagedDuration)) return;
    setFamilyContentDraft({
      id: family.id,
      dbId,
      isTgat: code === "TGAT",
      isAlevel,
      hasSeparateDuration,
      displayDuration: "",
      displayCount: "",
      displayLoading: true,
      displayLoadError: false,
      displayConfigured: false,
      name: family.name,
      homeSubtitle: family.homeSubtitle,
      detailDescription: family.detailDescription,
      homeCoverImage: family.homeCoverImage || "",
    });
    void fetch(`/api/webb/catalog/family-display/${encodeURIComponent(dbId)}`, { cache: "no-store" })
      .then(async (response) => {
        const result = await response.json();
        if (!response.ok || !result.ok) throw new Error("load failed");
        const alevelDuration = result.alevelDurationMinutes?.toString();
        setFamilyContentDraft((current) => current?.dbId === dbId ? {
          ...current,
          displayLoading: false,
          displayConfigured: Boolean(result.data),
          displayDuration: (isAlevel ? alevelDuration : result.data?.durationMinutes?.toString()) ?? "",
          savedAlevelDuration: alevelDuration,
          displayCount: result.data?.questionCount?.toString() ?? "",
        } : current);
      })
      .catch(() => setFamilyContentDraft((current) => current?.dbId === dbId ? { ...current, displayLoading: false, displayLoadError: true } : current));
  }

  async function saveFamilyContent(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!familyContentDraft || familyContentSaving || (!canEdit && !(familyContentDraft.isAlevel && canEditManagedDuration))) return;
    if (familyContentDraft.displayLoading || familyContentDraft.displayLoadError) return;
    const { displayDuration, displayCount, hasSeparateDuration, isAlevel, savedAlevelDuration } = familyContentDraft;
    const alevelDurationChanged = isAlevel && canEditManagedDuration && displayDuration !== savedAlevelDuration;
    if ((!hasSeparateDuration && Boolean(displayDuration.trim()) !== Boolean(displayCount.trim())) ||
        (familyContentDraft.displayConfigured && !displayCount.trim())) {
      setFamilyContentDraft({ ...familyContentDraft, error: hasSeparateDuration ? "กรุณากรอกจำนวนข้อ" : "กรุณากรอกเวลาและจำนวนข้อให้ครบ" });
      return;
    }
    const name = familyContentDraft.name.trim();
    if (!name) {
      setFamilyContentDraft({ ...familyContentDraft, error: "กรอกชื่อวิชาก่อนบันทึก" });
      return;
    }
    const targetFamily = families.find((f) => f.id === familyContentDraft.id);
    const dbId = targetFamily?.dbId || targetFamily?.id;
    const next = families.map((family) =>
      family.id === familyContentDraft.id
        ? {
          ...family,
          name,
          homeSubtitle: familyContentDraft.homeSubtitle.trim(),
          detailDescription: familyContentDraft.detailDescription.trim(),
          homeCoverImage: familyContentDraft.homeCoverImage || undefined,
        }
        : family,
    );
    if (isWebbLiveMode()) {
      if (!dbId) {
        setFamilyContentDraft({ ...familyContentDraft, error: "ไม่พบรหัสหมวดวิชาในระบบ" });
        return;
      }
      setFamilyContentSaving(true);
      try {
        await saveAdminFamilyContentApi({
          id: dbId,
          code: targetFamily?.code || familyContentDraft.id.toUpperCase(),
          name,
          description: familyContentDraft.detailDescription.trim(),
          position: targetFamily?.position ?? 1,
          visibility: familyContentDraft.isTgat ? undefined
            : (hasSeparateDuration ? targetFamily?.visibility : undefined) ?? (targetFamily?.status === "open" ? "AVAILABLE" : "DRAFT"),
          homeSubtitle: familyContentDraft.homeSubtitle.trim(),
          homeCoverImage: familyContentDraft.homeCoverImage || null,
          ...(alevelDurationChanged ? { alevelDurationMinutes: Number(displayDuration) } : {}),
          ...(displayCount.trim() ? { purchaseDisplay: { questionCount: Number(displayCount),
            ...(hasSeparateDuration ? {} : { durationMinutes: Number(displayDuration) }) } } : {}),
        });
      } catch (error) {
        setFamilyContentDraft({ ...familyContentDraft, error: error instanceof Error ? error.message : "บันทึกข้อมูลไม่สำเร็จ กรุณาลองใหม่" });
        return;
      } finally {
        setFamilyContentSaving(false);
      }
    }
    save(next, "บันทึกข้อมูลหน้าบ้านของหมวดวิชาแล้ว");
    setFamilyContentDraft(null);
    if (isWebbLiveMode() && (familyContentDraft.isTgat || alevelDurationChanged)) void refreshCatalogData();
  }

  async function publishTgatFamily() {
    if (!familyContentDraft?.isTgat || !canEditManagedDuration || familyContentSaving || !isWebbLiveMode()) return;
    const { dbId } = familyContentDraft;
    setFamilyContentSaving(true);
    setFamilyContentDraft((current) => current?.dbId === dbId ? { ...current, error: undefined } : current);
    try {
      await publishAdminTgatFamilyApi(dbId);
      await refreshCatalogData(true);
      toast.success("เผยแพร่หมวด TGAT แล้ว");
    } catch (error) {
      const message = error instanceof Error ? error.message : "เผยแพร่หมวด TGAT ไม่สำเร็จ";
      setFamilyContentDraft((current) => current?.dbId === dbId ? { ...current, error: message } : current);
    } finally {
      setFamilyContentSaving(false);
    }
  }

  function updateSet(change: (set: CatalogSet) => CatalogSet, notice: string) {
    if (!selectedSet) return;
    updateFamily(
      (family) =>
        family.flow === "set-first"
          ? {
            ...family,
            sets: family.sets.map((set) =>
              set.id === selectedSet.id ? change(set) : set,
            ),
          }
          : {
            ...family,
            subjects: family.subjects.map((subject) =>
              subject.id === selectedSubject?.id
                ? {
                  ...subject,
                  sets: subject.sets.map((set) =>
                    set.id === selectedSet.id ? change(set) : set,
                  ),
                }
                : subject,
            ),
          },
      notice,
    );
  }

  async function saveSetSettings(input: CatalogSetSettingsInput) {
    if (!selectedSet || !canEdit) throw new Error("ไม่มีสิทธิ์แก้ไขชุดสอบ");
    const response = await fetch(`/api/webb/admin/exam-sets/${encodeURIComponent(selectedSet.id)}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ durationMinutes: input.durationMinutes, warningMinutes: input.warningMinutes, package: {
        offerId: input.offerId, name: input.name, price: input.price, payPrice: input.payPrice,
      } }),
    });
    const result = await response.json().catch(() => null);
    if (!response.ok || !result?.ok) throw new Error(result?.error || "บันทึกการตั้งค่าชุดสอบไม่สำเร็จ");
    await refreshCatalogData(true);
  }

  async function persistOfferSalesStatus(offerId: string, status: CatalogStatus, setName?: string) {
    const response = await fetch(`/api/webb/admin/offers/${encodeURIComponent(offerId)}/status`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status: status === "open" ? "ACTIVE" : "INACTIVE", setName }),
    });
    const result = await response.json().catch(() => null);
    if (!response.ok || !result?.ok) throw new Error(result?.error || "เปลี่ยนสถานะการขายไม่สำเร็จ");
  }

  async function updateSelectedSets(status: CatalogStatus): Promise<boolean> {
    if (!selected || !canEdit || selectedSetIds.length === 0) return false;
    if (isTgatFamily && status === "open" && !canEditManagedDuration) {
      setMessage("ต้องมีสิทธิ์เผยแพร่ข้อสอบเพื่อเปิดขายชุด TGAT");
      return false;
    }
    const selectedIds = new Set(selectedSetIds);
    const selectedSets = familySets(selected).filter((set) => selectedIds.has(set.id));
    const mappedOffers = selectedSets.map((set) => ({ set, offer: getCatalogSetOffer(set) }));
    const unmapped = mappedOffers.filter(({ offer }) => !offer).map(({ set }) => set.name);
    if (unmapped.length) {
      const error = `ยังระบุแพ็กเกจรวมไม่ได้สำหรับชุด ${unmapped.join(", ")}`;
      setMessage(error);
      toast.error(error);
      return false;
    }
    const offersToUpdate = mappedOffers.flatMap(({ offer }) => {
      if (!offer) return [];
      if (isTgatFamily) return [offer];
      const isOnSale = offer.status === "open" && offer.productOnSale === true;
      return isOnSale === (status === "open") ? [] : [offer];
    });
    let completed = 0;
    try {
      for (const offer of offersToUpdate) {
        await persistOfferSalesStatus(offer.id, status);
        completed += 1;
      }
      await refreshCatalogData(true);
    } catch (error) {
      const reason = error instanceof Error ? error.message : "เปลี่ยนสถานะการขายไม่สำเร็จ";
      const message = isTgatFamily && completed && completed < offersToUpdate.length
        ? `อัปเดตแล้ว ${completed} ชุด · ${reason}`
        : reason;
      setMessage(message);
      toast.error(message);
      await refreshCatalogData();
      return false;
    }
    setMessage(status === "open"
      ? isTgatFamily ? "เปิดขายชุดที่เลือกแล้ว" : "บันทึกการตั้งค่าเปิดขายแล้ว ตรวจสถานะสั่งซื้อจากหน้าภาพรวม"
      : "พักการขายชุดที่เลือกแล้ว");
    return true;
  }

  async function applySalesAction() {
    if (!selected || !canEdit || saleChanging) return;
    setSaleChanging(true);
    try {
      const completed = salesAction === "pause-selected"
        ? await updateSelectedSets("draft")
        : salesAction === "open-selected" ? await updateSelectedSets("open") : false;
      if (completed) {
        setSelectedSetIds([]);
        setSalesAction("");
      }
    } finally {
      setSaleChanging(false);
    }
  }

  async function changeTgatSetSale(status: CatalogStatus) {
    if (!primaryOffer || !canEdit || saleChanging || (status === "open" && !canEditManagedDuration)) return;
    setSaleChanging(true);
    setSaleError(null);
    try {
      await persistOfferSalesStatus(primaryOffer.id, status);
      await refreshCatalogData(true);
      toast.success(status === "open" ? "เปิดขายชุดสอบแล้ว" : "พักการขายชุดสอบแล้ว");
    } catch (error) {
      setSaleError({ setId: selectedSet.id, message: error instanceof Error ? error.message : "เปลี่ยนสถานะการขายไม่สำเร็จ" });
    } finally {
      setSaleChanging(false);
    }
  }

  async function refreshCatalogData(requireReadback = false) {
    const refreshed = await Promise.all([
      fetchAdminTaxonomyApi(),
      fetchAdminCatalogApi(),
    ]).catch(() => null);
    if (refreshed?.[0]?.ok && refreshed[1]?.ok) {
      setFamilies(buildCatalogFamiliesFromApi(refreshed[0].data, refreshed[1].data));
    } else if (requireReadback) {
      throw new Error("บันทึกแล้ว แต่โหลดข้อมูลล่าสุดไม่สำเร็จ กรุณารีเฟรชหน้า");
    }
  }

  async function loadScoreCategories(partTitle: string): Promise<ScoreCategoryEditorData> {
    if (!selectedSet) throw new Error("ไม่พบชุดข้อสอบที่เลือก");
    const partRef = selectedSet.partRefs?.find((part) =>
      part.title === partTitle || part.id === partTitle || part.code === partTitle,
    );
    if (!partRef) throw new Error("ไม่พบรหัสพาร์ทสำหรับโหลดหมวดคะแนน");
    const settings = await fetchAdminExamPartSettingsApi(selectedSet.id, partRef.id);
    const projectedSettings = selectedSet.partSettings?.[partRef.id]
      || selectedSet.partSettings?.[partRef.code]
      || selectedSet.partSettings?.[partRef.title];
    return {
      partId: partRef.id,
      partTitle: partRef.title,
      categories: settings?.categories || projectedSettings?.categories || [],
    };
  }

  async function saveScoreCategories(input: ScoreCategoryEditorData) {
    if (!selectedSet || !canEdit) throw new Error("ไม่มีสิทธิ์จัดการหมวดคะแนน");
    await saveAdminExamPartCategoriesApi(selectedSet.id, input.partId, input.categories);
    toast.success(`บันทึกหมวดคะแนนของ ${input.partTitle} แล้ว`);
    await refreshCatalogData();
  }

  async function handleCreateExamSet(data: {
    name: string;
    isActive: boolean;
    isOnSale: boolean;
  }) {
    if (!selected || !canEdit) throw new Error("ไม่มีสิทธิ์สร้างชุดสอบ");
    const parent = selected.flow === "set-first"
      ? { familyId: selected.dbId || selected.id }
      : { subjectId: selectedSubject?.id };
    if (!parent.familyId && !parent.subjectId) {
      throw new Error("ไม่พบหมวดหรือวิชาสำหรับสร้างชุดสอบ กรุณาเลือกวิชาก่อน");
    }

    const res = await createAdminExamSetApi({
      name: data.name,
      isActive: !isTgatFamily && data.isOnSale,
      ...parent,
    });
    if (!res.ok) throw new Error("สร้างชุดสอบไม่สำเร็จ");
    toast.success(`เพิ่มชุดสอบ "${data.name}" เรียบร้อยแล้ว`);
    await refreshCatalogData();
  }

  async function handleEditExamSet(data: {
    name: string;
    isActive: boolean;
    isOnSale: boolean;
  }) {
    if (!examSetFormModal.set || !canEdit) throw new Error("ไม่มีสิทธิ์แก้ไขชุดสอบ");
    const targetSet = examSetFormModal.set;
    if (isTgatFamily) {
      const offer = getCatalogSetOffer(targetSet);
      const previouslyOpen = offer?.status === "open";
      if (data.isOnSale !== previouslyOpen) {
        if (!offer) throw new Error("กรุณาตั้งค่าแพ็กเกจหลักก่อนเปิดขาย");
        if (data.isOnSale && !canEditManagedDuration) throw new Error("ต้องมีสิทธิ์เผยแพร่ข้อสอบเพื่อเปิดขายชุด TGAT");
        await persistOfferSalesStatus(offer.id, data.isOnSale ? "open" : "draft", data.name);
      } else if (data.name !== targetSet.name) {
        const result = await updateAdminExamSetApi(targetSet.id, { name: data.name });
        if (!result.ok) throw new Error("แก้ไขชื่อชุดสอบไม่สำเร็จ");
      }
      await refreshCatalogData(true);
      toast.success(`บันทึกการแก้ไขชุดสอบ "${data.name}" แล้ว`);
      return;
    }
    const res = await updateAdminExamSetApi(targetSet.id, {
      name: data.name,
      isActive: data.isOnSale,
    });
    if (!res.ok) throw new Error("แก้ไขชุดสอบไม่สำเร็จ");

    // Synchronize sales status of all offers belonging to this exam set
    const targetStatus: CatalogStatus = data.isOnSale ? "open" : "draft";
    const offersToChange = targetSet.offers.filter((o) => o.status !== targetStatus);
    if (isWebbLiveMode() && offersToChange.length > 0) {
      for (const offer of offersToChange) {
        await persistOfferSalesStatus(offer.id, targetStatus);
      }
    }

    await refreshCatalogData(true);
    toast.success(
      `บันทึกการแก้ไขชุดสอบ "${data.name}" แล้ว${data.isOnSale ? " ตรวจสถานะสั่งซื้อจากหน้าภาพรวม" : ""}`
    );
  }

  async function handleDeactivateExamSet(setIdToDeactivate: string) {
    if (!canEdit) throw new Error("ไม่มีสิทธิ์แก้ไขชุดสอบ");
    const res = await updateAdminExamSetApi(setIdToDeactivate, { isActive: false });
    if (!res.ok) throw new Error("ปิดใช้งานชุดสอบไม่สำเร็จ");
    toast.info("ปิดการใช้งานชุดสอบแล้ว (ซ่อนจากหน้าร้าน)");
    await refreshCatalogData();
  }

  async function handleDeleteExamSet(setIdToDelete: string) {
    if (!canEdit) throw new Error("ไม่มีสิทธิ์ลบชุดสอบ");
    const res = await deleteAdminExamSetApi(setIdToDelete);
    if (!res.ok) throw new Error("ลบชุดสอบไม่สำเร็จ");
    toast.success("ลบชุดสอบออกจากระบบเรียบร้อยแล้ว");
    await refreshCatalogData();
  }

  function chooseFamily(id: string) {
    setSelectedId(id);
    setSubjectId("");
    setSetId("");
    setSelectedSetIds([]);
    setSalesAction("");
    setMessage("");
  }

  function closeModal() {
    setSelectedId("");
    setSelectedSetIds([]);
    setSalesAction("");
    setMessage("");
    requestAnimationFrame(() => openerRef.current?.focus());
  }


  async function openPartModal(mode: PartModalState["mode"], part?: string) {
    const settings = part ? selectedSet?.partSettings?.[part] : undefined;
    const tutorPartId = part?.match(/^TGAT([123])\b/i)?.[1];
    const tutorKind = selected?.id === "alevel" ? "a-level" : selected?.id || "tgat";
    const tutors = part ? getTutorsForCategory(tutorKind) : [];
    const normalizeTitle = (value: string) => value
      .toLowerCase()
      .replace(/^a-?level\s*/i, "")
      .replace(/[^a-z0-9\u0E00-\u0E7F]/g, "");
    const normalizedPart = part ? normalizeTitle(part) : "";
    const tutorDraft = part
      ? tutors.find((tutor) => tutor.id === (tutorPartId ? `tgat${tutorPartId}` : "")) ||
      tutors.find((tutor) => normalizeTitle(tutor.title) === normalizedPart)
      : undefined;
    const partRef = selectedSet?.partRefs?.find((item) => item.title === part || item.id === part || item.code === part);
    const tutorId = tutorDraft?.id || partRef?.id || (tutorPartId ? `tgat${tutorPartId}` : `${selected?.id || "category"}-${selectedSubject?.id || "set"}-${normalizedPart}`);
    const draft: PartModalState = {
      mode,
      part,
      name: part || "",
      questionCount: settings?.questionCount?.toString() || "",
      durationMinutes: settings?.durationMinutes?.toString() || "",
      choiceCount:
        settings?.choiceCount === undefined
          ? ""
          : String(
            Math.max(
              settings.choiceCount,
              getTgatDefaultChoiceCount(part),
            ),
          ),
      scoreMaximum: "100",
      examFileName: settings?.examFileName || "",
      answerFileName: settings?.answerFileName || "",
      answers: (settings?.answers || []).map((answer) => ({
        value: answer.value,
        score: String(answer.score),
      })),
      contentStatus: settings?.contentStatus || "Draft",
      ...(mode === "edit" ? { tutorDraft: tutorDraft && !isWebbLiveMode() ? { ...tutorDraft, bullets: [...tutorDraft.bullets] } : { id: tutorId || "", title: part || "", tutor: "", image: "", education: "", experience: "", bullets: ["", "", ""] } } : {}),
      ...(part ? { tutorId } : {}),
    };
    if (isWebbLiveMode() && mode === "edit" && partRef && selectedSet) {
      setPartModal(draft);
      try {
        const result = await fetchAdminExamPartTutorApi(selectedSet.id, partRef.id);
        if (result.data) {
          setPartModal((current) => {
            if (!current || current.part !== part) return current;
            return {
              ...current,
              tutorId: partRef.id,
              tutorDraft: { ...result.data!, bullets: [...result.data!.bullets] },
            };
          });
        }
      } catch (error) {
        setPartModal((current) => {
          if (!current || current.part !== part) return current;
          return {
            ...current,
            error: error instanceof Error ? error.message : "โหลดข้อมูลติวเตอร์ไม่สำเร็จ",
          };
        });
      }
      return;
    }
    setPartModal(draft);
  }

  async function openExamPreview(part: string) {
    if (!selectedSet || !selected) return;
    const productId =
      part.match(/^(TGAT[123]|TPAT[1-5]|A-Level|NETSAT)\b/i)?.[0].toLowerCase() ||
      selectedSubject?.code?.toLowerCase() ||
      selectedSubject?.id?.toLowerCase() ||
      selected.id.toLowerCase();
    const kind = selectedSet.primaryOffer?.state === "trial" ? "trial" : "paid";
    setExamPreviewSet({ id: selectedSet.id, name: selectedSet.name, kind });
    setExamPreviewProductId(productId);
  }

  async function savePartModal(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!partModal || !selectedSet || !canEdit) return;
    const name =
      partModal.mode === "manage"
        ? partModal.part || ""
        : partModal.name.trim();
    if (!name)
      return setPartModal({ ...partModal, error: "กรอกชื่อพาร์ทก่อนบันทึก" });
    if (
      partModal.mode !== "manage" &&
      selectedSet.parts.some(
        (part) =>
          part !== partModal.part &&
          part.toLocaleLowerCase() === name.toLocaleLowerCase(),
      )
    )
      return setPartModal({ ...partModal, error: "มีพาร์ทชื่อนี้แล้ว" });
    const numericFields = [
      partModal.questionCount,
      partModal.durationMinutes,
      partModal.choiceCount,
    ];
    if (
      numericFields.some(
        (value) =>
          value.trim() &&
          (!Number.isInteger(Number(value)) || Number(value) < 1),
      )
    ) {
      return setPartModal({
        ...partModal,
        error:
          "จำนวนข้อ เวลา และตัวเลือก ต้องเป็นจำนวนเต็มมากกว่า 0 หรือเว้นว่างไว้",
      });
    }
    if (
      partModal.choiceCount.trim() &&
      selected?.id === "tgat" &&
      (Number(partModal.choiceCount) <
        getTgatDefaultChoiceCount(partModal.part) ||
        Number(partModal.choiceCount) > 10)
    ) {
      return setPartModal({
        ...partModal,
        choiceCount: String(getTgatDefaultChoiceCount(partModal.part)),
        error: `จำนวนตัวเลือกต้องไม่น้อยกว่า ${getTgatDefaultChoiceCount(partModal.part)} และไม่เกิน 10 ตัวเลือก`,
      });
    }
    if (
      partModal.answers.some(
        (answer) =>
          !answer.score.trim() ||
          !Number.isFinite(Number(answer.score)) ||
          Number(answer.score) < 0,
      )
    ) {
      return setPartModal({
        ...partModal,
        error: "คะแนนของเฉลยรายข้อต้องเป็นตัวเลขตั้งแต่ 0 ขึ้นไป",
      });
    }
    const settings: CatalogPartSettings = {
      ...(partModal.questionCount.trim()
        ? { questionCount: Number(partModal.questionCount) }
        : {}),
      ...(partModal.durationMinutes.trim()
        ? { durationMinutes: Number(partModal.durationMinutes) }
        : {}),
      ...(partModal.choiceCount.trim()
        ? { choiceCount: Number(partModal.choiceCount) }
        : {}),
      scoreMaximum: 100,
      examFileName: partModal.examFileName.trim(),
      answerFileName: partModal.answerFileName.trim(),
      contentStatus: partModal.contentStatus,
      answers: partModal.answers.map((answer) => ({
        value: answer.value.trim(),
        score: Number(answer.score),
      })),
    };
    const partRef = selectedSet.partRefs?.find((p) => p.title === name || p.title === partModal.part || p.id === partModal.part || p.code === partModal.part);
    let createdPartRef = partRef;
    if (isWebbLiveMode() && partModal.mode === "add") {
      const productId = selectedSet.offers.find((offer) => offer.productId)?.productId;
      if (!productId) {
        setPartModal({ ...partModal, error: "ไม่พบ Product ที่เชื่อมกับชุดสอบนี้" });
        return;
      }
      const codeBase = name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 48);
      try {
        const created = await createAdminExamPartApi(selectedSet.id, {
          productId,
          code: `${codeBase || "part"}-${Date.now()}`.slice(0, 64),
          title: name,
        });
        createdPartRef = { id: created.id, code: created.code, title: created.title, position: created.position };
      } catch (error) {
        const msg = error instanceof Error ? error.message : "บันทึก Part ไม่สำเร็จ";
        toast.error(msg);
        setPartModal({ ...partModal, error: msg });
        return;
      }
    }
    if (isWebbLiveMode() && partRef && selectedSet.id && partModal.mode !== "edit") {
      try {
        const previous = await fetchAdminExamPartSettingsApi(selectedSet.id, partRef.id);
        const nextSettings = {
          questionCount: settings.questionCount ?? previous?.questionCount ?? 60,
          questionStart: settings.questionStart ?? previous?.questionStart ?? 1,
          durationMinutes: settings.durationMinutes ?? previous?.durationMinutes ?? selectedSet.partSettings?.[partRef.title]?.durationMinutes ?? 60,
          choiceCount: settings.choiceCount ?? previous?.choiceCount ?? 4,
          scoreMaximum: settings.scoreMaximum ?? 100,
          responseMode: previous?.responseMode ?? "single" as const,
          categories: previous?.categories || [],
          scoringProfile: previous?.scoringProfile,
          categoryScoring: previous?.categoryScoring,
          hideMultipleAnswerLabels: previous?.hideMultipleAnswerLabels,
          answers: (settings.answers?.length ? settings.answers : previous?.answers || []).map((answer, index) => ({ ...answer,
            ...(previous?.answers?.[index]?.type ? { type: previous.answers[index].type } : {}),
            ...(previous?.answers?.[index]?.categoryId ? { categoryId: previous.answers[index].categoryId } : {}),
          })),
        };
        await saveAdminExamPartSettingsApi(selectedSet.id, partRef.id, nextSettings);
      } catch (error) {
        const msg = error instanceof Error ? error.message : "บันทึกข้อมูลข้อสอบไม่สำเร็จ";
        toast.error(msg);
        setPartModal({ ...partModal, error: msg });
        return;
      }
    }
    if (partModal.tutorDraft && selected) {
      const updatedTutor = { ...partModal.tutorDraft, title: name };
      if (isWebbLiveMode()) {
        const tutorPart = createdPartRef || partRef;
        if (!tutorPart) {
          const msg = "ไม่พบรายการพาร์ทสำหรับบันทึกข้อมูลติวเตอร์";
          toast.error(msg);
          setPartModal({ ...partModal, error: msg });
          return;
        }
        try {
          await saveAdminExamPartTutorApi(selectedSet.id, tutorPart.id, {
            ...updatedTutor,
            id: tutorPart.id,
            title: name,
          education: updatedTutor.education || "",
          experience: updatedTutor.experience || "",
          });
        } catch (error) {
          const msg = error instanceof Error ? error.message : "บันทึกข้อมูลติวเตอร์ไม่สำเร็จ";
          toast.error(msg);
          setPartModal({ ...partModal, error: msg });
          return;
        }
      } else {
        const tutorKind = selected.id === "alevel" ? "a-level" : selected.id;
        const currentTutors = getTutorsForCategory(tutorKind);
        const nextTutors = [...currentTutors];
        const tutorIndex = nextTutors.findIndex((tutor) => tutor.id === partModal.tutorDraft?.id);
        if (tutorIndex >= 0) nextTutors[tutorIndex] = updatedTutor;
        else nextTutors.push(updatedTutor);
        saveTutorsForCategory(tutorKind, nextTutors);
      }
    }
    updateSet(
      (set) => {
        const previousPart = partModal.part;
        const partSettings = { ...set.partSettings };
        if (previousPart && previousPart !== name)
          delete partSettings[previousPart];
        partSettings[name] = settings;
        return {
          ...set,
          parts:
            partModal.mode === "add"
              ? [...set.parts, name]
              : set.parts.map((part) => (part === previousPart ? name : part)),
          partSettings,
          ...(partModal.mode === "edit" && partRef ? { partRefs: set.partRefs?.map((item) => item.id === partRef.id ? { ...item, title: name } : item) } : {}),
          ...(createdPartRef && partModal.mode === "add"
            ? { partRefs: [...(set.partRefs || []), createdPartRef] }
            : {}),
          ...(partModal.mode === "edit" && previousPart !== name
            ? {
              offers: set.offers.map((offer) => ({
                ...offer,
                parts: offer.parts.map((part) =>
                  part === previousPart ? name : part,
                ),
              })),
            }
            : {}),
        };
      },
      `${partModal.mode === "add" ? "เพิ่ม" : partModal.mode === "edit" ? "แก้ไข" : "บันทึกข้อมูล"} ${name} แล้ว`,
    );
    setPartModal(null);
  }

  async function removeItem(partId: string) {
    if (!canEdit || !selectedSet) return;
    const confirmed = await confirmWebBAction({
      title: "ลบรายการนี้หรือไม่?",
      text: "รายการจะถูกลบออกจากระบบ",
      confirmText: "ลบรายการ",
      danger: true,
    });
    if (!confirmed) return;
    try {
      await deleteAdminExamPartApi(selectedSet.id, partId);
      await refreshCatalogData(true);
      setMessage("ลบพาร์ทแล้ว");
    } catch (error) {
      const message = error instanceof Error ? error.message : "ลบพาร์ทไม่สำเร็จ";
      setMessage(message);
      toast.error(message);
      await refreshCatalogData();
    }
  }

  return (
    <main className="space-y-6 text-slate-900">
      {catalogLoadError && <p role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">{catalogLoadError} <button type="button" className="underline" onClick={() => window.location.reload()}>ลองอีกครั้ง</button></p>}
      <header className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <div
          className={
            isSetPage && selected && selectedSet
              ? "flex min-w-0 flex-nowrap items-center gap-4"
              : ""
          }
        >
          <h1
            className={`mt-1 text-2xl font-extrabold ${isSetPage ? "shrink-0" : ""
              }`}
          >
            {isSetPage
              ? `${selected?.name || "ประเภทสอบ"} · ชุด ${selectedSet?.name || "..."}`
              : "คลังข้อสอบ"}
          </h1>
          {/* {isSetPage ? (
          <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm">
            <Link
              href="/webb/admin/exam-catalog"
              className="font-semibold text-indigo-700 underline"
            >
              ← คลังข้อสอบ
            </Link>
            <span className="text-slate-500">
              {selectedSubject ? `${selectedSubject.name} · ` : ""}
              เลือกขั้นตอนที่ต้องการจัดการด้านล่าง
            </span>
          </div>
        ) : (
          <p className="mt-2 max-w-4xl text-sm leading-6 text-slate-500">
            เลือกประเภทสอบเพื่อดูโครงสร้างในหน้าต่างสรุป
            แล้วเลือกชุดที่ต้องการจัดการ
          </p>
        )} */}
          {isSetPage && selected && selectedSet && (
            <nav
              aria-label={`เมนูจัดการ ${selected.name} ชุด ${selectedSet.name}`}
              className="flex min-w-0 flex-1 gap-1.5 overflow-x-auto py-1"
            >
              {setManagementTabs
                .map((tab) => {
                  const warning = menuNeedsAttention(tab.id);
                  const active = managementTab === tab.id;
                  const TabIcon = managementTabIcons[tab.id];
                  const label =
                    tab.id === "overview"
                      ? `ภาพรวมชุด ${selectedSet.name}`
                      : tab.label;
                  const warningHint =
                    tab.id === "content"
                      ? "ยังไม่มีพาร์ทหรือข้อมูลข้อสอบในชุดนี้"
                      : tab.id === "access"
                        ? "มีคำร้องล่าสุดรอการพิจารณา · เปิดเมนูและดำเนินการเพื่อเคลียร์แจ้งเตือน"
                        : "";
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      aria-current={active ? "step" : undefined}
                      title={warning ? warningHint : undefined}
                      onClick={() => openManagementTab(tab.id)}
                      className={`inline-flex shrink-0 items-center gap-1.5 rounded-xl px-2.5 py-2 text-xs font-semibold ${active ? "bg-[#211d4f] text-white" : warning ? "border border-amber-300 bg-amber-50 text-amber-950 hover:bg-amber-100" : "border border-slate-200 bg-white text-slate-700 hover:bg-slate-50"}`}
                    >
                      <TabIcon aria-hidden="true" className="size-4 shrink-0" />
                      {label}
                      {warning && (
                        <span
                          aria-hidden="true"
                          className="inline-flex min-w-5 items-center justify-center rounded-full bg-amber-500 px-1.5 py-0.5 text-[11px] font-extrabold leading-none text-white"
                        >
                          {tab.id === "access" ? unreadAccessCount : "!"}
                        </span>
                      )}
                    </button>
                  );
                })}
            </nav>
          )}
        </div>
      </header>

      {message && (isSetPage || !selected) && (
        <div
          role="status"
          className="rounded-xl border border-blue-200 bg-blue-50 px-4 py-3 text-sm text-blue-900"
        >
          {message}
        </div>
      )}

      {!isSetPage && (
        <section
          aria-label="ประเภทสอบ"
          className="grid gap-3 md:grid-cols-2 xl:grid-cols-4"
        >
          {mainFamilies.map((family) => (
            <div
              key={family.id}
              className={`relative rounded-2xl border px-4 pb-4 pt-5 shadow-sm ${selected?.id === family.id ? "border-indigo-500 bg-indigo-50 ring-1 ring-indigo-200" : "border-slate-200 bg-white hover:border-indigo-300"}`}
            >
              {(() => {
                const status = catalogFamilySaleStatus(family);
                return (
                  <span
                    className={`absolute right-4 top-0 z-10 -translate-y-1/2 rounded-full border px-2.5 py-0.5 text-[11px] font-bold shadow-sm ${status.active ? "border-emerald-200 bg-white text-emerald-700" : "border-slate-200 bg-white text-slate-500"}`}
                  >
                    {status.label}
                  </span>
                );
              })()}
              <div className="flex items-start justify-between gap-2">
                <button
                  type="button"
                  onClick={(event) => {
                    openerRef.current = event.currentTarget;
                    chooseFamily(family.id);
                  }}
                  aria-pressed={selected?.id === family.id}
                  className="flex min-w-0 flex-1 items-center gap-2 text-left"
                >
                  <Image
                    src={family.homeCoverImage || WEBB_MOCK_IMAGE}
                    alt={`รูปปก ${family.name}`}
                    width={48}
                    height={36}
                    unoptimized
                    className="size-12 shrink-0 rounded-lg object-cover"
                  />
                  <b className="text-lg">{family.name}</b>
                </button>
              </div>
              <button
                type="button"
                onClick={(event) => {
                  openerRef.current = event.currentTarget;
                  chooseFamily(family.id);
                }}
                aria-pressed={selected?.id === family.id}
                className="mt-2 block w-full text-left"
              >
                <span className="mt-2 block text-xs leading-5 text-slate-600">
                  {flowText(family.flow)}
                </span>
              </button>
              <span className="mt-2 block text-xs text-slate-500">
                {familySets(family).length} ชุด
              </span>
            </div>
          ))}
        </section>
      )}


      {isSetPage && loaded && (!selected || !selectedSet) && (
        <div className="rounded-2xl border border-slate-200 bg-white p-6 text-sm text-slate-600">
          ไม่พบชุดสอบนี้ใน ข้อมูลในเบราว์เซอร์ปัจจุบัน{" "}
          <Link
            href="/webb/admin/exam-catalog"
            className="font-semibold text-indigo-700 underline"
          >
            กลับไปเลือกชุด
          </Link>
        </div>
      )}

      {isSetPage &&
        selected &&
        selectedSet &&
        managementTab !== "content" &&
        (!isTgatA || managementTab === "overview" || managementTab === "access") && (
          <section className={`space-y-5 rounded-2xl border border-slate-200 bg-white shadow-sm ${managementTab === "access" ? "p-3 sm:p-5" : "p-5"}`}>
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                {/* <p className="text-xs font-bold text-indigo-700">
                  {selected.name}
                  {selectedSubject ? ` · ${selectedSubject.name}` : ""} · ชุด{" "}
                  {selectedSet.name}
                </p> */}
                <h2 className="mt-1 text-xl font-extrabold">
                  {managementTab === "overview"
                    ? `ภาพรวมชุด ${selectedSet.name}`
                    : setManagementTabs.find((tab) => tab.id === managementTab)
                      ?.label}
                </h2>
              </div>

            </div>
            {managementTab === "overview" && (
              <>
                <p className="text-sm leading-6 text-slate-600">
                  เลือกขั้นตอน 1–5 ด้านบนเพื่อจัดการชุดนี้
                  {selected.flow === "subject-first"
                    ? " · วิชาย่อยนี้มีชุดสอบแยกกัน"
                    : ""}
                </p>
                {isTgatFamily && selectedSet.id && (
                  <section aria-label="สถานะการขายชุดสอบ" className="rounded-xl border border-slate-200 bg-slate-50 p-4">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div>
                        <h3 className="text-sm font-semibold">
                          {isCatalogSetOnSale(primaryOffer) ? "เปิดขายแล้ว" : "ยังไม่เปิดขาย"}
                        </h3>
                        {!selectedSaleError && !isCatalogSetOnSale(primaryOffer) && (
                          <p className="mt-1 text-xs text-slate-600">
                            {primaryOffer?.saleReadiness?.reasons.join(" · ") || "กรุณาตั้งค่าแพ็กเกจหลักของชุดสอบ"}
                          </p>
                        )}
                      </div>
                      {primaryOffer && canEdit && (
                        <div className="flex flex-wrap gap-2">
                          {!isCatalogSetOnSale(primaryOffer) && canEditManagedDuration && (
                            <button type="button" className={primaryButton} disabled={saleChanging} onClick={() => void changeTgatSetSale("open")}>
                              เปิดขาย
                            </button>
                          )}
                          {primaryOffer.status === "open" && (
                            <button type="button" className={secondaryButton} disabled={saleChanging} onClick={() => void changeTgatSetSale("draft")}>
                              พักขาย
                            </button>
                          )}
                        </div>
                      )}
                    </div>
                    {selectedSaleError && <p role="alert" className="mt-2 text-sm text-rose-700">{selectedSaleError}</p>}
                  </section>
                )}
                {publicationSetId && (() => {
                  const status = overviewPublication?.data;
                  const failed = overviewPublication && !status;
                  const warning = status && (status.hasDraft || !status.published);
                  const tone = failed ? "border-rose-600 bg-rose-50 text-rose-950"
                    : warning ? "border-amber-500 bg-amber-50 text-amber-950"
                      : status ? "border-emerald-600 bg-emerald-50 text-emerald-950" : "border-slate-300 bg-slate-50 text-slate-700";
                  const Icon = failed || warning ? LuCircleAlert : status ? LuCircleCheck : LuInfo;
                  return (
                    <section aria-label="สถานะเผยแพร่ทั้งชุด" className={`flex items-start gap-3 rounded-r-lg border-l-4 px-4 py-3 ${tone}`}>
                      <Icon aria-hidden="true" className="mt-0.5 size-5 shrink-0" />
                      <div className="min-w-0 space-y-1.5">
                        <h3 className="text-sm font-medium">สถานะเผยแพร่ทั้งชุด</h3>
                        <p role={failed ? "alert" : "status"} className="font-bold">
                          {!overviewPublication ? "กำลังโหลดสถานะเผยแพร่…" : !status ? "โหลดสถานะเผยแพร่ของชุดสอบไม่สำเร็จ"
                            : status.hasDraft ? "ยังไม่เผยแพร่เวอร์ชันใหม่" : status.published ? "เผยแพร่แล้ว" : "ยังไม่เผยแพร่"}
                        </p>
                        {!!status?.issues?.length && (
                          <ul className="list-disc space-y-1 pl-5 text-sm">
                            {status.issues.map((issue, index) => <li key={index}>{issue}</li>)}
                          </ul>
                        )}
                        {warning && (
                          <button type="button" onClick={() => openManagementTab("content")} className="py-1 text-sm font-semibold underline underline-offset-4">
                            ไปที่ข้อสอบและเฉลย
                          </button>
                        )}
                      </div>
                    </section>
                  );
                })()}
                <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
                  {[
                    [
                      "พาร์ท / วิชา",
                      String(selectedSet.parts.length),
                      selectedSet.parts.length
                        ? selectedSet.parts.join(" · ")
                        : "ยังไม่ตั้งค่า",
                    ],
                    [
                      "ชื่อแพ็กเกจรวม",
                      primaryOffer?.name || "—",
                      selectedSet.primaryOffer?.state === "ambiguous"
                        ? "กรุณาตรวจสอบรายการที่ผูกกับชุดสอบ"
                        : primaryOffer?.saleBlockedByPart ? "พักขาย · ปิดทุกพาร์ทในแพ็กเกจ"
                        : isCatalogSetOnSale(primaryOffer)
                          ? "เปิดขาย"
                          : primaryOffer?.saleReadiness?.reasons.join(" · ") || "ยังไม่เปิดขาย",
                    ],
                    [
                      "สิทธิ์ / คำร้อง",
                      scopedRequestTotal === null ? "—" : String(scopedEntitlementCount + scopedRequestTotal),
                      `${scopedEntitlementCount} สิทธิ์ · ${scopedRequestTotal ?? "—"} คำร้อง`,
                    ],
                    [
                      "การเข้าสอบ",
                      String(scopedAttempts?.total ?? "—"),
                      `${scopedAttempts?.submitted ?? "—"} ส่งแล้ว · ${scopedAttempts?.inProgress ?? "—"} กำลังสอบ`,
                    ],
                    [
                      "ผลสอบ",
                      String(currentResultCount),
                      `${currentResultCount} ผลปัจจุบัน · ${historyResultCount} ผลในประวัติ · ${scopedRankingTotal} Ranking · ${solutionsAvailable ? scopedSolutions.length : "—"} สื่อเฉลย`,
                    ],
                  ].map(([label, value, detail]) => (
                    <article
                      key={label}
                      className="rounded-xl border border-slate-200 bg-slate-50 p-4"
                    >
                      <p className="text-xs font-semibold text-slate-500">
                        {label}
                      </p>
                      <p className="mt-1 text-lg font-extrabold text-slate-900">
                        {value}
                      </p>
                      <p className="mt-1 text-xs leading-5 text-slate-600">
                        {detail}
                      </p>
                    </article>
                  ))}
                </div>

              </>
            )}
            {managementTab === "access" && (
              <CatalogSetAccess
                purchases={scopedPurchases}
                familyName={selected.name}
                setName={selectedSet.name}
                onChanged={() => refreshSetActivity.current()}
              />
            )}
            {managementTab === "results" && (
              <article className="rounded-xl border border-slate-200 p-4">
                <h3 className="font-bold">ผลคะแนนจากการส่งข้อสอบ</h3>
                <p className="mt-1 text-sm text-slate-600">
                  {currentResultCount} ผลปัจจุบัน · {historyResultCount} ผลในประวัติ · {scopedRankingTotal} รายการใน Ranking
                </p>
                <p className="mt-4 rounded-lg bg-slate-50 p-3 text-xs text-slate-600">
                  Client เปิดดูผลหลังส่งข้อสอบ และ Ranking อ่านจากผลสอบที่บันทึกในระบบฐานข้อมูล
                </p>
              </article>
            )}
            {managementTab === "solutions" &&
              selected.id === "tgat" && (
                <WebBAdminDemo
                  key={`tgat-solution-media-${selectedSet.id}`}
                  activeScreen="exam-management"
                  initialExamTab="solutions"
                  initialProductId={managementProductId || initialProductId}
                  initialSetId={selectedSet.id}
                  embedded
            hideProductSelector
                />
              )}
            {managementTab === "solutions" &&
              selected.id !== "tgat" && (
                !solutionsAvailable ? (
                  <p className="rounded-xl bg-slate-50 p-4 text-sm text-slate-600">ไม่สามารถแสดงข้อมูลสื่อเฉลยได้</p>
                ) : scopedSolutions.length > 0 ? (
                  <div className="space-y-3 rounded-xl border border-slate-200 p-4">
                    {scopedSolutions.map((sol) => (
                      <div key={sol.id} className="rounded-xl bg-slate-50 p-4">
                        <p className="font-semibold">{sol.title || `สื่อเฉลย ${selected.name} ชุด ${selectedSet.name}`}</p>
                        <span className="mt-2 inline-flex rounded-full bg-slate-200 px-2.5 py-1 text-xs font-semibold text-slate-700">
                          {sol.active ? "เผยแพร่แล้ว" : "ยังไม่เผยแพร่"}
                        </span>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="rounded-xl bg-slate-50 p-4 text-sm text-slate-600">
                    ยังไม่มีสื่อเฉลยสำหรับ {selected.name} ชุด {selectedSet.name}
                  </p>
                )
              )}
            <p className="text-xs text-slate-500">
              ข้อมูลเชื่อมต่อกับฐานข้อมูลระบบจริง
            </p>
          </section>
        )}

      {selected &&
        (!isSetPage ||
          (selectedSet &&
            managementTab === "content")) && (
          <ExamSetDetailModal
            model={{
              isSetPage,
              selected,
              selectableSubjects,
              selectedSubject,
              selectedSet,
              dialogRef,
              closeButtonRef,
              closeModal,
              openFamilyContentEditor,
              canEdit,
              flowText,
              setSubjectId,
              setSetId,
              sets,
              selectedSetIds,
              setSelectedSetIds,
              salesAction,
              setSalesAction,
              applySalesAction,
              onSaveSetSettings: saveSetSettings,
              onLoadScoreCategories: loadScoreCategories,
              onSaveScoreCategories: saveScoreCategories,
              removeItem,
              refreshCatalog: refreshCatalogData,
              message,
              managementTab,
              partIssues,
              openPartModal,
              openExamPreview,
              downloadCsvData,
              onAddSet: () => setExamSetFormModal({ isOpen: true, mode: "create", set: null }),
              onEditSet: (set) => setExamSetFormModal({ isOpen: true, mode: "edit", set }),
              onDeleteSet: (set) => setDeleteSafetyModal({ isOpen: true, set }),
            }}
          />
        )}

      {selected && (
        <>
          <ExamSetFormModal
            isOpen={examSetFormModal.isOpen}
            mode={examSetFormModal.mode}
            family={selected}
            subject={selectedSubject}
            initialSet={examSetFormModal.set}
            canOpenSale={!isTgatFamily || canEditManagedDuration}
            onClose={() => setExamSetFormModal({ isOpen: false, mode: "create", set: null })}
            onSubmit={examSetFormModal.mode === "create" ? handleCreateExamSet : handleEditExamSet}
          />
          <ExamSetDeleteSafetyModal
            isOpen={deleteSafetyModal.isOpen}
            set={deleteSafetyModal.set}
            family={selected}
            subject={selectedSubject}
            onClose={() => setDeleteSafetyModal({ isOpen: false, set: null })}
            onConfirmDelete={handleDeleteExamSet}
            onDeactivate={handleDeactivateExamSet}
          />
        </>
      )}

      {isTgatA &&
        managementTab === "content" &&
        selectedSet.parts.length > 0 && (
          <p className="text-xs text-slate-500">
            เปิดแถวพาร์ทด้วยปุ่ม “จัดการ” เพื่อกำหนดจำนวนข้อ รูปแบบคำตอบ
            เฉลย และไฟล์ข้อสอบ แล้วตรวจข้อมูลก่อนบันทึกใช้กับนักเรียน
          </p>
        )}
      {isTgatA &&
        ["results", "solutions"].includes(
          managementTab,
        ) && (
          <WebBAdminDemo
            key={`${managementTab}-${selectedSet.id}-${managementProductId || initialProductId || ""}`}
            activeScreen="exam-management"
            initialExamTab={managementTab}
            initialProductId={managementProductId || initialProductId}
            initialSetId={selectedSet.id}
            embedded
            hideProductSelector
            onStepChange={(tab, productId) => {
              if (productId) {
                const part = selectedSet?.parts.find((item) =>
                  item.toLowerCase().startsWith(productId),
                );
                if (part) {
                  openPartModal("manage", part);
                  return;
                }
              }
              openManagementTab(tab);
            }}
          />
        )}

      <ExamSetPartEditorModal
        model={{
          partModal,
          setPartModal,
          closePartModal,
          markContentDirty: () => { contentDirtyRef.current = true; },
          selected,
          selectedSubject,
          selectedSet,
          isTgatA,
          managedPartProductId,
          savePartModal,
          lockTgatAnswerRows,
        }}
      />

      {isSetPage && <hr className="text-red-500" />}

      {examPreviewProductId && examPreviewSet && portalTarget && (() => {
        const examProduct = WEBB_PRODUCTS.find((product) => product.id === examPreviewProductId) || {
          id: examPreviewProductId,
          name: examPreviewProductId.toUpperCase(),
          parts: "",
          description: "",
          price: 0,
          color: "#211d4f",
        };
        return createPortal(
          <div className="wb-exam-preview-shell fixed inset-0 z-[10000] h-[100dvh] w-screen overflow-y-auto bg-white" role="dialog" aria-modal="true" aria-label={`Preview ข้อสอบ ${examProduct.name}`}>
            <div className="sticky top-0 z-[10002] flex shrink-0 items-center justify-between border-b border-indigo-950 bg-[#211d4f] px-4 py-2.5 text-white shadow-md">

              <button
                type="button"
                onClick={() => setExamPreviewProductId(null)}
                className="inline-flex items-center gap-1.5 rounded-lg bg-white/15 px-3.5 py-1.5 text-xs font-bold text-white hover:bg-white/25 transition-colors cursor-pointer"
              >
                กลับหน้ารายการ
              </button>
            </div>
            <WebBExam
              key={`preview-${examPreviewSet?.id}`}
              product={examProduct}
              examSet={examPreviewSet?.name}
              previewMode
              previewKind={examPreviewSet?.kind}
              previewExamSetId={examPreviewSet?.id}
              onPreviewExit={() => setExamPreviewProductId(null)}
            />
          </div>,
          portalTarget,
        );
      })()}

      <WebBFamilyContentModal
        model={{
          familyContentDraft,
          setFamilyContentDraft,
          saveFamilyContent,
          familyContentSaving,
          canEditManagedDuration,
          familyVisibility: families.find((family) => family.id === familyContentDraft?.id)?.visibility,
          publishTgatFamily,
        }}
      />
    </main>
  );
}
