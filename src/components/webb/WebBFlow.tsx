"use client";

import { withMockBusinessLock } from "./mock-business-lock";
import { mockExamCommands } from "./student/mock-exam-commands";
import { clearExamState, migrateLegacyExamState, saveExamAttempt } from "./student/mock-exam-state";

import Link from "next/link";
import { useEffect, useState } from "react";
import { ExamStateScreen, type ExamType } from "./ExamFlowStateScreen";
import { useRouter } from "next/navigation";
import { LuCheck, LuX } from "react-icons/lu";
import WebBMyPurchases from "./WebBMyPurchases";
import { getProduct } from "./data";
import { getExamPlan } from "./exam-documents";
import { currentPurchaseForExam, currentPurchaseForRef, examAnswersStorageKey, examResultStorageKey, isDemoContentPublished, readSavedExamAttempt, setPurchaseExamStatusUnlocked } from "./demo-store";
import { fetchWebbTrialCatalogApi, isLiveWebbApi, sortWebbTrialOfferings, type WebbTrialOffering } from "./webb-client-api";
import { toast } from "react-toastify";
import { liveExamApi } from "./student/live-exam-api";
import { parseLiveExamRuntime } from "./student/live-exam-runtime-contract";
import { trialOfferingHasPdf, trialPdfRoomOfferings } from "./student/trial-catalog-plan";
import { getTrialDisplayTitle } from "./trial-display-title";
import { formatExamTypeLabel } from "./exam-type-label";
type FlowMode = "status" | "rules" | "success" | "error";

function isAttemptVersionReplacedError(error: unknown) {
  return typeof error === "object" && error !== null && "code" in error && error.code === "ATTEMPT_VERSION_REPLACED";
}

