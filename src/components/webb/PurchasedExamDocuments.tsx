"use client";

import Link from "next/link";
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import type { ExamPlan } from "./exam-documents";
import { getExamDocumentSectionIndexAtLine, shouldFollowExamDocumentScroll } from "./exam-documents";
import PurchasedExamPdfViewer from "./PurchasedExamPdfViewer";

export type PdfSectionScrollRequest = { index: number; revision: number };

export default function PurchasedExamDocuments({
  plan,
  activeSectionIndex = 0,
  onActiveSectionChange,
  scrollRequest,
  previewMode = false,
  deferredSectionIds = [],
  lockScrollDuringNavigation = false,
  trialPdfCache,
  onApproachNextSection,
  renderStructuredSection,
}: {
  plan: ExamPlan;
  activeSectionIndex?: number;
  onActiveSectionChange?: (index: number) => void;
  scrollRequest?: PdfSectionScrollRequest | null;
  previewMode?: boolean;
  deferredSectionIds?: readonly string[];
  lockScrollDuringNavigation?: boolean;
  trialPdfCache?: Map<string, Promise<ArrayBuffer>>;
  onApproachNextSection?: (index: number) => void;
  renderStructuredSection?: (index: number) => ReactNode;
}) {
  const [sectionHeights, setSectionHeights] = useState(() => new Map<string, number>());
  const renderedTotalHeightsRef = useRef(new Map<string, number>());
  const [trialViewportHeight, setTrialViewportHeight] = useState(0);
  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const sectionRefs = useRef<Array<HTMLElement | null>>([]);
  const programmaticScrollTargetRef = useRef<number | null>(null);
  const loadingLockTargetRef = useRef<number | null>(null);
  const enteredFromBelowRef = useRef(false);
  const activeIndexRef = useRef(activeSectionIndex);
  useLayoutEffect(() => { activeIndexRef.current = activeSectionIndex; }, [activeSectionIndex]);
  const planSectionsRef = useRef(plan.sections);
  useLayoutEffect(() => { planSectionsRef.current = plan.sections; }, [plan.sections]);
  const deferredSectionIdsRef = useRef(deferredSectionIds);
  useLayoutEffect(() => { deferredSectionIdsRef.current = deferredSectionIds; }, [deferredSectionIds]);
  const sectionIdentity = `${plan.sourceSet}:${plan.sections.map((section) => section.id).join("|")}`;

  const isSectionWaitingForPdf = useCallback((index: number) => {
    const planSection = planSectionsRef.current[index];
    const element = sectionRefs.current[index];
    if (!planSection || !element) return false;
    if (deferredSectionIdsRef.current.includes(planSection.id)) return true;
    if (!planSection.examPdf) return false;
    const viewer = element.querySelector<HTMLElement>(".wb-purchased-pdf-viewer");
    if (!viewer) return false;
    const state = viewer.getAttribute("data-pdf-state");
    if (state === "ready" || state === "error") return false;
    return !element.querySelector(".wb-purchased-pdf-pages") && !element.querySelector('[role="alert"]');
  }, []);

  const scrollToSection = useCallback((index: number) => {
    const container = scrollContainerRef.current;
    const section = sectionRefs.current[index];
    if (!container || !section) return;
    const top = section.getBoundingClientRect().top - container.getBoundingClientRect().top + container.scrollTop;
    container.scrollTo({ top: Math.max(0, top), behavior: "instant" });
  }, []);

  useEffect(() => {
    const container = scrollContainerRef.current;
    if (!container || !onActiveSectionChange || !plan.sections.length) return;
    const sections = sectionRefs.current.slice(0, plan.sections.length);
    const updateActiveSection = () => {
      const rootRect = container.getBoundingClientRect();
      const activationLine = rootRect.top + Math.min(rootRect.height * 0.5, 36);
      let index = getExamDocumentSectionIndexAtLine(
        sections.map((section) => {
          const rect = section?.getBoundingClientRect();
          return { top: rect?.top ?? Number.POSITIVE_INFINITY, bottom: rect?.bottom ?? Number.NEGATIVE_INFINITY };
        }),
        activationLine,
      );
      if (programmaticScrollTargetRef.current === null && loadingLockTargetRef.current !== null &&
        !isSectionWaitingForPdf(loadingLockTargetRef.current)) {
        loadingLockTargetRef.current = null;
      }
      const activeLock = programmaticScrollTargetRef.current ??
        (loadingLockTargetRef.current !== null && isSectionWaitingForPdf(loadingLockTargetRef.current)
          ? loadingLockTargetRef.current
          : null);
      if (lockScrollDuringNavigation && activeLock !== null && index > activeLock && isSectionWaitingForPdf(activeLock)) {
        scrollToSection(activeLock);
        return;
      }
      if (lockScrollDuringNavigation && index < activeIndexRef.current && activeLock !== index) {
        const activePlan = planSectionsRef.current[activeIndexRef.current];
        const waitingActivePdf = isSectionWaitingForPdf(activeIndexRef.current);
        const firstPage = sections[activeIndexRef.current]?.querySelector<HTMLElement>('[data-page="1"]');
        if (activePlan?.examPdf && (waitingActivePdf || !firstPage || firstPage.getBoundingClientRect().top < rootRect.bottom)) {
          index = activeIndexRef.current;
        }
      }
      if (index >= 0 && index !== activeIndexRef.current &&
        (!lockScrollDuringNavigation || shouldFollowExamDocumentScroll(index, activeLock))) {
        const prevIndex = activeIndexRef.current;
        enteredFromBelowRef.current = index < prevIndex && programmaticScrollTargetRef.current === null;
        activeIndexRef.current = index;
        if (lockScrollDuringNavigation) loadingLockTargetRef.current = index;
        // A wheel/touch gesture can cross the section boundary by hundreds of
        // pixels. Start a newly entered section at its top so page one is whole.
        if (index > prevIndex && programmaticScrollTargetRef.current === null) {
          scrollToSection(index);
        }
        onActiveSectionChange(index);
      }
      const nextIndex = activeIndexRef.current + 1;
      const activeEl = sections[activeIndexRef.current];
      const activePlan = planSectionsRef.current[activeIndexRef.current];
      const activeReady = !activePlan?.examPdf ||
        Boolean(activeEl?.querySelector(".wb-purchased-pdf-pages") || activeEl?.querySelector('[role="alert"]'));
      if (onApproachNextSection && activeReady && sections[nextIndex] &&
        sections[nextIndex]!.getBoundingClientRect().top <= rootRect.bottom + 800) {
        onApproachNextSection(nextIndex);
      }
    };

    const observer = new IntersectionObserver(updateActiveSection, { root: container, threshold: 0 });
    sections.forEach((section) => { if (section) observer.observe(section); });
    container.addEventListener("scroll", updateActiveSection, { passive: true });
    updateActiveSection();
    return () => {
      container.removeEventListener("scroll", updateActiveSection);
      observer.disconnect();
    };
  }, [isSectionWaitingForPdf, lockScrollDuringNavigation, onActiveSectionChange, onApproachNextSection, plan.sections.length, scrollToSection, sectionIdentity]);

  useEffect(() => {
    const container = scrollContainerRef.current;
    if (!container) return;
    renderedTotalHeightsRef.current.clear();
    const observer = new ResizeObserver((entries) => {
      let totalAnchorDelta = 0;
      for (const entry of entries) {
        if (entry.target === container) {
          if (trialPdfCache) setTrialViewportHeight(entry.contentRect.height);
          continue;
        }
        const section = entry.target as HTMLElement;
        const sectionId = section.dataset.examSectionId;
        const sectionIndex = Number(section.dataset.examSectionIndex);
        const viewer = section.querySelector<HTMLElement>(".wb-purchased-pdf-viewer");
        if (sectionId && viewer?.querySelector(".wb-purchased-pdf-pages")) {
          const height = viewer.getBoundingClientRect().height;
          setSectionHeights((previous) => previous.get(sectionId) === height ? previous : new Map(previous).set(sectionId, height));
        }
        if (sectionId) {
          const nextHeight = section.getBoundingClientRect().height;
          const prevHeight = renderedTotalHeightsRef.current.get(sectionId);
          renderedTotalHeightsRef.current.set(sectionId, nextHeight);
          if (prevHeight !== undefined && nextHeight !== prevHeight && programmaticScrollTargetRef.current === null) {
            const delta = nextHeight - prevHeight;
            if (sectionIndex < activeIndexRef.current || (sectionIndex === activeIndexRef.current && enteredFromBelowRef.current)) {
              totalAnchorDelta += delta;
            }
          }
        }
      }
      if (programmaticScrollTargetRef.current !== null) {
        scrollToSection(programmaticScrollTargetRef.current);
      } else if (totalAnchorDelta !== 0) {
        container.scrollTop = Math.max(0, container.scrollTop + totalAnchorDelta);
      }
    });
    sectionRefs.current.slice(0, plan.sections.length).forEach((section) => {
      if (section) {
        const id = section.dataset.examSectionId;
        if (id) renderedTotalHeightsRef.current.set(id, section.getBoundingClientRect().height);
        observer.observe(section);
      }
    });
    if (trialPdfCache) observer.observe(container);
    const cancelPendingNavigation = () => {
      const pending = programmaticScrollTargetRef.current ?? loadingLockTargetRef.current;
      if (lockScrollDuringNavigation && pending !== null && isSectionWaitingForPdf(pending)) return;
      programmaticScrollTargetRef.current = null;
      loadingLockTargetRef.current = null;
      enteredFromBelowRef.current = false;
    };
    container.addEventListener("wheel", cancelPendingNavigation, { passive: true });
    container.addEventListener("touchstart", cancelPendingNavigation, { passive: true });
    container.addEventListener("pointerdown", cancelPendingNavigation, { passive: true });
    window.addEventListener("keydown", cancelPendingNavigation, { passive: true });
    return () => {
      observer.disconnect();
      container.removeEventListener("wheel", cancelPendingNavigation);
      container.removeEventListener("touchstart", cancelPendingNavigation);
      container.removeEventListener("pointerdown", cancelPendingNavigation);
      window.removeEventListener("keydown", cancelPendingNavigation);
    };
  }, [isSectionWaitingForPdf, lockScrollDuringNavigation, plan.sections.length, scrollToSection, sectionIdentity, trialPdfCache]);

  useLayoutEffect(() => {
    const target = activeIndexRef.current;
    if (target <= 0) return;
    // Position a deep link before visibility observers can select the first document.
    enteredFromBelowRef.current = false;
    programmaticScrollTargetRef.current = target;
    loadingLockTargetRef.current = target;
    scrollToSection(target);
  }, [scrollToSection, sectionIdentity]);

  useEffect(() => {
    if (scrollRequest) {
      const container = scrollContainerRef.current;
      if (container && container.getBoundingClientRect().top < 0) {
        container.scrollIntoView({ block: "nearest", behavior: "instant" });
      }
      enteredFromBelowRef.current = false;
      programmaticScrollTargetRef.current = scrollRequest.index;
      loadingLockTargetRef.current = scrollRequest.index;
      scrollToSection(scrollRequest.index);
    }
  }, [scrollRequest?.revision, scrollToSection]);

  if (!plan.hasSuppliedExam && (!previewMode || plan.sections.length === 0)) {
    return (
      <section className="wb-purchased-exam-unavailable" role="status">
        <h2>{previewMode ? "ยังไม่มีไฟล์ข้อสอบในฐานข้อมูล" : "ยังไม่มีไฟล์ข้อสอบสำหรับรายการนี้"}</h2>
        <p>{previewMode ? "พาร์ทนี้ยังไม่ได้อัปโหลดไฟล์ PDF ในระบบ" : "อัปโหลดไฟล์ PDF จริงของแต่ละพาร์ทก่อนเริ่มสอบ"}</p>
        {!previewMode && <Link href="/webb/student?view=exam">กลับรายการสอบของคุณ</Link>}
      </section>
    );
  }

  return (
    <div
      className="wb-pdf-viewer wb-purchased-exam-documents wb-purchased-exam-documents--sequence"
      aria-label="เอกสารข้อสอบทุกพาร์ท"
      data-testid="exam-document-sequence"
      ref={scrollContainerRef}
    >
      {plan.sections.map((section, index) => (
        <section
          className="wb-purchased-exam-document"
          key={section.id}
          data-exam-section-index={index}
          data-exam-section-id={section.id}
          data-testid="exam-document-section"
          aria-label={`ข้อสอบรายการ ${index + 1}: ${section.title}`}
          style={trialPdfCache ? { minHeight: sectionHeights.get(section.id) ?? 0 } : undefined}
          ref={(element) => { sectionRefs.current[index] = element; }}
        >
          {deferredSectionIds.includes(section.id) ? (
            <div style={{ minHeight: Math.max(480, trialViewportHeight, sectionHeights.get(section.id) ?? 0) }}>
              <p className="wb-purchased-pdf-message" role="status">กำลังโหลดเอกสาร…</p>
            </div>
          ) : section.examPdf ? (
            <PurchasedExamPdfViewer
              src={section.examPdf}
              title={previewMode ? `ข้อสอบ ${section.title} (ไฟล์จริงจากระบบ)` : `ข้อสอบ ${section.title}`}
              embedded
              pdfCache={trialPdfCache}
            />
          ) : renderStructuredSection?.(index) ?? (
            <div className="wb-purchased-exam-document-missing" role="status">
              <strong>รายการนี้ยังไม่มีไฟล์ข้อสอบ PDF</strong>
              <span>ต้องเชื่อมไฟล์ PDF จริงของรายการนี้ก่อนเริ่มหรือ Preview</span>
            </div>
          )}
        </section>
      ))}
    </div>
  );
}
