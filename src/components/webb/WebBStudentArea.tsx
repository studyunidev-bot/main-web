"use client";

import { isStudentSignedIn, setStudentSignedIn } from "./student/mock-session";

import { saveAvatar } from "./student/mock-profile";

import Link from "next/link";
import Image from "next/image";
import {
  LuArrowLeft,
  LuArrowRight,
  LuCamera,
  LuCheck,
  LuChevronDown,
  LuChevronRight,
  LuChevronUp,
  LuClock,
  LuDownload,
  LuEye,
  LuEyeOff,
  LuFileText,
  LuHeadset,
  LuInfo,
  LuLogOut,
  LuMapPin,
  LuMaximize2,
  LuMessageSquare,
  LuPause,
  LuPlay,
  LuRotateCcw,
  LuUpload,
  LuVolume2,
  LuX,
} from "react-icons/lu";
import { useEffect, useState, useRef, type FormEvent } from "react";
import { FaFacebookF, FaInstagram, FaLine, FaTiktok, FaYoutube } from "react-icons/fa6";
import Select from "react-select";
import { QRCodeSVG } from "qrcode.react";
import { PublicFooter, usePublicSiteSettings } from "./PublicShell";
import { getProduct } from "./data";
import { WebBImage } from "./WebBImage";
import WebBFullAnalysisPdfReport from "./WebBFullAnalysisPdfReport";
import {
  areDemoResultsPublished,
  setDemoResultsPublished,
  DEMO_ACCOUNT_KEY,
  DEMO_AUTH_KEY,
  DEMO_AVATAR_KEY,
  DEMO_RANKINGS_KEY,
  examAnswersStorageKey,
  examResultStorageKey,
  readCurrentDemoPurchases,
  readDemoAccount,
  readSocialSettings,
  defaultWebBHomeSettings,
  readWebBHomeSettings,
  isDemoStudentSuspended,
  isDemoSolutionPublished,
  productsOverlap,
  safeRead,
  safeWrite,
  setPurchaseExamStatus,
} from "./demo-store";
import { readManagedSolutions, WEBB_ADMIN_MOCK_UPDATED, type ManagedSolution } from "./student/mock-admin-content";
import { getExamPlan } from "./exam-documents";
import { confirmWebBAction } from "./confirm";
import type { PreviewQuestionScore } from "./student/result-types";
import { maskCitizenId, getSubResultQuestions } from "./student/result-model";
import StudentAvatar from "./student/StudentAvatar";
import StudentProfile from "./student/StudentProfile";
import { StudentHeader, StudentSidebar, StudentOverview, StudentBanner, MobileEnrollCard, views } from "./student/StudentShell";
import Ranking from "./student/Ranking";
import ExamRoom from "./student/ExamRoom";
import { ExamResults, ResultDetails } from "./student/StudentResults";
export { WebBPreviewResultReport } from "./student/StudentResults";
import StudentSolutions from "./student/StudentSolutions";
import { useEnrolledExams, type EnrolledExam } from "./student/enrollment-model";
import { ExamPartDetails } from "./student/ExamPartDetails";
export { ExamPartDetails } from "./student/ExamPartDetails";
import type { StudentInfo } from "./student/student-types";
import { defaultStudent, readStudent } from "./student/student-profile-model";
export { maskCitizenId, getSubResultQuestions } from "./student/result-model";
import { seededScores, examPartReports, TGAT1_SPEAKING_QUESTIONS, TGAT1_READING_QUESTIONS, TGAT3_SKILL1_QUESTIONS, TGAT3_SKILL2_QUESTIONS, TGAT3_SKILL3_QUESTIONS, TGAT3_SKILL4_QUESTIONS, AVATAR_PRESETS, type QuestionResult, type ExamSkill } from "./student/student-fixtures";
export { examPartReports, TGAT1_SPEAKING_QUESTIONS, TGAT1_READING_QUESTIONS, TGAT3_SKILL1_QUESTIONS, TGAT3_SKILL2_QUESTIONS, TGAT3_SKILL3_QUESTIONS, TGAT3_SKILL4_QUESTIONS } from "./student/student-fixtures";
export type { QuestionResult } from "./student/student-fixtures";
export type { PreviewQuestionScore } from "./student/result-types";
import { educationOptions, modeToView, normalizeEducation, readStudentRouteState, studentRouteHref, type StudentMode, type StudentView } from "./student/student-view-model";
import WebBProvinceSelect, {
  WEBB_PROVINCES,
  WEBB_SELECT_STYLES,
} from "./WebBProvinceSelect";
import { fetchWebbStudentSession, isLiveWebbApi } from "./webb-client-api";

