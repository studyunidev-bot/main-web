"use client";

import { createCanonicalRetryRequest, rejectCanonicalRetryRequest } from "./demo-store";
import { newMockId } from "./student/canonical-identity";
import { readAdminPermissions } from "./admin/mock-access";

import Link from "next/link";
import { useContext, useEffect, useMemo, useRef, useState } from "react";
import { WEBB_PRODUCTS, formatThaiDateTime, formatThaiDateTimeValue } from "./data";
import {
  productsOverlap,
  approveCanonicalRetryRequest,
  readDemoPurchases,
  safeRead,
  type DemoPurchase,
} from "./demo-store";
import { WebBAdminRoleContext } from "./WebBAdminAccess";
import { toast } from "react-toastify";
import AdminSelect from "@/components/ui/AdminSelect";
import { LuPlus, LuCheck, LuX, LuMessageSquare, LuImage, LuUpload, LuTrash2 } from "react-icons/lu";
import WebBModalPortal from "./WebBModalPortal";
import WebBAdminInput from "./WebBAdminInput";
import WebBAdminTable, {
  adminTableCellClass as td,
  adminTableHeadClass as th,
} from "./WebBAdminTable";
import { adminMockKey, readAdminMockPurchases, writeAdminMockPurchases, WEBB_ADMIN_MOCK_UPDATED } from "./webb-admin-mock-store";
import { approvalScreenStatus, isPendingExamRequest, type MockExamRequestStatus } from "./admin/request-model";
import { approveLegacyApproval, createLegacyApproval, rejectLegacyApproval } from "./admin/fixture-approval-operations";
import { createAdminRetryCaseApi, decideAdminRetryRequestApi, fetchAdminApprovalsApi, isLiveWebbAdmin, searchAdminRetryCaseCandidatesApi, WEBB_ADMIN_RETRY_REQUESTS_UPDATED, type AdminRetryCaseCandidate } from "./admin/webb-admin-api";
import { initialOrders } from "./admin/admin-fixtures";
import { getAdminLiveListStatus, resolveAdminLiveListMessage } from "./admin/admin-live-list-state";

type Ticket = {
  id: string;
  student: string;
  product: string;
  productId?: string;
  purchaseRef?: string;
  purchaseId?: string;
  canonicalId?: string;
  username?: string;
  examSet?: string;
  reason: string;
  date: string;
  status: MockExamRequestStatus;
  evidenceImage?: string;
};
export type ExamRequest = Ticket;
const initialTickets: Ticket[] = [{ id: "TKT-2570-0001", student: "วริศรา รุ่งเรือง", product: "Full TGAT · ชุด A", productId: "tgat-full", purchaseRef: "DO-2570-0007", username: "varisara", examSet: "A", reason: "อินเทอร์เน็ตขัดข้องระหว่างทำ TGAT3 ระบบส่งคำตอบไม่ครบ ขอเปิดสอบใหม่ตามสิทธิ์รายการซื้อ", date: "2026-10-06 11:42", status: "รอตรวจ" }];
export function readExamRequests(): Ticket[] {
  const saved = safeRead<unknown>(adminMockKey("tickets"), initialTickets);
  const rows = Array.isArray(saved) && saved.every((row): row is Ticket =>
    row !== null && typeof row === "object" &&
    typeof row.id === "string" && typeof row.student === "string" &&
    typeof row.product === "string" && typeof row.reason === "string" &&
    typeof row.date === "string" &&
    ["รอตรวจ", "รอตรวจสอบ", "อนุมัติ", "ไม่อนุมัติ"].includes(row.status),
  ) ? saved as Ticket[] : initialTickets;
  return rows.map((row) => ({ ...row, status: approvalScreenStatus(row.status) }));
}

