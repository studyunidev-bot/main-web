"use client";

import { useInputsChanged } from "@/hooks/use-inputs-changed";
import { setStudentSignedIn } from "./mock-session";

import Link from "next/link";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { LuCheck, LuChevronDown, LuChevronRight, LuChevronUp, LuHeadset, LuInfo, LuLogOut, LuMapPin, LuMessageSquare, LuX } from "react-icons/lu";
import { toast, ToastContainer } from "react-toastify";
import { safeRandomUUID } from "@/lib/safe-uuid";
import { WebBBrand } from "../PublicShell";
import { confirmWebBAction } from "../confirm";
import { isLiveWebbApi } from "../webb-client-api";
import { WebBImage } from "../WebBImage";
import WebBSupportLinks from "../WebBSupportLinks";
import { defaultWebBHomeSettings, readSocialSettings, readWebBHomeSettings, type SocialSettings } from "../demo-store";
import { fetchPublicWebBHomeSettings } from "../homepage-settings-client";
import { emptyWebBHomeSettings } from "../webb-home-settings-contract";
import { fetchPublicWebBSocialSettings } from "../social-settings-client";
import { emptyWebBSocialSettings } from "../webb-social-settings-contract";
import { getExamPlan } from "../exam-documents";
import StudentAvatar from "./StudentAvatar";
import { enrolledExamLabel, useEnrolledExamState } from "./enrollment-model";
import { studentHistoryApi, type StudentHistoryEntry } from "./live-history-api";
import type { StudentInfo } from "./student-types";
import { studentEnrollmentGroupKey, type StudentView } from "./student-view-model";

export const views: { id: StudentView; label: string }[] = [
  { id: "overview", label: "ภาพรวม" },
  { id: "exam", label: "ห้องสอบ" },
  { id: "results", label: "ผลสอบ" },
  { id: "solutions", label: "เฉลย" },
  { id: "personal", label: "ข้อมูลผู้เข้าสอบ" },
];

const homepageLinks = [
  { label: "ทำไมต้องสอบกับเรา", href: "/webb?student=1#why" },
  { label: "วิชาที่เปิดสอบ", href: "/webb?student=1#subjects" },
  { label: "คู่มือการสอบ", href: "/webb?student=1#guide" },
  { label: "ขั้นตอนการสมัคร", href: "/webb?student=1#steps" },
];

const feedbackToastContainer = "webb-student-feedback";