function AvatarEditModal({
  currentAvatar,
  isOpen,
  onClose,
  onSave,
}: {
  currentAvatar?: string;
  isOpen: boolean;
  onClose: () => void;
  onSave: (url?: string) => void;
}) {
  const [selectedUrl, setSelectedUrl] = useState<string | undefined>(
    currentAvatar,
  );
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setSelectedUrl(currentAvatar);
  }, [currentAvatar, isOpen]);

  if (!isOpen) return null;

  function handleFileChange(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (e) => {
      const dataUrl = e.target?.result as string;
      if (dataUrl) {
        setSelectedUrl(dataUrl);
      }
    };
    reader.readAsDataURL(file);
  }

  return (
    <div
      className="wb-avatar-modal-overlay"
      role="presentation"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className="wb-avatar-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="wb-avatar-modal-title"
      >
        <div className="wb-avatar-modal-header">
          <h3 id="wb-avatar-modal-title">แก้ไขรูปโปรไฟล์</h3>
          <button
            type="button"
            className="wb-avatar-modal-close"
            aria-label="ปิด"
            onClick={onClose}
          >
            <LuX aria-hidden="true" />
          </button>
        </div>

        <div className="wb-avatar-modal-body">
          <div className="wb-avatar-modal-preview-section">
            <div className="wb-avatar-modal-preview-circle">
              {selectedUrl ? (
                <img
                  src={selectedUrl}
                  alt="ตัวอย่างรูปโปรไฟล์"
                  className="wb-avatar-modal-preview-img"
                />
              ) : (
                <WebBImage
                  className="wb-dashboard-avatar-image"
                  alt="ภาพตัวอย่างนักเรียน"
                />
              )}
            </div>
            <span className="wb-avatar-modal-preview-text">
              {selectedUrl ? "ตัวอย่างรูปภาพที่เลือก" : "รูปภาพเริ่มต้นของระบบ"}
            </span>
            <small id="wb-avatar-upload-hint" className="wb-image-upload-hint">
              JPG, PNG, GIF หรือ WebP · แนะนำไฟล์ไม่เกิน 3.5 MB
            </small>
          </div>

          <div className="wb-avatar-modal-upload-box">
            <input
              type="file"
              ref={fileInputRef}
              accept="image/*"
              style={{ display: "none" }}
              onChange={handleFileChange}
            />
            <button
              type="button"
              className="wb-avatar-modal-file-btn"
              aria-describedby="wb-avatar-upload-hint"
              onClick={() => fileInputRef.current?.click()}
            >
              <LuUpload className="wb-avatar-modal-icon" aria-hidden="true" />
              <b>อัปโหลดรูปภาพใหม่จากอุปกรณ์</b>
            </button>
          </div>

          <div className="wb-avatar-modal-presets">
            <label className="wb-avatar-modal-presets-label">
              หรือเลือกจากรูปตัวอย่าง:
            </label>
            <div className="wb-avatar-modal-preset-grid">
              {AVATAR_PRESETS.map((preset) => {
                const isSelected = selectedUrl === preset.url;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    className={`wb-avatar-preset-btn${isSelected ? " is-selected" : ""}`}
                    onClick={() => setSelectedUrl(preset.url)}
                    aria-label={`เลือก ${preset.label}`}
                  >
                    <img src={preset.url} alt={preset.label} />
                    {isSelected && (
                      <span className="wb-avatar-preset-check">
                        <LuCheck aria-hidden="true" />
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        <div className="wb-avatar-modal-footer">
          {selectedUrl ? (
            <button
              type="button"
              className="wb-avatar-modal-reset-btn"
              onClick={() => setSelectedUrl(undefined)}
            >
              <LuRotateCcw aria-hidden="true" /> คืนค่ารูปเริ่มต้น
            </button>
          ) : (
            <span />
          )}
          <div className="wb-avatar-modal-footer-actions">
            <button
              type="button"
              className="wb-profile-cancel"
              onClick={onClose}
            >
              ยกเลิก
            </button>
            <button
              type="button"
              className="wb-profile-save"
              onClick={() => onSave(selectedUrl)}
            >
              บันทึกแก้ไข
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

export default function WebBStudentArea({
  mode,
  initialPart,
  initialResultId,
}: {
  mode: StudentMode;
  initialPart?: string;
  initialResultId?: string;
}) {
  const siteSettings = usePublicSiteSettings();
  const [activeView, setActiveView] = useState<StudentView>(modeToView(mode));
  const [student, setStudent] = useState<StudentInfo>(() => {
    if (isLiveWebbApi()) {
      return {
        name: "",
        email: "",
        phone: "",
        grade: "",
        school: "",
        province: "",
        citizenId: "",
      };
    }
    return defaultStudent;
  });
  const [selectedPart, setSelectedPart] = useState(initialPart ?? "");
  const [selectedResultId, setSelectedResultId] = useState(initialResultId);
  const [enrollmentGroup, setEnrollmentGroup] = useState<string>();
  const [notice, setNotice] = useState("");
  const [menuOpen, setMenuOpen] = useState(false);
  const [rankingOpen, setRankingOpen] = useState(mode === "ranking");
  const [avatarModalOpen, setAvatarModalOpen] = useState(false);
  const [rankingReturnHref, setRankingReturnHref] = useState<string>();

  useEffect(() => {
    setActiveView(modeToView(mode));
  }, [mode]);

  useEffect(() => {
    if (isLiveWebbApi()) {
      let active = true;
      fetchWebbStudentSession().then(async (response) => {
        if (active && !response.ok) window.location.replace("/webb/login");
        if (active && response.ok) {
          const result = await response.json();
          const profile = result.student;
          if (profile) setStudent({
            name: profile.displayName || [profile.firstName, profile.lastName].filter(Boolean).join(" "),
            firstName: profile.firstName,
            lastName: profile.lastName,
            email: profile.email || "",
            phone: profile.phone || "",
            grade: profile.education || "",
            school: profile.school || "",
            province: profile.province || "",
            citizenId: profile.citizenId || "",
            avatarUrl: profile.avatar || undefined,
          });
        }
      }).catch(() => { if (active) window.location.replace("/webb/login"); });
      return () => { active = false; };
    }
    const enforceStudentStatus = () => {
      const account = readDemoAccount();
      if (isStudentSignedIn() && account && isDemoStudentSuspended(account.username, account.email)) {
        setStudentSignedIn(false);
        window.dispatchEvent(new Event("webb-demo-auth-updated"));
        window.location.replace("/webb/login");
      }
    };
    enforceStudentStatus();
    window.addEventListener("storage", enforceStudentStatus);
    return () => window.removeEventListener("storage", enforceStudentStatus);
  }, []);

  useEffect(() => {
    if (!isLiveWebbApi()) setStudent(readStudent());
    const syncViewFromUrl = () => {
      const params = new URLSearchParams(window.location.search);
      const routeState = readStudentRouteState(window.location.search, modeToView(mode), mode === "ranking");
      setActiveView(routeState.activeView);
      setRankingOpen(routeState.rankingOpen);
      setSelectedPart(routeState.selectedPart ?? initialPart ?? "");
      setSelectedResultId(params.get("result") || undefined);
      setEnrollmentGroup(params.get("enrollment") || undefined);
      if (window.location.hash === "#exam-list") {
        setTimeout(() => document.getElementById("exam-list")?.scrollIntoView({ behavior: "smooth" }), 200);
      }
    };
    syncViewFromUrl();
    window.addEventListener("popstate", syncViewFromUrl);
    return () => window.removeEventListener("popstate", syncViewFromUrl);
  }, [mode, initialPart]);

  async function handleSaveAvatar(newAvatarUrl?: string) {
    if (isLiveWebbApi()) {
      try {
        const response = await fetch("/api/webb/student/profile", {
          method: "PATCH",
          credentials: "same-origin",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ avatar: newAvatarUrl || null }),
        });
        const resData = await response.json().catch(() => null);
        if (!response.ok || !resData?.ok) {
          setNotice(resData?.error || "ไม่สามารถอัปเดตรูปโปรไฟล์ได้ กรุณาลองใหม่");
          setAvatarModalOpen(false);
          return;
        }
        setStudent((prev) => ({ ...prev, avatarUrl: newAvatarUrl || undefined }));
        setNotice(newAvatarUrl ? "อัปเดตรูปโปรไฟล์เรียบร้อยแล้ว" : "คืนค่ารูปโปรไฟล์เริ่มต้นแล้ว");
        setAvatarModalOpen(false);
      } catch {
        setNotice("เกิดข้อผิดพลาดในการอัปเดตรูปโปรไฟล์");
        setAvatarModalOpen(false);
      }
      return;
    }
    if (newAvatarUrl) {
      saveAvatar(newAvatarUrl);
      setStudent((prev) => ({ ...prev, avatarUrl: newAvatarUrl }));
    } else {
      saveAvatar();
      setStudent((prev) => ({ ...prev, avatarUrl: undefined }));
    }
    setNotice("อัปเดตรูปโปรไฟล์เรียบร้อยแล้ว");
    setAvatarModalOpen(false);
  }

  async function handleResetAvatar() {
    if (isLiveWebbApi()) {
      await handleSaveAvatar(undefined);
      return;
    }
    saveAvatar();
    setStudent((prev) => ({ ...prev, avatarUrl: undefined }));
    setNotice("คืนค่ารูปโปรไฟล์เริ่มต้นแล้ว");
  }

  function selectView(view: StudentView, resultId?: string, nextEnrollmentGroup?: string) {
    if (view === "ranking") {
      setRankingReturnHref(`${window.location.pathname}${window.location.search}`);
      setSelectedResultId(resultId ?? selectedResultId);
      setRankingOpen(true);
      const href = studentRouteHref("ranking", undefined, resultId ?? selectedResultId);
      if (`${window.location.pathname}${window.location.search}` !== href) window.history.pushState(null, "", href);
      return;
    }
    setActiveView(view);
    setEnrollmentGroup(nextEnrollmentGroup);
    setNotice("");
    const nextResultId = resultId ?? (view === "detail" || view === "subresults" ? selectedResultId : undefined);
    setSelectedResultId(nextResultId);
    const href = studentRouteHref(view, undefined, nextResultId, nextEnrollmentGroup);
    if (`${window.location.pathname}${window.location.search}` !== href) window.history.pushState(null, "", href);
  }

  function openEnrollment(view: "exam" | "solutions", group: string) {
    selectView(view, undefined, group);
  }

  function selectPart(part: string, resultId: string) {
    setSelectedPart(part);
    setSelectedResultId(resultId);
    setActiveView("subresults");
    const href = studentRouteHref("subresults", part, resultId);
    if (`${window.location.pathname}${window.location.search}` !== href) window.history.pushState(null, "", href);
  }

  const isDetailView = activeView === "detail" || activeView === "subresults";

  const activeTab = isDetailView ? "results" : activeView;

  return (
    <div
      className={`webb-site wb-shell wb-dashboard${isDetailView ? " is-detail-view" : ""}`}
    >
      <StudentHeader
        student={student}
        socialSettings={siteSettings.social}
        logo={siteSettings.branding.logo}
        menuOpen={menuOpen}
        onMenu={() => setMenuOpen((open) => !open)}
        onClose={() => setMenuOpen(false)}
        onSelect={selectView}
      />
      <div className="wb-dashboard-profilebar">
        <div className="wb-dashboard-container">
          <button onClick={() => selectView("personal")}>
            <StudentAvatar avatarUrl={student.avatarUrl} />
            <span>
              <b>{student.name}</b>
              <small>
                {student.grade} · {student.school}
                <br />⌖ {student.province}
              </small>
            </span>
            <i>
              <LuChevronRight aria-hidden="true" />
            </i>
          </button>
        </div>
      </div>
      <main className="wb-dashboard-container wb-dashboard-layout ">
        <StudentSidebar
          student={student}
          onSelect={selectView}
          enrollmentGroup={enrollmentGroup}
          onOpenEnrollment={openEnrollment}
          onOpenAvatarModal={() => setAvatarModalOpen(true)}
        />
        <section className="wb-dashboard-main ">
          {!isDetailView && (
            <nav className="wb-dashboard-tabs " aria-label="ส่วนผู้เข้าสอบ">
              {views.map((view) => (
                <button
                  type="button"
                  key={view.id}
                  className={activeTab === view.id ? "is-active" : ""}
                  aria-current={activeTab === view.id ? "page" : undefined}
                  onClick={() => selectView(view.id)}
                >
                  {view.label}
                </button>
              ))}
            </nav>
          )}
          {!isDetailView && <StudentBanner />}
          {!isDetailView && <MobileEnrollCard enrollmentGroup={enrollmentGroup} onOpenEnrollment={openEnrollment} />}
          {activeView === "overview" ? (
            <StudentOverview onSelect={selectView} />
          ) : activeView === "exam" ? (
            <ExamRoom enrollmentGroup={enrollmentGroup} onOpenResult={(resultId) => selectView("results", resultId)} />
          ) : activeView === "results" ? (
            <ExamResults onSelect={selectView} student={student} resultId={selectedResultId} />
          ) : activeView === "subresults" ? (
            <ExamPartDetails
              partId={selectedPart}
              resultId={selectedResultId}
              onBack={() => selectView("detail")}
            />
          ) : activeView === "detail" ? (
            <ResultDetails
              student={student}
              onSelect={selectView}
              onOpenPart={selectPart}
              resultId={selectedResultId}
            />
          ) : activeView === "personal" ? (
            <StudentProfile
              key={student.email || student.name || "profile"}
              student={student}
              onSave={(saved) => {
                setStudent(saved);
                setNotice("บันทึกข้อมูลส่วนตัวแล้ว");
              }}
              onCancel={() => selectView("overview")}
              onPasswordSaved={() => setNotice("บันทึกรหัสผ่านแล้ว (Demo)")}
              onOpenAvatarModal={() => setAvatarModalOpen(true)}
              onResetAvatar={handleResetAvatar}
            />
          ) : activeView === "solutions" ? (
            <StudentSolutions onAction={setNotice} enrollmentGroup={enrollmentGroup} />
          ) : activeView === "ranking" ? (
            <ExamResults onSelect={selectView} student={student} resultId={selectedResultId} />
          ) : null}
          {notice && (
            <p className="wb-dashboard-notice" role="status">
              {notice}
            </p>
          )}
        </section>
      </main>
      <PublicFooter settings={siteSettings} />
      {rankingOpen && (
        <Ranking
          student={student}
          resultId={selectedResultId}
          onClose={() => {
            setRankingOpen(false);
            const href = rankingReturnHref ?? studentRouteHref("results", undefined, selectedResultId);
            const search = new URL(href, window.location.origin).search;
            const routeState = readStudentRouteState(search, "results");
            setActiveView(routeState.activeView);
            setSelectedResultId(new URLSearchParams(search).get("result") || undefined);
            window.history.replaceState(null, "", href);
            setRankingReturnHref(undefined);
          }}
        />
      )}
      <AvatarEditModal
        isOpen={avatarModalOpen}
        currentAvatar={student.avatarUrl}
        onClose={() => setAvatarModalOpen(false)}
        onSave={handleSaveAvatar}
      />
    </div>
  );
}