export default function WebBExamApprovals({
  compact = false,
  productId,
  productName,
  examSet,
  canManage,
}: {
  compact?: boolean;
  productId?: string;
  productName?: string;
  examSet?: string;
  canManage?: boolean;
}) {
  const role = useContext(WebBAdminRoleContext);
  const [roleCanView, setRoleCanView] = useState(role === "Super Admin");
  const [roleCanManage, setRoleCanManage] = useState(role === "Super Admin");
  const canView = role === "Super Admin" || roleCanView;
  const canEdit = canManage ?? roleCanManage;
  const liveMode = isLiveWebbAdmin();
  const [tickets, setTickets] = useState<Ticket[]>(() => liveMode ? [] : initialTickets);
  const [liveLoading, setLiveLoading] = useState<boolean>(liveMode);
  const [liveError, setLiveError] = useState("");
  const [statusFilter, setStatusFilter] = useState("ทั้งหมด");
  const [approvalQuery, setApprovalQuery] = useState("");
  const [approvalPage, setApprovalPage] = useState(0);
  const [approvalPageSize, setApprovalPageSize] = useState(10);
  const [approvalPagination, setApprovalPagination] = useState<{ page: number; limit: number; total: number; totalPages: number } | null>(null);
  const approvalRequestRef = useRef(0);
  const [decisionVersion, setDecisionVersion] = useState(0);
  const liveServerFilters = isLiveWebbAdmin() && !productId && !examSet;
  const liveListStatus = getAdminLiveListStatus({ rows: tickets, loading: liveLoading, error: liveError });
  const [isCreateCaseOpen, setIsCreateCaseOpen] = useState(false);
  const [selectedPurchaseRef, setSelectedPurchaseRef] = useState("");
  const [caseStudentQuery, setCaseStudentQuery] = useState("");
  const [caseCandidates, setCaseCandidates] = useState<AdminRetryCaseCandidate[]>([]);
  const [caseCandidateLoading, setCaseCandidateLoading] = useState(false);
  const [caseStudentId, setCaseStudentId] = useState("");
  const [caseReason, setCaseReason] = useState("");
  const [caseImage, setCaseImage] = useState("");
  const [initialDecision, setInitialDecision] = useState<"approve" | "pending">("approve");

  useEffect(() => {
    if (!isCreateCaseOpen || !isLiveWebbAdmin() || caseStudentQuery.trim().length < 2) {
      setCaseCandidates([]);
      setCaseCandidateLoading(false);
      return;
    }
    let active = true;
    const timeout = window.setTimeout(() => {
      setCaseCandidateLoading(true);
      void searchAdminRetryCaseCandidatesApi(caseStudentQuery.trim()).then((result) => {
        if (active) setCaseCandidates(result.data);
      }).catch((error) => {
        if (active) {
          setCaseCandidates([]);
          toast.error(error instanceof Error ? error.message : "ค้นหานักเรียนไม่สำเร็จ");
        }
      }).finally(() => { if (active) setCaseCandidateLoading(false); });
    }, 250);
    return () => { active = false; window.clearTimeout(timeout); };
  }, [isCreateCaseOpen, caseStudentQuery]);

  useEffect(() => {
    const refreshPermission = () => {
      if (role === "Super Admin") {
        setRoleCanView(true);
        setRoleCanManage(true);
        return;
      }
      try {
        const permissions = readAdminPermissions<Record<string, { students?: { view?: boolean; approve?: boolean } }>>(adminMockKey("role-permissions"));
        const studentPermissions = permissions?.[role]?.students;
        setRoleCanView(studentPermissions?.view ?? role === "Support");
        const approvalPermission = studentPermissions?.approve;
        setRoleCanManage(approvalPermission ?? role === "Support");
      } catch {
        setRoleCanView(false);
        setRoleCanManage(false);
      }
    };
    refreshPermission();
    window.addEventListener("storage", refreshPermission);
    window.addEventListener(WEBB_ADMIN_MOCK_UPDATED, refreshPermission);
    return () => {
      window.removeEventListener("storage", refreshPermission);
      window.removeEventListener(WEBB_ADMIN_MOCK_UPDATED, refreshPermission);
    };
  }, [role]);

  useEffect(() => {
    if (isLiveWebbAdmin()) {
      let active = true;
      const requestId = ++approvalRequestRef.current;
      setLiveLoading(true);
      setLiveError("");
      void fetchAdminApprovalsApi({
        ...(liveServerFilters ? {
          q: approvalQuery.trim() || undefined,
          status: statusFilter as "ทั้งหมด" | "รอตรวจ" | "อนุมัติ" | "ไม่อนุมัติ",
          page: approvalPage + 1,
          limit: approvalPageSize,
        } : { page: 1, limit: 50 }),
      }).then((result) => {
        if (!active || requestId !== approvalRequestRef.current) return;
        const mapped: Ticket[] = result.data.map((request) => ({
          id: request.requestRef,
          student: `${request.student.firstName} ${request.student.lastName}`.trim(),
          username: request.student.account?.username,
          product: request.purchase?.subjectTitle || request.purchase?.productId || "",
          productId: request.purchase?.productId,
          purchaseRef: request.purchase?.order.orderRef,
          examSet: request.purchase?.setName,
          reason: request.reason,
          date: request.createdAt,
          status: request.status === "APPROVED" ? "อนุมัติ" : request.status === "REJECTED" ? "ไม่อนุมัติ" : "รอตรวจ",
        }));
        setTickets(mapped);
        setApprovalPagination(liveServerFilters ? result.pagination : null);
        setLiveError("");
      }).catch((error) => {
        if (!active || requestId !== approvalRequestRef.current) return;
        const message = error instanceof Error ? error.message : "โหลดคำร้องจาก WebB ไม่สำเร็จ";
        setTickets([]);
        setApprovalPagination(null);
        setLiveError(message);
        toast.error(message);
      }).finally(() => {
        if (active && requestId === approvalRequestRef.current) setLiveLoading(false);
      });
      return () => { active = false; };
    }
    setLiveLoading(false);
    setLiveError("");
    const refresh = () => {
      const nextTickets = readExamRequests();
      setTickets(nextTickets);
    };
    refresh();
    window.addEventListener("storage", refresh);
    window.addEventListener(WEBB_ADMIN_MOCK_UPDATED, refresh);
    return () => {
      window.removeEventListener("storage", refresh);
      window.removeEventListener(WEBB_ADMIN_MOCK_UPDATED, refresh);
    };
  }, [approvalPage, approvalPageSize, approvalQuery, liveServerFilters, productId, examSet, statusFilter, decisionVersion]);

  const visibleTickets = useMemo(
    () =>
      tickets.filter((ticket) => {
        const matchesProduct =
          !productId ||
          (ticket.productId
            ? productsOverlap(productId, ticket.productId)
            : productsOverlap(productId, ticket.product || productName || ""));
        const matchesSet = !examSet || (ticket.examSet || "A").toLocaleUpperCase() === examSet.toLocaleUpperCase();
        return (
          matchesProduct &&
          matchesSet &&
          (statusFilter === "ทั้งหมด" || ticket.status === statusFilter)
        );
      }),
    [tickets, productId, productName, examSet, statusFilter],
  );

  function refreshLiveRequests() {
    setDecisionVersion((version) => version + 1);
    window.dispatchEvent(new Event(WEBB_ADMIN_RETRY_REQUESTS_UPDATED));
  }

  async function approve(ticket: Ticket) {
    if (isLiveWebbAdmin()) {
      try { await decideAdminRetryRequestApi(ticket.id, "APPROVE"); refreshLiveRequests(); toast.success("เปิดสิทธิ์รอบใหม่ให้ " + ticket.student + " แล้ว · ประวัติเดิมยังอยู่"); }
      catch (error) { toast.error(error instanceof Error ? error.message : "อนุมัติคำร้องไม่สำเร็จ"); }
      return;
    }
    if (!ticket.purchaseRef || !ticket.productId || !ticket.username) {
      toast.error("คำร้องนี้ยังไม่ได้ผูกกับรายการซื้อ จึงอนุมัติสิทธิ์ไม่ได้");
      return;
    }
    if (ticket.purchaseId && ticket.canonicalId) {
      const current = readExamRequests().find((row) => row.canonicalId === ticket.canonicalId);
      if (!current || !await approveCanonicalRetryRequest(ticket.canonicalId, ticket.purchaseId).catch(() => false)) {
        toast.error("ไม่พบรายการซื้อที่ชำระแล้ว หรือคำร้องได้รับการพิจารณาแล้ว");
        return;
      }
      setTickets(readExamRequests());
      toast.success("เปิดสิทธิ์รอบใหม่ให้ " + ticket.student + " แล้ว · ประวัติเดิมยังอยู่");
      return;
    }
    if (!await approveLegacyApproval(ticket, tickets, `ผู้ดูแลระบบ · ${role}`)) {
      toast.error("ไม่พบรายการซื้อที่ผูกกับคำร้องนี้ กรุณาตรวจสอบรายการซื้อก่อนอนุมัติ");
      return;
    }
    setTickets(readExamRequests());
    toast.success("เปิดสิทธิ์รอบใหม่ให้ " + ticket.student + " แล้ว · ประวัติเดิมยังอยู่");
  }

  async function reject(ticket: Ticket) {
    if (isLiveWebbAdmin()) {
      try { await decideAdminRetryRequestApi(ticket.id, "REJECT"); refreshLiveRequests(); toast.info("ปฏิเสธคำร้อง " + ticket.id + " แล้ว"); }
      catch (error) { toast.error(error instanceof Error ? error.message : "ปฏิเสธคำร้องไม่สำเร็จ"); }
      return;
    }
    if (ticket.canonicalId) {
      if (!await rejectCanonicalRetryRequest(ticket.canonicalId).catch(() => false)) { toast.error("คำร้องนี้ได้รับการพิจารณาแล้ว หรือบันทึกไม่สำเร็จ"); return; }
      setTickets(readExamRequests());
      toast.info("ปฏิเสธคำร้อง " + ticket.id + " แล้ว");
      return;
    }
    await rejectLegacyApproval(ticket, tickets, `ผู้ดูแลระบบ · ${role}`);
    setTickets(readExamRequests());
    toast.info("ปฏิเสธคำร้อง " + ticket.id + " แล้ว");
  }

  async function handleCreateCase() {
    if (isLiveWebbAdmin()) {
      if (caseImage) {
        toast.error("เคส Live ยังไม่รองรับการบันทึกไฟล์รูป กรุณาลบภาพแนบแล้วใส่รายละเอียดในช่องเหตุผล");
        return;
      }
      const student = caseCandidates.find((candidate) => candidate.id === caseStudentId);
      const purchase = student?.purchases.find((candidate) => candidate.id === selectedPurchaseRef);
      if (!student || !purchase) { toast.error("ค้นหาและเลือกรายการซื้อที่เข้าเงื่อนไขก่อนบันทึก"); return; }
      try {
        const result = await createAdminRetryCaseApi({
          studentId: student.id, purchaseId: purchase.id, attemptRef: purchase.attemptRef,
          reason: caseReason.trim(), decision: initialDecision,
        });
        refreshLiveRequests();
        toast.success(initialDecision === "approve" ? `เปิดสิทธิ์สอบใหม่ให้ ${student.name} แล้ว · ${purchase.title} ชุด ${purchase.setName}` : `บันทึกเคส ${result.data.requestRef} เพื่อรอตรวจแล้ว`);
        setIsCreateCaseOpen(false);
        setCaseReason("");
        setCaseImage("");
        setCaseStudentQuery("");
        setCaseStudentId("");
        setSelectedPurchaseRef("");
      } catch (error) {
        toast.error(error instanceof Error ? error.message : "บันทึกเคสสอบใหม่ไม่สำเร็จ");
      }
      return;
    }
    const purchases = [...readDemoPurchases().filter((p) => p.id && p.paymentStatus === "paid"), ...readAdminMockPurchases()];
    const purchase = purchases.find((p) => (p.id || p.ref) === selectedPurchaseRef) || purchases[0];
    if (!purchase) {
      toast.error("กรุณาเลือกรายการซื้อของผู้เรียน");
      return;
    }
    const studentName = purchase.profileSnapshot
      ? `${purchase.profileSnapshot.firstName} ${purchase.profileSnapshot.lastName}`.trim()
      : "ผู้เรียน";
    const product = WEBB_PRODUCTS.find((p) => p.id === purchase.productId);
    const productName = product ? product.name : purchase.productId;
    const examSet = purchase.examSet || "A";
    const ticketId = `TKT-${new Date().getFullYear() + 543}-${String(Date.now()).slice(-4)}`;
    const fullReason = caseReason.trim() || "ผู้เรียนแจ้งเหตุขัดข้อง ขอเปิดสิทธิ์สอบใหม่";

    const newTicket: Ticket = {
      id: ticketId,
      student: studentName,
      product: `${productName} · ชุด ${examSet}`,
      productId: purchase.productId,
      purchaseRef: purchase.ref,
      ...(purchase.id ? { purchaseId: purchase.id, canonicalId: `webb-request:${newMockId()}` } : {}),
      username: purchase.profileSnapshot.username,
      examSet,
      reason: fullReason,
      date: new Date().toISOString(),
      status: initialDecision === "approve" ? "อนุมัติ" : "รอตรวจ",
      evidenceImage: caseImage || undefined,
    };

    if (purchase.id && newTicket.canonicalId) {
      const success = await createCanonicalRetryRequest({ ...newTicket, canonicalId: newTicket.canonicalId, purchaseId: purchase.id }, initialDecision === "approve").catch(() => false);
      setTickets(readExamRequests());
      if (!success) { toast.error("ไม่สามารถบันทึกคำร้องหรือเปิดสิทธิ์ได้ กรุณาลองอีกครั้ง"); return; }
      toast.success("บันทึกคำร้องเรียบร้อยแล้ว");
      setIsCreateCaseOpen(false);
      setCaseReason("");
      setCaseImage("");
      return;
    }
    if (initialDecision === "approve") {
      if (!await createLegacyApproval(newTicket, tickets, `ผู้ดูแลระบบ · ${role}`, true)) { toast.error("ไม่พบรายการซื้อที่ชำระแล้ว"); return; }
      setTickets(readExamRequests());
      toast.success(`เปิดเคสและอนุมัติสิทธิ์สอบใหม่ให้ ${studentName} เรียบร้อยแล้ว`);
    } else {
      await createLegacyApproval(newTicket, tickets, `ผู้ดูแลระบบ · ${role}`, false);
      setTickets(readExamRequests());
      toast.success(`บันทึกเคสขอสอบใหม่ ${ticketId} เรียบร้อยแล้ว`);
    }

    setIsCreateCaseOpen(false);
    setCaseReason("");
    setCaseImage("");
  }

  const statusTone: Record<Ticket["status"], string> = {
    รอตรวจ: "bg-amber-100 text-amber-800",
    รอตรวจสอบ: "bg-amber-100 text-amber-800",
    อนุมัติ: "bg-emerald-100 text-emerald-800",
    ไม่อนุมัติ: "bg-rose-100 text-rose-700",
  };

  return (
    <div className="space-y-4 text-slate-900">
      {!compact && (
        <header className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <span className="text-xs font-bold uppercase tracking-[.18em] text-amber-700">STUDY UNITH · WEB B</span>
            <h1 className="mt-1 text-2xl font-extrabold">อนุมัติเปิดสอบใหม่</h1>
            <p className="mt-1 text-sm text-slate-500">บันทึกเคสขอสอบใหม่จากนักเรียน (ทาง LINE) และเปิดสิทธิ์สอบใหม่ในระบบ</p>
          </div>
          <div className="flex items-center gap-2">
            {canEdit && (
              <button
                type="button"
                onClick={() => { setIsCreateCaseOpen(true); setCaseStudentQuery(""); setCaseStudentId(""); setSelectedPurchaseRef(""); }}
                className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-bold text-white shadow-sm hover:bg-indigo-700"
              >
                <LuPlus className="size-4" />
                <span>เปิดเคสขอสอบใหม่ (จาก LINE)</span>
              </button>
            )}
            <Link className="rounded-xl border border-slate-200 px-4 py-2.5 text-sm font-semibold" href="/webb/admin/real-exams">กลับไปชุดจริง</Link>
          </div>
        </header>
      )}
      {!canView ? (
        <p className="rounded-xl bg-slate-100 p-3 text-sm text-slate-600">บทบาท {role} ไม่มีสิทธิ์ดูคำร้องสอบใหม่</p>
      ) : (
        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="mb-4">
            <h2 className="font-bold">คำร้องและรายการรออนุมัติ</h2>
            <p className="mt-1 text-xs text-slate-500">ตรวจเทียบกับรายการซื้อและชุดข้อสอบก่อนอนุมัติ · ประวัติเดิมยังอยู่หลังเปิดสิทธิ์รอบใหม่</p>
          </div>
          {!canEdit && <p className="mb-4 rounded-xl bg-slate-100 p-3 text-sm text-slate-600">บทบาท {role} ดูคำร้องได้ แต่ไม่มีสิทธิ์จัดการคำร้อง</p>}
          {liveMode && visibleTickets.length > 0 && liveListStatus === "loading" && (
            <p role="status" className="mb-3 rounded-xl bg-slate-50 p-3 text-sm text-slate-600">กำลังโหลดข้อมูลจาก WebB API…</p>
          )}
          {liveMode && visibleTickets.length > 0 && liveListStatus === "error" && (
            <p role="alert" className="mb-3 rounded-xl bg-rose-50 p-3 text-sm text-rose-700">โหลดข้อมูลจาก WebB API ไม่สำเร็จ: {liveError}</p>
          )}
          <WebBAdminTable
            rows={visibleTickets}
            getSearchText={(ticket) =>
              [ticket.id, ticket.student, ticket.username, ticket.product, ticket.productId, ticket.purchaseRef, ticket.reason]
                .filter(Boolean)
                .join(" ")
            }
            searchPlaceholder="ค้นหาผู้เรียน เลขคำร้อง หรือรายการซื้อ"
            ariaLabel="ตารางคำร้องสอบใหม่"
            emptyMessage={resolveAdminLiveListMessage(
              liveMode ? liveListStatus : "empty",
              liveError,
              statusFilter === "ทั้งหมด" ? "ยังไม่มีคำร้องขอสอบใหม่จากผู้เรียน" : "ไม่พบคำร้องตามตัวกรองนี้",
            )}
            resetKey={statusFilter}
            searchQuery={liveServerFilters ? approvalQuery : undefined}
            onSearchQueryChange={liveServerFilters ? (value) => { setApprovalQuery(value); setApprovalPage(0); } : undefined}
            serverPagination={approvalPagination ? {
              totalItems: approvalPagination.total,
              pageSize: approvalPageSize,
              page: approvalPagination.page - 1,
              pageCount: Math.max(1, approvalPagination.totalPages),
              onPageChange: setApprovalPage,
              onPageSizeChange: (size) => { setApprovalPageSize(size); setApprovalPage(0); },
            } : undefined}
            toolbar={
              <div className="flex flex-wrap items-center gap-2">
                <div className="min-w-44">
                  <AdminSelect
                    value={statusFilter}
                    onChange={(value) => { setStatusFilter(value); setApprovalPage(0); }}
                    ariaLabel="กรองสถานะคำร้อง"
                    options={["ทั้งหมด", "รอตรวจ", "อนุมัติ", "ไม่อนุมัติ"].map((value) => ({
                      value,
                      label: value,
                    }))}
                  />
                </div>
                {canEdit && (
                  <button
                    type="button"
                    onClick={() => { setIsCreateCaseOpen(true); setCaseStudentQuery(""); setCaseStudentId(""); setSelectedPurchaseRef(""); }}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-3.5 py-2 text-xs font-bold text-white shadow-sm hover:bg-indigo-700 whitespace-nowrap"
                  >
                    <LuPlus className="size-3.5" />
                    <span>เปิดเคสใหม่</span>
                  </button>
                )}
              </div>
            }
          >
            {(pageTickets) => (
              <table className="w-full min-w-[1040px] text-left">
                <thead>
                  <tr>
                    {["คำร้อง / วันเวลา", "ผู้เรียน", "ชุด / รายการซื้อ", "เหตุผล", "สถานะ", "การทำงาน"].map((heading) => (
                      <th className={th} key={heading}>{heading}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {pageTickets.map((ticket) => (
                    <tr key={ticket.id}>
                      <td className={td}><b>{ticket.id}</b><small className="mt-1 block text-xs text-slate-400">{formatThaiDateTimeValue(ticket.date)}</small></td>
                      <td className={td}><b>{ticket.student}</b><small className="mt-1 block text-xs text-slate-400">{ticket.username || "ไม่พบชื่อบัญชี"}</small></td>
                      <td className={td}>{ticket.product} · ชุด {ticket.examSet || "A"}
                        </td>
                      <td className={td}>
                        <div>{ticket.reason}</div>
                        {ticket.evidenceImage && (
                          <div className="mt-1">
                            <a
                              href={ticket.evidenceImage}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 rounded bg-indigo-50 px-2 py-0.5 text-[11px] font-semibold text-indigo-700 hover:bg-indigo-100"
                            >
                              <LuImage className="size-3" />
                              <span>ดูรูปหลักฐาน</span>
                            </a>
                          </div>
                        )}
                      </td>
                      <td className={td}><span className={"rounded-full px-2.5 py-1 text-xs font-bold " + statusTone[ticket.status]}>{ticket.status}</span></td>
                      <td className={td}>
                        {isPendingExamRequest(ticket.status) ? (
                          <div className="flex gap-2">
                            <button disabled={!canEdit || !ticket.purchaseRef} className="rounded-lg bg-[#211d4f] px-3 py-2 text-xs font-bold text-white disabled:cursor-not-allowed disabled:bg-slate-300" onClick={() => approve(ticket)}>อนุมัติ</button>
                            <button disabled={!canEdit} className="rounded-lg border border-rose-200 px-3 py-2 text-xs font-bold text-rose-700 disabled:opacity-50" onClick={() => reject(ticket)}>ปฏิเสธ</button>
                          </div>
                        ) : <span className="text-xs text-slate-500">ดำเนินการแล้ว</span>}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </WebBAdminTable>
        </section>
      )}

      {isCreateCaseOpen && (
        <WebBModalPortal>
          <div
            className="fixed inset-0 z-[9999] flex items-center justify-center bg-slate-950/75 p-3 backdrop-blur-sm sm:p-6"
            onMouseDown={(e) => {
              if (e.target === e.currentTarget) setIsCreateCaseOpen(false);
            }}
          >
            <section
              role="dialog"
              aria-modal="true"
              aria-labelledby="create-case-title"
              className="flex max-h-[92vh] w-full max-w-xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl"
            >
              <div className="flex shrink-0 items-center justify-between border-b border-slate-200 px-6 py-4">
                <div>
                  <span className="text-xs font-bold uppercase tracking-wider text-indigo-700">
                    เจ้าหน้าที่บันทึกเคส
                  </span>
                  <h2 id="create-case-title" className="mt-0.5 text-lg font-bold text-slate-900">
                    เปิดเคสขอสอบใหม่
                  </h2>

                </div>
                <button
                  type="button"
                  onClick={() => setIsCreateCaseOpen(false)}
                  className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
                  aria-label="ปิดหน้าต่าง"
                >
                  <LuX className="size-4" />
                </button>
              </div>

              <div className="flex-1 space-y-4 overflow-y-auto p-6">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    นักเรียน
                  </label>
                  {isLiveWebbAdmin() ? (
                    <div className="space-y-3">
                      <WebBAdminInput
                        value={caseStudentQuery}
                        onChange={(event) => { setCaseStudentQuery(event.target.value); setCaseStudentId(""); setSelectedPurchaseRef(""); }}
                        placeholder="ค้นหาชื่อ ชื่อผู้ใช้ อีเมล เบอร์โทร หรือรหัสนักเรียน"
                        aria-label="ค้นหานักเรียน"
                      />
                      {caseCandidateLoading && <p className="text-xs text-slate-500" role="status">กำลังค้นหานักเรียน…</p>}
                      {!caseCandidateLoading && caseStudentQuery.trim().length >= 2 && caseCandidates.length === 0 && <p className="text-xs text-slate-500">ไม่พบนักเรียนที่ตรงกับคำค้น</p>}
                      {caseCandidates.length > 0 && (
                        <AdminSelect
                          value={caseStudentId}
                          onChange={(value) => { setCaseStudentId(value); setSelectedPurchaseRef(""); }}
                          ariaLabel="เลือกนักเรียน"
                          placeholder="เลือกนักเรียน"
                          options={caseCandidates.map((candidate) => ({ value: candidate.id, label: `${candidate.name} · ${candidate.username || candidate.email}${candidate.purchases.length ? ` · รายการที่ขอสอบใหม่ได้ ${candidate.purchases.length}` : " · ไม่มีรายการที่เข้าเงื่อนไข"}` }))}
                        />
                      )}
                      {caseStudentId && (() => {
                        const student = caseCandidates.find((candidate) => candidate.id === caseStudentId);
                        const purchases = student?.purchases || [];
                        return purchases.length ? (
                          <AdminSelect
                            value={selectedPurchaseRef}
                            onChange={setSelectedPurchaseRef}
                            ariaLabel="เลือกรายการสินค้าที่ซื้อแล้ว"
                            placeholder="เลือกรายการซื้อและชุดข้อสอบ"
                            options={purchases.map((purchase) => ({ value: purchase.id, label: `${purchase.title} · ชุด ${purchase.setName} · ${purchase.orderRef} · ${purchase.completionReason === "DISCONNECT" ? "ขาดการติดต่อ" : purchase.completionReason === "EXIT" ? "ออกจากสอบ" : "รอบสอบสิ้นสุด"}` }))}
                          />
                        ) : <p className="rounded-lg bg-amber-50 p-3 text-xs text-amber-800">นักเรียนคนนี้ไม่มีรายการซื้อที่ชำระแล้วและมีผลสอบเข้าเงื่อนไขการเปิดสอบใหม่</p>;
                      })()}
                    </div>
                  ) : (() => {
                    const rawPurchases = [...readDemoPurchases().filter((p) => p.id && p.paymentStatus === "paid"), ...readAdminMockPurchases()];
                    const purchases = rawPurchases.length > 0 ? rawPurchases : initialOrders.filter((o) => o.status === "สำเร็จ").map((o) => ({
                      id: o.ref,
                      ref: o.ref,
                      productId: "tgat-full",
                      examSet: "A",
                      profileSnapshot: { firstName: o.student, lastName: "" },
                    }));
                    const options = purchases.map((p) => {
                      const prod = WEBB_PRODUCTS.find((item) => item.id === p.productId);
                      const name = p.profileSnapshot
                        ? `${p.profileSnapshot.firstName} ${p.profileSnapshot.lastName}`.trim()
                        : "ผู้เรียน";
                      return {
                        value: p.id || p.ref,
                        label: `${name} · ${prod?.name || p.productId} (ชุด ${p.examSet || "A"}) · [${p.ref}]`,
                      };
                    });
                    const currentVal = selectedPurchaseRef || (options[0]?.value ?? "");
                    return (
                      <AdminSelect
                        value={currentVal}
                        onChange={(val) => setSelectedPurchaseRef(val)}
                        ariaLabel="เลือกนักเรียน"
                        options={options}
                      />
                    );
                  })()}
                </div>

                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    เหตุผล
                  </label>
                  <textarea
                    rows={3}
                    value={caseReason}
                    onChange={(e) => setCaseReason(e.target.value)}
                    placeholder="เช่น นักเรียนแจ้งอินเทอร์เน็ตที่บ้านตัดระหว่างทำข้อสอบ TGAT3 ขอเปิดสิทธิ์สอบใหม่"
                    className="w-full rounded-xl border border-slate-200 bg-white p-3 text-sm text-slate-800 outline-none focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    แนบรูป
                  </label>
                  <div className="flex flex-wrap items-center gap-3">
                    <label className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 shadow-sm hover:bg-slate-50 transition-colors">
                      <LuUpload className="size-4 text-indigo-600" />
                      <span>เบราซ์ไฟล์รูปหลักฐาน...</span>
                      <input
                        type="file"
                        accept="image/*"
                        aria-describedby="wb-retry-evidence-upload-hint"
                        className="hidden"
                        onChange={(e) => {
                          const file = e.target.files?.[0];
                          if (!file) return;
                          const reader = new FileReader();
                          reader.onload = (event) => {
                            const base64 = event.target?.result as string;
                            if (base64) {
                              setCaseImage(base64);
                            }
                          };
                          reader.readAsDataURL(file);
                        }}
                      />
                    </label>

                    {caseImage && (
                      <div className="flex items-center gap-2">
                        <div className="relative size-12 overflow-hidden rounded-lg border border-slate-200 shadow-sm">
                          <img
                            src={caseImage}
                            alt="หลักฐาน"
                            className="size-full object-cover"
                          />
                        </div>
                        <button
                          type="button"
                          onClick={() => setCaseImage("")}
                          className="rounded-lg p-1.5 text-xs text-rose-600 hover:bg-rose-50"
                          title="ลบรูป"
                        >
                          <LuTrash2 className="size-4" />
                        </button>
                      </div>
                    )}
                  </div>
                  <small id="wb-retry-evidence-upload-hint" className="wb-image-upload-hint mt-1">
                    {isLiveWebbAdmin() ? "ขณะนี้ระบบยังไม่รองรับการบันทึกรูปหลักฐาน กรุณาระบุรายละเอียดในช่องเหตุผล" : "รองรับไฟล์รูปภาพ เช่น JPG, PNG หรือ WebP"}
                  </small>
                </div>

                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    การดำเนินการ
                  </label>
                  <div className="grid grid-cols-2 gap-3">
                    <label
                      className={`flex cursor-pointer items-start gap-2 rounded-xl border p-3 text-xs transition-colors ${initialDecision === "approve"
                        ? "border-emerald-500 bg-emerald-50/60 text-emerald-900"
                        : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                        }`}
                    >
                      <input
                        type="radio"
                        name="case-decision"
                        checked={initialDecision === "approve"}
                        onChange={() => setInitialDecision("approve")}
                        className="mt-0.5"
                      />
                      <div>
                        <strong className="block">อนุมัติเปิดสอบทันที</strong>
                        <span className="text-[11px] text-slate-500">
                          ปลดล็อกสิทธิ์สอบให้นักเรียนเข้าทำข้อสอบใหม่ได้ทันที
                        </span>
                      </div>
                    </label>

                    <label
                      className={`flex cursor-pointer items-start gap-2 rounded-xl border p-3 text-xs transition-colors ${initialDecision === "pending"
                        ? "border-amber-500 bg-amber-50/60 text-amber-900"
                        : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                        }`}
                    >
                      <input
                        type="radio"
                        name="case-decision"
                        checked={initialDecision === "pending"}
                        onChange={() => setInitialDecision("pending")}
                        className="mt-0.5"
                      />
                      <div>
                        <strong className="block">บันทึกเป็นเคสรอตรวจ</strong>
                        <span className="text-[11px] text-slate-500">
                          สร้างคำร้องในระบบไว้รอให้ Super Admin พิจารณาต่อ
                        </span>
                      </div>
                    </label>
                  </div>
                </div>
              </div>

              <div className="flex shrink-0 items-center justify-end gap-2 border-t border-slate-200 bg-slate-50 px-6 py-4">
                <button
                  type="button"
                  onClick={() => setIsCreateCaseOpen(false)}
                  className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-100"
                >
                  ยกเลิก
                </button>
                <button
                  type="button"
                  onClick={handleCreateCase}
                  disabled={isLiveWebbAdmin() && (!caseStudentId || !selectedPurchaseRef)}
                  className="rounded-xl bg-indigo-600 px-5 py-2 text-sm font-bold text-white shadow-sm hover:bg-indigo-700"
                >
                  บันทึกเคสสอบใหม่
                </button>
              </div>
            </section>
          </div>
        </WebBModalPortal>
      )}
    </div>
  );
}