export function StudentHeader({
  student,
  socialSettings,
  logo,
  menuOpen,
  onMenu,
  onClose,
  onSelect,
}: {
  student: StudentInfo;
  socialSettings: SocialSettings;
  logo: string;
  menuOpen: boolean;
  onMenu: () => void;
  onClose: () => void;
  onSelect: (view: StudentView) => void;
}) {
  const education = [student.grade, student.school].filter(Boolean).join(" · ");
  const desktopMenuRef = useRef<HTMLDivElement | null>(null);
  const mobileMenuRef = useRef<HTMLDivElement | null>(null);
  const [helpOpen, setHelpOpen] = useState(false);
  const [feedbackOpen, setFeedbackOpen] = useState(false);
  async function handleLogout() {
    const confirmed = await confirmWebBAction({
      title: "ออกจากระบบหรือไม่",
      text: "คุณจะต้องเข้าสู่ระบบอีกครั้งเพื่อใช้งานบัญชี",
      confirmText: "ออกจากระบบ",
    });
    if (!confirmed) return;
    if (isLiveWebbApi()) {
      void fetch("/api/webb/auth/student/logout", { method: "POST", credentials: "same-origin" }).finally(() => {
        onClose();
        window.location.replace("/webb/login");
      });
      return;
    }
    setStudentSignedIn(false);
    window.dispatchEvent(new Event("webb-demo-auth-updated"));
    onClose();
  }
  useEffect(() => {
    if (!menuOpen) return;
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    const closeOnOutsideClick = (event: PointerEvent) => {
      const target = event.target;
      if (!(target instanceof Node) || desktopMenuRef.current?.contains(target) || mobileMenuRef.current?.contains(target) ||
        (target instanceof Element && target.closest(".wb-menu-toggle"))) return;
      onClose();
    };
    window.addEventListener("keydown", closeOnEscape);
    document.addEventListener("pointerdown", closeOnOutsideClick);
    return () => {
      window.removeEventListener("keydown", closeOnEscape);
      document.removeEventListener("pointerdown", closeOnOutsideClick);
    };
  }, [menuOpen, onClose]);

  useEffect(() => {
    if (!menuOpen) return;
    const mobileMenu = window.matchMedia("(max-width: 1100px)");
    const syncScrollLock = () => document.body.classList.toggle("wb-dashboard-menu-open", mobileMenu.matches);
    syncScrollLock();
    mobileMenu.addEventListener("change", syncScrollLock);
    return () => {
      mobileMenu.removeEventListener("change", syncScrollLock);
      document.body.classList.remove("wb-dashboard-menu-open");
    };
  }, [menuOpen]);

  return (
    <>
      <header className="wb-header">
        <div className="wb-container wb-header-inner">
          <WebBBrand logo={logo} onClick={() => onSelect("overview")} />
          <nav className="wb-desktop-nav" aria-label="เมนูหลัก">
            {homepageLinks.map((link) => (
              <Link key={link.href} href={link.href}>
                {link.label}
              </Link>
            ))}
          </nav>
          <div ref={desktopMenuRef} className="wb-header-actions wb-dashboard-desktop-user">
            <Link
              className="wb-pill-button wb-pill-yellow"
              href="/webb/products"
            >
              สมัครสอบ
            </Link>
            <button
              type="button"
              onClick={onMenu}
              aria-expanded={menuOpen}
              aria-haspopup="menu"
              aria-label="เปิดเมนูบัญชีผู้เข้าสอบ"
            >
              <StudentAvatar avatarUrl={student.avatarUrl} />
              <span>{student.name}</span>
              <i>
                {menuOpen ? (
                  <LuChevronUp aria-hidden="true" />
                ) : (
                  <LuChevronDown aria-hidden="true" />
                )}
              </i>
            </button>
            <nav
              className={`wb-dashboard-account-dropdown${menuOpen ? " is-open" : ""}`}
              aria-label="เมนูบัญชี"
              aria-hidden={!menuOpen}
            >
              <button
                className="wb-dashboard-account-profile"
                type="button"
                onClick={() => {
                  onSelect("personal");
                  onClose();
                }}
              >
                <StudentAvatar avatarUrl={student.avatarUrl} />
                <span>
                  <b>{student.name}</b>
                  {education && <small>{education}</small>}
                </span>
                <LuChevronRight aria-hidden="true" />
              </button>
              <button
                className="wb-dashboard-account-action"
                type="button"
                onClick={() => {
                  onClose();
                  setHelpOpen(true);
                }}
              >
                <LuHeadset aria-hidden="true" />
                ขอความช่วยเหลือ
              </button>
              <button
                className="wb-dashboard-account-action"
                type="button"
                onClick={() => {
                  onClose();
                  setFeedbackOpen(true);
                }}
              >
                <LuMessageSquare aria-hidden="true" />
                ส่งความคิดเห็น
              </button>
              <Link
                className="wb-dashboard-account-action"
                href="/webb"
                onClick={handleLogout}
              >
                <LuLogOut aria-hidden="true" />
                ออกจากระบบ
              </Link>
            </nav>
          </div>
          <button
            className="wb-dashboard-menu-button wb-menu-toggle"
            type="button"
            aria-label={menuOpen ? "ปิดเมนู" : "เปิดเมนู"}
            aria-expanded={menuOpen}
            aria-controls="wb-dashboard-mobile-menu"
            onClick={onMenu}
          >
            {menuOpen ? (
              <LuX aria-hidden="true" className="size-5" />
            ) : (
              <i>
                <b />
                <b />
                <b />
              </i>
            )}
          </button>
        </div>
      </header>
      <div ref={mobileMenuRef} className={`wb-dashboard-mobile-menu${menuOpen ? " is-open" : ""}`}>
        <button
          className="wb-dashboard-menu-backdrop"
          type="button"
          aria-label="ปิดเมนู"
          tabIndex={menuOpen ? 0 : -1}
          onClick={onClose}
        />
        <nav
          id="wb-dashboard-mobile-menu"
          className="wb-dashboard-menu-panel"
          aria-label="เมนูผู้เข้าสอบ"
          aria-hidden={!menuOpen}
          inert={!menuOpen}
        >
          <div className="wb-dashboard-mobile-links" aria-label="เมนูหลัก">
            {homepageLinks.map((link) => (
              <Link key={link.href} href={link.href} onClick={onClose}>
                {link.label}
              </Link>
            ))}
          </div>
          <button
            type="button"
            className="wb-dashboard-menu-profile"
            onClick={() => {
              onSelect("personal");
              onClose();
            }}
          >
            <StudentAvatar avatarUrl={student.avatarUrl} />
            <span>
              <b>{student.name}</b>
              {education && <small>{education}</small>}
            </span>
            <i>
              <LuChevronRight aria-hidden="true" />
            </i>
          </button>
          <div className="wb-dashboard-menu-section is-secondary">
            <button
              type="button"
              onClick={() => {
                onClose();
                setHelpOpen(true);
              }}
            >
              <LuHeadset aria-hidden="true" />
              ขอความช่วยเหลือ
            </button>
            <button type="button" onClick={() => { onClose(); setFeedbackOpen(true); }}>
              <LuMessageSquare aria-hidden="true" />
              ส่งความคิดเห็น
            </button>
            <Link href="/webb" onClick={handleLogout}>
              <LuLogOut aria-hidden="true" />
              ออกจากระบบ
            </Link>
            <Link
              className="wb-dashboard-mobile-register"
              href="/webb/products"
              onClick={onClose}
            >
              สมัครสอบ
            </Link>
          </div>
        </nav>
      </div>
      {helpOpen && <StudentHelpDialog settings={socialSettings} onClose={() => setHelpOpen(false)} />}
      {feedbackOpen && <StudentFeedbackDialog settings={socialSettings} onClose={() => setFeedbackOpen(false)} />}
      <ToastContainer containerId={feedbackToastContainer} theme="colored" />
    </>
  );
}