function RulesScreen({
  productId,
  rawProductId,
  productTitle,
  trialProductCode,
  examSet,
  purchaseRef,
  purchaseId,
  examType,
  returnTo,
}: {
  productId: string;
  rawProductId?: string;
  productTitle?: string;
  trialProductCode?: string;
  examSet: string;
  purchaseRef?: string;
  purchaseId?: string;
  examType: ExamType;
  returnTo: "home" | "overview" | "exam";
}) {
  const product = getProduct(productId, productTitle);
  const examPlan = getExamPlan(product.id, examSet);
  const [trialOffering, setTrialOffering] = useState<WebbTrialOffering | null>(null);
  const [trialOfferings, setTrialOfferings] = useState<WebbTrialOffering[]>([]);
  const [trialCatalogLoading, setTrialCatalogLoading] = useState(examType === "trial");
  const [trialCatalogError, setTrialCatalogError] = useState("");
  const [purchasedPlan, setPurchasedPlan] = useState<{
    title?: string;
    setName?: string;
    questionCount: number;
    durationMinutes: number | null;
    choiceCount?: number | null;
    scoreMaximum?: number | null;
    examPdfUrl?: string;
    examStatus?: string;
    attemptId?: string | null;
    parts?: Array<{
      id: string;
      title: string;
      questionCount: number;
      durationMinutes: number | null;
      choiceCount: number | null;
      scoreMaximum: number | null;
      responseMode: string | null;
      examPdfUrl: string;
    }>;
  } | null>(null);
  const [purchasedPlanLoading, setPurchasedPlanLoading] = useState(
    examType === "purchased" && Boolean(isLiveWebbApi()),
  );

  const [purchasedPlanError, setPurchasedPlanError] = useState("");

  useEffect(() => {
    if (examType !== "trial") return;
    let active = true;
    void fetchWebbTrialCatalogApi().then((items) => {
      if (!active) return;
      const offerings = sortWebbTrialOfferings(items);
      const byProduct = offerings.filter((item) => item.productId === (trialProductCode || productId));
      const activeList = byProduct.length ? byProduct : offerings;
      const selected = activeList.find((item) => item.set === examSet) ?? activeList[0] ?? null;
      setTrialOfferings(activeList);
      setTrialOffering(selected);
      setTrialCatalogLoading(false);
      if (!selected) setTrialCatalogError("ไม่พบชุดทดลองสอบที่เปิดใช้งานและมี Part พร้อมทดลองจากระบบ");
    }).catch((error) => {
      if (!active) return;
      setTrialCatalogLoading(false);
      setTrialCatalogError(error instanceof Error ? error.message : "โหลดชุดทดลองสอบไม่สำเร็จ");
    });
    return () => { active = false; };
  }, [examType, trialProductCode, productId, examSet]);

  useEffect(() => {
    if (examType !== "purchased" || !isLiveWebbApi()) {
      setPurchasedPlanLoading(false);
      return;
    }
    if (!purchaseId) {
      setPurchasedPlanLoading(false);
      return;
    }
    const controller = new AbortController();
    setPurchasedPlanLoading(true);
    setPurchasedPlan(null);
    setPurchasedPlanError("");
    const planUrl = `/api/webb/exam/plan?purchaseId=${encodeURIComponent(purchaseId)}`;
    fetch(planUrl, { credentials: "same-origin", cache: "no-store", signal: controller.signal })
      .then(async (res) => {
        const payload = await res.json();
        if (!res.ok || !payload?.ok || !payload.data) throw new Error(payload?.error || "โหลดข้อมูลข้อสอบไม่สำเร็จ");
        if (controller.signal.aborted) return;
        setPurchasedPlan(payload.data);
        setAttemptState(payload.data.examStatus);
        setPurchasedPlanLoading(false);
      })
      .catch((error) => {
        if (controller.signal.aborted) return;
        setPurchasedPlanError(error instanceof Error ? error.message : "โหลดข้อมูลข้อสอบไม่สำเร็จ");
        setPurchasedPlanLoading(false);
      });
    return () => controller.abort();
  }, [examType, purchaseId]);

  const live = isLiveWebbApi();
  const trialHasPdf = Boolean(trialOffering && trialOfferingHasPdf(trialOffering));
  const trialRoomOfferings = trialOffering && (trialHasPdf
    ? trialPdfRoomOfferings(
        trialOfferings.filter((offering) => offering.productId === trialOffering.productId),
        trialOffering.set,
      )
    : [trialOffering]);
  const canUseExam = examType === "trial"
    ? Boolean(trialOffering)
    : live
      ? Boolean(purchasedPlan)
      : (examPlan.hasSuppliedExam && isDemoContentPublished(product.id));
  const questionCount = examType === "trial"
    ? trialRoomOfferings?.reduce((total, offering) => total + offering.questionCount, 0)
    : live ? purchasedPlan?.questionCount : examPlan.questionCount;
  const durationMinutes = examType === "trial" ? trialOffering?.durationMinutes : live ? purchasedPlan?.durationMinutes : examPlan.durationMinutes;
  const purchasedSetName = live ? purchasedPlan?.setName : examSet;
  const examTitle = examType === "trial"
    ? trialOffering?.title || (trialCatalogLoading ? "กำลังโหลดชุดทดลองสอบ…" : "ทดลองสอบ")
    : live ? purchasedPlan?.title || "ข้อสอบที่ซื้อ" : productTitle || product.name;
  const displayExamTitle = examType === "trial"
    ? trialOffering?.displayTitle || getTrialDisplayTitle(examTitle, trialOffering?.set)
    : examTitle;
  const configuredParts = examType === "trial" ? trialOffering?.parts : purchasedPlan?.parts;
  const partMaximums = [...new Set(configuredParts?.flatMap((part) =>
    typeof part.scoreMaximum === "number" && part.scoreMaximum > 0 && (part.questionCount ?? 0) > 0 ? [part.scoreMaximum] : [],
  ) ?? [])];
  const scoreValue = partMaximums.length ? partMaximums.join(" / ") : null;
  const trialExamTypeParts = trialHasPdf
    ? trialRoomOfferings?.flatMap((offering) => offering.parts.filter((part) => (part.questionCount ?? 0) > 0))
    : trialOffering?.parts;
  const parts = examType === "trial" ? trialExamTypeParts : live ? purchasedPlan?.parts : examPlan.sections;
  const examTypeLabel = formatExamTypeLabel(parts);

  const router = useRouter();
  const [warningOpen, setWarningOpen] = useState(false);
  const [mobileWarningOpen, setMobileWarningOpen] = useState(false);
  const [hasEntitlement, setHasEntitlement] = useState(examType === "trial");
  const [attemptState, setAttemptState] = useState("");
  const runtimeProductId = examType === "trial"
    ? trialOffering?.productId || trialProductCode || productId
    : (rawProductId || productId || product.id);
  const runtimeExamSet = examType === "trial" ? trialOffering?.set || examSet : (purchasedPlan?.setName || examSet);
  const examHref = `/webb/exam?product=${encodeURIComponent(runtimeProductId)}&title=${encodeURIComponent(examType === "trial" ? examTitle : productTitle || examTitle)}&set=${encodeURIComponent(runtimeExamSet)}&ref=${encodeURIComponent(purchaseRef || "")}&purchaseId=${encodeURIComponent(purchaseId || "")}${purchasedPlan?.attemptId ? `&attempt=${encodeURIComponent(purchasedPlan.attemptId)}` : ""}&type=${examType}${returnTo === "home" ? "&back=home" : ""}`;
  const backHref =
    returnTo === "home" ? "/webb" : `/webb/student?view=${returnTo}`;
  const selectedPurchase = (purchaseRef ? currentPurchaseForRef(purchaseRef) : currentPurchaseForExam(product.id, examSet));
  const resultKey = examResultStorageKey(product.id, examType, undefined, examSet, selectedPurchase?.id || purchaseId);
  const answerKey = examAnswersStorageKey(product.id, examType, undefined, examSet, selectedPurchase?.id || purchaseId);
  const hasPurchasedEntitlement = live ? Boolean(purchaseId) : hasEntitlement;
  const canResumePurchasedExam = live && Boolean(purchasedPlan?.attemptId) && attemptState === "in-progress";
  const purchasedAttemptUsed = examType === "purchased" && !canResumePurchasedExam &&
    ["started", "in-progress", "submitted", "timeout", "interrupted"].includes(attemptState);

  useEffect(() => {
    if (examType === "trial") {
      setHasEntitlement(true);
      setAttemptState("");
      return;
    }
    if (isLiveWebbApi()) return;
    const readAttemptStatus = () => {
      let savedAttempt = readSavedExamAttempt(resultKey);
      if (!savedAttempt && !selectedPurchase?.id) {
        const legacyKey = examResultStorageKey(product.id, examType);
        const legacyAttempt = readSavedExamAttempt(legacyKey);
        if (legacyAttempt) {
          savedAttempt = legacyAttempt;
          migrateLegacyExamState(legacyKey, resultKey);
        }
      }
      return savedAttempt?.status
        ? savedAttempt.status
        : examType === "purchased" ? selectedPurchase?.examStatus || "" : "";
    };

    setHasEntitlement(Boolean(purchaseId || (purchaseRef ? currentPurchaseForRef(purchaseRef) : currentPurchaseForExam(product.id, examSet))));
    try {
      setAttemptState(readAttemptStatus());
    } catch { setAttemptState(""); }
  }, [examType, product.id, examSet, purchaseRef, purchaseId, resultKey, selectedPurchase?.examStatus]);

  useEffect(() => {
    if (!warningOpen && !mobileWarningOpen) return;
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setWarningOpen(false);
        setMobileWarningOpen(false);
      }
    };
    window.addEventListener("keydown", closeOnEscape);
    return () => window.removeEventListener("keydown", closeOnEscape);
  }, [warningOpen, mobileWarningOpen]);

  function startExamFromRules() {
    if (window.matchMedia("(max-width: 767px)").matches) {
      setMobileWarningOpen(true);
      return;
    }
    setWarningOpen(true);
  }

  return (
    <main className="wb-rules-page">
      <div className="wb-rules-container">
        <header className="wb-rules-header">
          <div className="wb-rules-brand" aria-label="TCAS 70 Mock Exam">
            <span className="wb-brand-symbol" aria-hidden="true">
              <span className="wb-brand-person wb-brand-yellow">
                <i />
                <b />
              </span>
              <span className="wb-brand-person wb-brand-orange">
                <i />
                <b />
              </span>
              <span className="wb-brand-person wb-brand-blue">
                <i />
                <b />
              </span>
            </span>
            <span>
              <strong>TCAS 70</strong>
              <b>MOCK EXAM</b>
            </span>
          </div>
        </header>

        <h1 className="wb-rules-title">{displayExamTitle}</h1>

        <section
          className={examType === "trial" ? "wb-rules-facts wb-rules-facts--trial" : "wb-rules-facts"}
          aria-label={examType === "trial" ? "ข้อมูลทดลองสอบ" : "ข้อมูลชุดข้อสอบ"}
        >
          {examType === "purchased" && (
            <article>
              <span>ชุดข้อสอบ</span>
              <b>{purchasedSetName ?? "—"}</b>
            </article>
          )}
          <article>
            <span>จำนวนข้อสอบ</span>
            <b>{questionCount == null ? "—" : `${questionCount} ข้อ`}</b>
          </article>
          <article>
            <span>ระยะเวลาสอบ</span>
            <b>{durationMinutes == null ? "—" : `${durationMinutes} นาที`}</b>
          </article>
          <article>
            <span>ประเภทข้อสอบ</span>
            <b>{examTypeLabel}</b>
          </article>
          <article>
            <span>คะแนนเต็มตามการตั้งค่ารายพาร์ท</span>
            <b>{scoreValue == null ? "—" : `${scoreValue} คะแนน`}</b>
          </article>
        </section>

        <section className="wb-rules-guidance">
          <h2>คำแนะนำระบบการสอบ</h2>
          <ol>
            <li>
              <span>1</span>
              <p>
                {examType === "trial" ? (
                  <>เริ่มทดลองสอบได้ฟรี ทุกครั้งที่เปิดห้องใหม่ ระบบจะเริ่มรอบใหม่ด้วยเวลาเต็มและกระดาษคำตอบว่าง</>
                ) : attemptState === "in-progress" ? (
                  <>การสอบชุดนี้เริ่มแล้ว สามารถทำรอบเดิมต่อได้ก่อนหมดเวลา เวลายังคงนับต่อเนื่อง</>
                ) : (
                  isLiveWebbApi()
                    ? <>เมื่อกดปุ่ม <em>เริ่มสอบ</em> ระบบจะเริ่มจับเวลาทันที สอบได้หนึ่งครั้ง หากออกจากหน้าสอบ สามารถกลับมาทำรอบเดิมต่อได้ก่อนหมดเวลา</>
                    : <>เมื่อกดปุ่ม <em>เริ่มสอบ</em> จากหน้านี้ไป ระบบจะเริ่มจับเวลา ไม่สามารถยกเลิกหรือเริ่มจับเวลาใหม่ได้ และจะเปลี่ยนไปสอบวิชาอื่นไม่ได้จนกว่าจะหมดเวลาหรือกดส่งคำตอบแล้ว</>
                )}
              </p>
            </li>
            <li>
              <span>2</span>
              <p>
                เมื่อทำข้อสอบเสร็จ สามารถกดปุ่ม <em>ส่งคำตอบ</em> ได้เลย
                หลังส่งแล้วจะไม่สามารถกลับมาแก้ไขได้อีก
              </p>
            </li>
            <li>
              <span>3</span>
              <p>
                หากหมดเวลาสอบ แต่ยังไม่ได้กดส่งคำตอบ
                ระบบจะส่งคำตอบที่เลือกไว้ให้อัตโนมัติ
              </p>
            </li>
            <li>
              <span>4</span>
              <p>
                {examType === "trial"
                  ? "หากการเชื่อมต่อขัดข้อง ให้เปิดหน้าทดลองสอบชุดเดิมจากเบราว์เซอร์เดิม"
                  : "หากการเชื่อมต่อขัดข้อง ให้กลับเข้ารอบเดิมก่อนหมดเวลา ระบบจะโหลดคำตอบที่บันทึกล่าสุด"}
              </p>
            </li>
            <li>
              <span>5</span>
              <p>
                มีปัญหาระหว่างการสอบ ติดต่อแอดมินทันทีทาง Line :{" "}
                <em>@เรียนต่อมหาลัย</em> โปรดถ่าย/เก็บภาพหน้าจอมาด้วย
              </p>
            </li>
          </ol>
        </section>

        <div className="wb-rules-actions">
          <Link className="wb-rules-back" href={backHref}>
            ย้อนกลับ
          </Link>
          <button
            className="wb-rules-start"
            type="button"
            disabled={(examType === "purchased" && !hasPurchasedEntitlement) || !canUseExam || (live && purchasedAttemptUsed)}
            onClick={startExamFromRules}
          >
            {!hasPurchasedEntitlement && examType === "purchased"
              ? "ไม่มีสิทธิ์สอบชุดนี้"
              : !canUseExam
              ? trialCatalogLoading || purchasedPlanLoading ? "กำลังโหลดข้อสอบ…" : "ข้อสอบยังไม่พร้อม"
            : isLiveWebbApi() && purchasedAttemptUsed
              ? "ใช้สิทธิ์สอบแล้ว"
              : attemptState === "in-progress"
              ? "ทำข้อสอบต่อ"
              : attemptState === "submitted" || attemptState === "timeout"
                ? "เริ่มทำข้อสอบ (สอบใหม่)"
                : "เริ่มทำข้อสอบ"}
          </button>
        </div>

        {!hasPurchasedEntitlement && examType === "purchased" && <p className="wb-exam-access-note">ยังไม่มีสิทธิ์ในชุดนี้ <Link href="/webb/products">เลือกซื้อข้อสอบ</Link></p>}
        {hasPurchasedEntitlement && examType === "purchased" && purchasedPlanError && <p className="wb-exam-access-note" role="alert">{purchasedPlanError}</p>}
        {examType === "trial" && trialCatalogError && <p className="wb-exam-access-note" role="alert">{trialCatalogError}</p>}
        {examType === "trial" && !trialCatalogError && trialOffering && !trialHasPdf && trialOffering.questionCount === 0 && (
          <p className="wb-exam-access-note" role="status">ชุดทดลองนี้ยังไม่มีไฟล์ข้อสอบ PDF หรือคำถามที่บันทึกไว้ หน้าสอบจะแสดงสถานะส่วนที่ยังไม่มี</p>
        )}
        {isLiveWebbApi() && purchasedAttemptUsed && <p className="wb-exam-access-note">สิทธิ์สอบนี้ถูกใช้แล้ว สอบได้ครั้งเดียวและไม่สามารถกลับมาทำต่อได้</p>}
        {!isLiveWebbApi() && attemptState === "interrupted" && <p className="wb-exam-access-note">ระบบรีเซ็ตรอบสอบที่หลุดแล้ว กรุณาติดต่อผู้ดูแลเพื่อขอเปิดสิทธิ์สอบใหม่</p>}
        {!isLiveWebbApi() && ["submitted", "timeout"].includes(attemptState) && <p className="wb-exam-access-note">ส่งข้อสอบแล้ว · กลับมาสอบซ้ำไม่ได้ แต่ดูวิดีโอเฉลยได้ตลอด</p>}
        <footer className="wb-rules-copyright">
          © 2569 บริษัท เรียนต่อมหาลัย จำกัด
        </footer>
      </div>

      {warningOpen && (
        <div className="wb-rules-modal-overlay">
          <button
            className="wb-rules-modal-backdrop"
            type="button"
            aria-label="ปิดหน้าต่างแจ้งเตือน"
            onClick={() => setWarningOpen(false)}
          />
          <section
            className="wb-rules-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="wb-rules-modal-title"
          >
            <button
              className="wb-rules-modal-close"
              type="button"
              aria-label="ปิด"
              onClick={() => setWarningOpen(false)}
            >
              <LuX aria-hidden="true" className="size-5" />
            </button>
            <span className="wb-rules-warning-icon" aria-hidden="true">
              !
            </span>
            <h2 id="wb-rules-modal-title">โปรดระวัง</h2>
            <ol>
              <li>
                <span>1</span>
                <p>
                  <em>ห้ามเปิดหน้าต่าง หรือ แท็บ วิชามากกว่า 1 หน้าต่าง</em>{" "}
                  เพื่อป้องกันการบันทึกคำตอบทับกัน
                </p>
              </li>
              <li>
                <span>2</span>
                <p>
                  ในขณะที่กำลังทำข้อสอบอยู่
                  ไม่แนะนำให้สลับหน้าจอหรือแอปไปทำอย่างอื่นระหว่างสอบ
                  เพราะอาจทำให้หลุดจากระบบหรือเผลอปิดหน้าต่างทิ้ง
                  ทำให้ข้อมูลการสอบสูญหายได้
                </p>
              </li>
              <li>
                <span>3</span>
                <p>
                  ระบบสอบไม่สามารถใช้งานผ่าน Browser Safari เวอร์ชั่นต่ำกว่า 15
                  ได้
                </p>
              </li>
            </ol>
            <div className="wb-rules-modal-actions">
              <button
                className="wb-rules-back"
                type="button"
                onClick={() => setWarningOpen(false)}
              >
                ย้อนกลับ
              </button>
              <button
                className="wb-rules-start"
                type="button"
                onClick={async () => {
                  setWarningOpen(false);
                  if (examType === "trial") {
                    router.push(examHref);
                    return;
                  }
                  if (canResumePurchasedExam) {
                    router.push(examHref);
                    return;
                  }
                  if (examType === "purchased" && isLiveWebbApi() && !purchaseId) {
                    window.alert("ไม่พบสิทธิ์สอบที่ต้องการเริ่ม กรุณากลับไปโหลดรายการสอบอีกครั้ง");
                    return;
                  }
                  if (examType === "purchased" && purchaseId && isLiveWebbApi()) {
                    try {
                      const payload = await liveExamApi.start(purchaseId) as Record<string, unknown>;
                      const runtime = parseLiveExamRuntime(payload);
                      router.push(
                        `/webb/exam?product=${encodeURIComponent(runtimeProductId)}&title=${encodeURIComponent(productTitle || examTitle)}&set=${encodeURIComponent(runtimeExamSet)}&ref=${encodeURIComponent(purchaseRef || "")}&purchaseId=${encodeURIComponent(purchaseId)}&attempt=${encodeURIComponent(runtime.attempt.id)}&type=purchased`,
                      );
                      return;
                    } catch (error) {
                      if (isAttemptVersionReplacedError(error)) {
                        window.location.assign(`/webb/error?product=${encodeURIComponent(runtimeProductId)}&set=${encodeURIComponent(runtimeExamSet)}&ref=${encodeURIComponent(purchaseRef || "")}&reason=version-updated`);
                        return;
                      }
                      window.alert(error instanceof Error ? error.message : "ไม่สามารถเริ่มสอบจากระบบได้ กรุณาลองอีกครั้ง");
                      return;
                    }
                  }
                  if (attemptState !== "in-progress") {
                    try {
                      const retryRequestId = readSavedExamAttempt(resultKey)?.retryRequestId;
                      if (examType === "purchased") {
                        await mockExamCommands.startAuthorized({ resultKey, answerKey, startedKey: "", productId: product.id, productName: product.name, examSet, purchaseRef: selectedPurchase?.ref, purchaseId: selectedPurchase?.id, retryRequestId, answers: {}, answeredCount: 0 }, Date.now());
                      } else {
                        clearExamState(answerKey);
                        clearExamState(resultKey);
                        saveExamAttempt(resultKey, { status: "in-progress", startedAt: Date.now() });
                      }
                    } catch {
                      toast.error("ไม่สามารถบันทึกสิทธิ์สอบได้ กรุณาลองอีกครั้ง");
                      return;
                    }
                  }
                  router.push(examHref);
                }}
              >
                {attemptState === "in-progress" ? "รับทราบ ทำข้อสอบต่อ" : "รับทราบเริ่มทำข้อสอบ"}
              </button>
            </div>
          </section>
        </div>
      )}
      {mobileWarningOpen && (
        <div className="wb-rules-modal-overlay">
          <button
            className="wb-rules-modal-backdrop"
            type="button"
            aria-label="ปิดหน้าต่างแจ้งเตือน"
            onClick={() => setMobileWarningOpen(false)}
          />
          <section className="wb-rules-modal wb-mobile-exam-warning" role="alertdialog" aria-modal="true" aria-labelledby="wb-mobile-warning-title">
            <button type="button" className="wb-rules-modal-close" aria-label="ปิด" onClick={() => setMobileWarningOpen(false)}>
              <LuX aria-hidden="true" className="size-5" />
            </button>
            <span className="wb-rules-warning-icon" aria-hidden="true">!</span>
            <h2 id="wb-mobile-warning-title">แนะนำให้ใช้คอมพิวเตอร์หรือแท็บเล็ต</h2>
            <p>หน้าจอมือถืออาจไม่เหมาะกับการอ่านข้อสอบและฝนคำตอบ กรุณาเปลี่ยนไปใช้ Desktop หรือ Tablet เพื่อประสบการณ์สอบที่สะดวกขึ้น</p>
            <div className="wb-rules-modal-actions">
              <button className="wb-rules-back" type="button" onClick={() => setMobileWarningOpen(false)}>กลับ</button>
              <button className="wb-rules-start" type="button" onClick={() => {
                setMobileWarningOpen(false);
                setWarningOpen(true);
              }}>รับทราบและไปต่อ</button>
            </div>
          </section>
        </div>
      )}
    </main>
  );
}