function StudentHelpDialog({ settings, onClose }: { settings: SocialSettings; onClose: () => void }) {
  return (
    <div
      className="wb-contact-overlay"
      role="presentation"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <section
        className="wb-contact-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="wb-student-help-title"
      >
        <button
          type="button"
          className="wb-contact-close"
          aria-label="ปิด"
          onClick={onClose}
        >
          <LuX aria-hidden="true" className="size-5" />
        </button>
        <span className="webb-kicker">STUDY UNITH · SUPPORT</span>
        <h2 id="wb-student-help-title">ขอความช่วยเหลือ</h2>
        <WebBSupportLinks settings={settings} />
      </section>
    </div>
  );
}

function StudentFeedbackDialog({ settings, onClose }: { settings: SocialSettings; onClose: () => void }) {
  const [kind, setKind] = useState("ข้อเสนอแนะ");
  const [message, setMessage] = useState("");
  const [sending, setSending] = useState(false);
  const [submissionId] = useState(() => safeRandomUUID());
  const feedbackTypes = ["มีบางอย่างไม่ทำงาน", "ข้อเสนอแนะ", "อื่นๆ"];

  async function sendFeedback(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (sending) return;
    setSending(true);
    try {
      const response = await fetch("/api/webb/student/feedback", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          submissionId,
          kind,
          message: message.trim(),
          pageUrl: window.location.href,
          userAgent: navigator.userAgent,
        }),
      });
      const payload = await response.json().catch(() => null);
      if (!response.ok || !payload?.ok) {
        throw new Error(typeof payload?.error === "string" ? payload.error : "ส่งความคิดเห็นไม่สำเร็จ กรุณาลองอีกครั้ง");
      }
      toast.success("ส่งความคิดเห็นถึงอีเมลบริษัทแล้ว", { containerId: feedbackToastContainer });
      onClose();
    } catch {
      toast.error("ส่งความคิดเห็นไม่สำเร็จ กรุณาลองอีกครั้ง", { containerId: feedbackToastContainer });
    } finally {
      setSending(false);
    }
  }

  return (
    <div className="wb-contact-overlay" role="presentation" onMouseDown={(event) => {
      if (event.target === event.currentTarget) onClose();
    }}>
      <form className="wb-contact-dialog wb-feedback-dialog" role="dialog" aria-modal="true" aria-labelledby="wb-feedback-title" onSubmit={sendFeedback}>
        <button type="button" className="wb-contact-close" aria-label="ปิด" onClick={onClose}><LuX aria-hidden="true" /></button>
        <h2 id="wb-feedback-title">ส่งความคิดเห็น</h2>
        <p>บอกเราได้เลยว่าอยากให้ปรับปรุงอะไร</p>
        <fieldset className="wb-feedback-fieldset">
          <legend>เป็นความคิดเห็นแบบไหน?</legend>
          <div className="wb-feedback-types">
            {feedbackTypes.map((type) => (
              <button
                className={kind === type ? "is-selected" : ""}
                key={type}
                type="button"
                aria-pressed={kind === type}
                onClick={() => setKind(type)}
              >
                {kind === type && <LuCheck aria-hidden="true" />}
                {type}
              </button>
            ))}
          </div>
        </fieldset>
        <label className="wb-feedback-message">
          เล่าให้เราฟังเพิ่มเติม
          <textarea
            value={message}
            onChange={(event) => setMessage(event.target.value)}
            placeholder="อะไรจะทำให้ประสบการณ์ใช้งานดีขึ้นสำหรับคุณ?"
            rows={5}
            required
          />
        </label>
        <div className="wb-feedback-note">
          <LuInfo aria-hidden="true" />
          <span>ความคิดเห็นนี้จะถูกส่งไปยังอีเมลของบริษัท</span>
        </div>
        <button className="wb-feedback-submit" type="submit" disabled={!message.trim() || !settings.supportEmail || sending}>
          {sending ? "กำลังส่ง…" : "ส่งความคิดเห็น"}
        </button>
      </form>
    </div>
  );
}

type EnrollmentNavigationProps = {
  enrollmentGroup?: string;
  onOpenEnrollment: (view: "exam" | "solutions", group: string) => void;
};

function EnrollmentFamilyButtons({ enrollmentGroup, onOpenEnrollment }: EnrollmentNavigationProps) {
  const { items, loading, error } = useEnrolledExamState();
  if (loading) return <p role="status">กำลังโหลดรายการสอบ…</p>;
  if (error) return <p role="alert">โหลดรายการสอบไม่สำเร็จ</p>;
  if (!items.length) return <p>ยังไม่มีชุดข้อสอบที่สมัคร</p>;

  const families = new Map<string, { name: string; allSubmitted: boolean }>();
  for (const item of items) {
    const key = studentEnrollmentGroupKey(item);
    const group = families.get(key);
    if (group) group.allSubmitted &&= item.status === "submitted";
    else families.set(key, { name: item.family?.name ?? item.title, allSubmitted: item.status === "submitted" });
  }
  return Array.from(families, ([key, group], index) => (
    <button
      type="button"
      className={(enrollmentGroup ? enrollmentGroup === key : index === 0) ? "is-active" : ""}
      key={key}
      onClick={() => onOpenEnrollment(group.allSubmitted ? "solutions" : "exam", key)}
    >
      {group.name}
    </button>
  ));
}