export default function WebBFlow({
  mode,
  productId = "tgat-full",
  productTitle,
  trialProductId,
  examSet = "A",
  purchaseRef,
  purchaseId,
  examType = "purchased",
  returnTo = "overview",
  interrupted = false,
  versionUpdated = false,
}: {
  mode: FlowMode;
  productId?: string;
  productTitle?: string;
  trialProductId?: string;
  examSet?: string;
  purchaseRef?: string;
  purchaseId?: string;
  examType?: ExamType;
  returnTo?: "home" | "overview" | "exam";
  interrupted?: boolean;
  versionUpdated?: boolean;
}) {
  if (mode === "status") return <WebBMyPurchases />;

  const product = getProduct(productId);

  if (mode === "rules")
    return (
      <RulesScreen
        productId={examType === "trial" ? (trialProductId || productId) : product.id}
        rawProductId={productId}
        productTitle={productTitle}
        trialProductCode={trialProductId || productId}
        examSet={examSet}
        purchaseRef={purchaseRef}
        purchaseId={purchaseId}
        examType={examType}
        returnTo={returnTo}
      />
    );

  return (
    <ExamStateScreen success={mode === "success"} productId={product.id} purchaseId={purchaseId} examType={examType} interrupted={interrupted} versionUpdated={versionUpdated} />
  );
}