export function StudentSidebar({
  student,
  onSelect,
  onOpenAvatarModal,
  ...enrollmentNavigation
}: EnrollmentNavigationProps & {
  student: StudentInfo;
  onSelect: (view: StudentView) => void;
  onOpenAvatarModal?: () => void;
}) {
  const education = [student.grade, student.school].filter(Boolean).join(" · ");
  return (
    <aside className="wb-dashboard-sidebar">
      <section className="wb-dashboard-profile-card">
        <StudentAvatar
          large
          withCamera
          avatarUrl={student.avatarUrl}
          onCameraClick={onOpenAvatarModal}
        />
        <h2>{student.name}</h2>
        {education && <p>{education}</p>}
        {student.province && <span className="wb-dashboard-location">
          <LuMapPin className="wb-location-icon" aria-hidden="true" />{" "}
          {student.province}
        </span>}
        <button type="button" onClick={() => onSelect("personal")}>
          ข้อมูลผู้เข้าสอบ
        </button>
      </section>
      <section className="wb-dashboard-enroll-card">
        <h3>ข้อสอบชุดที่สมัครสอบ</h3>
        <EnrollmentFamilyButtons {...enrollmentNavigation} />
      </section>
    </aside>
  );
}

export function MobileEnrollCard(enrollmentNavigation: EnrollmentNavigationProps) {
  const [isOpen, setIsOpen] = useState(true);
  return (
    <section className="wb-dashboard-card wb-mobile-enroll-card">
      <button
        type="button"
        className="wb-mobile-enroll-toggle"
        aria-expanded={isOpen}
        aria-controls="wb-mobile-enroll-pills"
        onClick={() => setIsOpen((open) => !open)}
      >
        <span>ข้อสอบชุดที่สมัครสอบ</span>
        {isOpen ? (
          <LuChevronUp aria-hidden="true" />
        ) : (
          <LuChevronDown aria-hidden="true" />
        )}
      </button>
      <div
        className="wb-mobile-enroll-pills"
        id="wb-mobile-enroll-pills"
        hidden={!isOpen}
      >
        <EnrollmentFamilyButtons {...enrollmentNavigation} />
      </div>
    </section>
  );
}

export function StudentBanner() {
  const [cover, setCover] = useState(isLiveWebbApi() ? emptyWebBHomeSettings.studentCover : defaultWebBHomeSettings.studentCover);

  useEffect(() => {
    if (isLiveWebbApi()) {
      let active = true;
      void fetchPublicWebBHomeSettings().then((settings) => { if (active) setCover(settings?.studentCover ?? ""); });
      return () => { active = false; };
    }
    const refresh = () => setCover(readWebBHomeSettings().studentCover);
    refresh();
    window.addEventListener("storage", refresh);
    window.addEventListener("webb-home-settings-updated", refresh);
    return () => {
      window.removeEventListener("storage", refresh);
      window.removeEventListener("webb-home-settings-updated", refresh);
    };
  }, []);

  return cover ? (
    <div className="wb-dashboard-banner">
      <WebBImage
        src={cover}
        className="wb-dashboard-banner-image"
        alt="เตรียมพร้อมสู่ความสำเร็จด้วยการสอบ TCAS MOCK EXAM"
      />
    </div>
  ) : null;
}

export function StudentOverview({
  onSelect,
}: {
  onSelect: (view: StudentView, resultId?: string) => void;
}) {
  const { items: examItems, loading: examsLoading, error: examsError } = useEnrolledExamState();
  const [liveHistory, setLiveHistory] = useState<StudentHistoryEntry[] | null>(null);
  const [liveHistoryLoading, setLiveHistoryLoading] = useState<boolean>(isLiveWebbApi());
  const [liveHistoryError, setLiveHistoryError] = useState("");
  const [historyReloadKey, setHistoryReloadKey] = useState(0);
  const [socialSettings, setSocialSettings] = useState(isLiveWebbApi() ? emptyWebBSocialSettings : readSocialSettings());
  useEffect(() => {
    if (!isLiveWebbApi()) return;
    let active = true;
    void fetchPublicWebBSocialSettings().then((value) => { if (active) setSocialSettings(value); });
    return () => { active = false; };
  }, []);
  if (useInputsChanged(historyReloadKey)) {
    setLiveHistoryLoading(true);
    setLiveHistoryError("");
  }
  useEffect(() => {
    let active = true;
    void studentHistoryApi.list().then((rows) => {
      if (!active) return;
      setLiveHistory(rows);
      setLiveHistoryLoading(false);
    }).catch((cause: unknown) => {
      if (!active) return;
      setLiveHistory(null);
      setLiveHistoryLoading(false);
      setLiveHistoryError(cause instanceof Error ? cause.message : "โหลดประวัติการสอบจาก WebB ไม่สำเร็จ");
    });
    return () => { active = false; };
  }, [historyReloadKey]);
  const completed = examItems.filter(
    (item) => item.status === "submitted",
  ).length;
  const upcoming = examItems.find(
    (item) => item.status === "available" || item.status === "in-progress",
  );
  const enrolledSubjectCount = new Set(examItems.map((item) => item.subjectId))
    .size;
  const history = isLiveWebbApi()
    ? (liveHistory ?? []).filter((item) => item.status === "submitted").map((item) => ({
        id: item.id,
        title: enrolledExamLabel({ title: item.subjectTitle, set: item.setName }),
        submittedAt: item.submittedAt,
        resultId: item.result?.id,
      }))
    : examItems.filter((item) => item.status === "submitted").map((item) => ({
        id: item.purchaseRef || `${item.subjectId}-${item.set}`,
        title: enrolledExamLabel(item),
        submittedAt: null,
        resultId: undefined,
      }));
  return (
    <div className="wb-dashboard-view wb-overview-view">
      <section className="wb-progress-card">
        <div className="wb-progress-ring">
          <b>
            {examsLoading || examsError ? "—" : `${completed}/${examItems.length}`}
          </b>
          <small>ชุดสอบ</small>
        </div>
        <div className="wb-progress-copy">
          <span>ภาพรวมความคืบหน้า</span>
          <h2>
            {examsLoading
              ? "กำลังโหลดความคืบหน้า"
              : examsError
                ? "โหลดความคืบหน้าไม่สำเร็จ"
                : `สอบไปแล้ว ${completed} จาก ${examItems.length} ชุดที่สมัคร`}
          </h2>
          <p>
            {examsError
              ? examsError
              : examsLoading
                ? "กำลังโหลดรายการสอบ…"
                : examItems.length
                  ? `สมัครสอบทั้งหมด ${enrolledSubjectCount} รายวิชา (${examItems.length} ชุดข้อสอบ) · เหลืออีก ${examItems.length - completed} ชุดที่ยังไม่เสร็จ`
                  : "ยังไม่มีรายการสมัครสอบ เมื่อเลือกซื้อข้อสอบแล้ว รายการและความคืบหน้าจะแสดงที่นี่"}
          </p>
        </div>
        <div className="wb-progress-stats">
          <b>
            {examsLoading || examsError ? "—" : enrolledSubjectCount}
            <small>รายวิชาที่สมัคร</small>
          </b>
          <b>
            {examsLoading || examsError ? "—" : examItems.length}
            <small>ชุดข้อสอบทั้งหมด</small>
          </b>
          <b>
            {examsLoading || examsError ? "—" : completed}
            <small>สอบเสร็จแล้ว</small>
          </b>
          <b>
            {examsLoading || examsError ? "—" : examItems.filter((item) => item.status === "available").length}
            <small>รอเข้าสอบ</small>
          </b>
        </div>
      </section>
      <section className="wb-dashboard-card wb-upcoming-card">
        <div className="wb-dashboard-card-heading">
          <h2>การสอบที่กำลังจะมาถึง</h2>
        </div>
        {upcoming ? (
          <article className="wb-exam-mini-card">
            <div>
              <span className="wb-subject-chip">
                {enrolledExamLabel(upcoming)}
              </span>
              <p>
                ⏱ {upcoming.duration} · 📝 {upcoming.questions}
              </p>
            </div>
            {!isLiveWebbApi() && getExamPlan(upcoming.productId, upcoming.set).hasSuppliedExam ? (
              <Link
                href={`/webb/rules?product=${upcoming.productId}&set=${upcoming.set}&ref=${encodeURIComponent(upcoming.purchaseRef || "")}&type=purchased&back=overview`}
              >
                {upcoming.status === "in-progress" ? "ทำข้อสอบต่อ" : "เริ่มสอบ"}
              </Link>
            ) : isLiveWebbApi() && upcoming.purchaseId ? (
              <Link href={`/webb/rules?product=${encodeURIComponent(upcoming.productId)}&title=${encodeURIComponent(upcoming.title)}&set=${encodeURIComponent(upcoming.set)}&ref=${encodeURIComponent(upcoming.purchaseRef || "")}&purchaseId=${encodeURIComponent(upcoming.purchaseId)}&type=purchased&back=overview`}>
                {upcoming.status === "in-progress" ? "ทำข้อสอบต่อ" : "เริ่มสอบ"}
              </Link>
            ) : (
              <span className="wb-exam-unavailable-label">
                ไฟล์ข้อสอบยังไม่พร้อม
              </span>
            )}
          </article>
        ) : examsLoading ? (
          <p className="wb-empty-state" role="status">กำลังโหลดรายการสอบ…</p>
        ) : examsError ? (
          <p className="wb-empty-state" role="alert">{examsError}</p>
        ) : (
          <p className="wb-empty-state">
            {examItems.length
              ? "สมัครครบทุกชุดแล้ว"
              : "ยังไม่มีรายการสอบที่กำลังจะมาถึง"}
          </p>
        )}
      </section>
      <section className="wb-dashboard-card wb-history-card">
        <h2>ประวัติการเข้าสอบ</h2>
        {liveHistoryLoading ? (
          <p className="wb-empty-state" role="status">กำลังโหลดประวัติการสอบ…</p>
        ) : liveHistoryError ? (
          <p className="wb-empty-state" role="alert">
            {liveHistoryError} <button type="button" onClick={() => setHistoryReloadKey((value) => value + 1)}>ลองอีกครั้ง</button>
          </p>
        ) : history.length ? (
          history.map((item) => (
            <article key={item.id}>
              <div>
                <b>{item.title}</b>
                {item.submittedAt && <span>· <time dateTime={item.submittedAt}>
                  {new Intl.DateTimeFormat("th-TH", {
                    timeZone: "Asia/Bangkok", dateStyle: "medium", timeStyle: "short",
                  }).format(new Date(item.submittedAt))}
                </time></span>}
              </div>
              <i>
                <em style={{ width: "100%" }} />
              </i>
              <button
                type="button"
                disabled={isLiveWebbApi() && !item.resultId}
                title={isLiveWebbApi() && !item.resultId ? "ยังไม่มีผลสอบที่เผยแพร่สำหรับรายการนี้" : undefined}
                onClick={() => onSelect("results", item.resultId)}
              >ดูผลสอบ</button>
            </article>
          ))
        ) : (
          <p className="wb-empty-state">ยังไม่มีประวัติการสอบที่เสร็จสมบูรณ์</p>
        )}
      </section>
      <section className="wb-dashboard-promo">
        <div className="wb-dashboard-promo-left">
          <span className="wb-dashboard-promo-icon" aria-hidden="true">
            🛍️
          </span>
          <div className="wb-dashboard-promo-copy">
            <h2>แนะนำชุดข้อสอบเพิ่มเติม บน Shopee</h2>
            <p>
              รวมแนวข้อสอบอัปเดตล่าสุด พร้อมเฉลยละเอียด สั่งซื้อได้ที่ร้านค้า
            </p>
          </div>
        </div>
        <a
          href={socialSettings.shopeeUrl || undefined}
          target="_blank"
          rel="noreferrer"
          aria-disabled={!socialSettings.shopeeUrl}
          tabIndex={socialSettings.shopeeUrl ? 0 : -1}
          title={socialSettings.shopeeUrl ? undefined : "ผู้ดูแลยังไม่ได้ตั้งค่าลิงก์ Shopee"}
          onClick={(event) => { if (!socialSettings.shopeeUrl) event.preventDefault(); }}
          className="wb-dashboard-promo-btn"
        >
          <span>ซื้อเลยที่ Shopee</span>
          {/* <LuArrowRight aria-hidden="true" /> */}
        </a>
      </section>
    </div>
  );
}

