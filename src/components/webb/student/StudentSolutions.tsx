"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { LuDownload, LuPlay } from "react-icons/lu";
import { getProduct } from "../data";
import { WebBImage } from "../WebBImage";
import { matchesLegacySolutionProduct } from "../demo-store";
import { readManagedSolutions, WEBB_ADMIN_MOCK_UPDATED, type ManagedSolution } from "./mock-admin-content";
import { getExamPlan } from "../exam-documents";
import { confirmWebBAction } from "../confirm";
import { isLiveWebbApi } from "../webb-client-api";

import { useStudentSolutions } from "./useStudentSolutions";
import { solutionVideoSource } from "./solution-video-utils";
import { VideoSolutionModal } from "./StudentSolutionVideoModal";

const WEBB_SOLUTION_UPDATED_AT = new Intl.DateTimeFormat("th-TH", {
  timeZone: "Asia/Bangkok",
  day: "2-digit",
  month: "short",
  year: "numeric",
}).format(new Date("2025-07-15T12:00:00+07:00"));

export default function StudentSolutions({
  onAction,
  enrollmentGroup,
}: {
  onAction: (message: string) => void;
  enrollmentGroup?: string;
}) {
  const [selectedSolution, setSelectedSolution] = useState<{
    id: string;
    purchaseId?: string;
    name: string;
    duration: string;
    index?: number;
    productName: string;
    set: string;
    summary?: string;
    tutor?: string;
    tutorAvatar?: string;
    tutorCredential?: string;
    tutorBio?: string;
    videoUrl?: string;
    pdfUrl?: string;
    pdfName?: string;
    lineUrl?: string;
    facebookUrl?: string;
    instagramUrl?: string;
    tiktokUrl?: string;
    youtubeUrl?: string;
  } | null>(null);
  const liveMode = isLiveWebbApi();
  const {
    eligiblePurchases: allEligiblePurchases,
    managedSolutions,
    solutionsPublished,
    loading,
    error,
    reload,
  } = useStudentSolutions();

  const eligiblePurchases = enrollmentGroup
    ? allEligiblePurchases.filter((purchase) => purchase.enrollmentGroup === enrollmentGroup)
    : allEligiblePurchases;
  const selectedSolutionAvailable = !liveMode || (selectedSolution && eligiblePurchases.some((purchase) =>
    purchase.purchaseId === selectedSolution.purchaseId) && managedSolutions.some((solution) =>
    solution.id === selectedSolution.id && solution.purchaseId === selectedSolution.purchaseId && solution.videoUrl));
  useEffect(() => {
    if (!selectedSolutionAvailable) setSelectedSolution(null);
  }, [selectedSolutionAvailable]);

  return (
    <div className="wb-dashboard-view">
      <section className="wb-dashboard-card wb-solutions-view">
        <div className="wb-solutions-head">
          <div>
            <h2>เฉลยข้อสอบ</h2>
            <p>เลือกเปิดสื่อเฉลยของแต่ละรายการ</p>
          </div>
        </div>
        {loading ? (
          <div className="wb-solutions-empty" role="status">กำลังโหลดสิทธิ์สอบและเฉลยจากระบบ…</div>
        ) : error ? (
          <div className="wb-solutions-empty" role="alert">
            <p>{error}</p>
            <button type="button" onClick={reload}>ลองอีกครั้ง</button>
          </div>
        ) : eligiblePurchases.length === 0 ? (
          <div className="wb-solutions-empty" role="status">
            {solutionsPublished ? "เฉลยจะแสดงหลังจากส่งข้อสอบในรายการที่ซื้อแล้ว" : "ผู้ดูแลพักการเผยแพร่เฉลยไว้ชั่วคราว"}
          </div>
        ) : (
          eligiblePurchases.map((purchase) => {
            const normalizedProductId = (() => {
              const p = (purchase.productId || "").toLowerCase();
              if (p.includes("tgat1")) return "tgat1";
              if (p.includes("tgat23")) return "tgat23";
              if (p.includes("tgat2")) return "tgat2";
              if (p.includes("tgat3")) return "tgat3";
              if (p.includes("tgat")) return "tgat-full";
              return p;
            })();
            const product = liveMode ? null : getProduct(purchase.productId) || getProduct(normalizedProductId);
            const matchingPublishedSolutions = managedSolutions.filter((solution) => {
              if (liveMode) return solution.active && Boolean(purchase.purchaseId) && solution.purchaseId === purchase.purchaseId;
              const matchesProduct = solution.productId
                ? solution.productId === purchase.productId && (solution.examSet || "A") === (purchase.examSet || "A") && (!purchase.version || solution.version === purchase.version)
                : matchesLegacySolutionProduct(solution.product, purchase.productId, purchase.examSet || "A");
              return solution.active && matchesProduct;
            });
            const updatedAt = matchingPublishedSolutions.reduce<string | undefined>((latest, solution) =>
              solution.updatedAt && (!latest || Date.parse(solution.updatedAt) > Date.parse(latest)) ? solution.updatedAt : latest, undefined);
            const publishedVideos = matchingPublishedSolutions.filter((solution) => solution.kind === "Video");
            const solutionRows = liveMode
              ? (matchingPublishedSolutions.length ? matchingPublishedSolutions : [null])
                  .map((solution) => ({
                  id: solution?.id ?? "unpublished",
                  title: solution?.name ?? "ยังไม่มีสื่อเฉลยที่เผยแพร่สำหรับรายการนี้",
                  duration: solution?.duration || "",
                  index: solution?.questionNumber,
                  videoUrl: solutionVideoSource(solution?.videoUrl)?.src,
                  pdfUrl: solution?.pdfUrl,
                  pdfName: solution?.pdfName,
                  summary: solution?.summary,
                  tutor: solution?.tutor,
                  tutorAvatar: solution?.tutorAvatar,
                  tutorCredential: solution?.tutorCredential,
                  tutorBio: solution?.tutorBio,
                  lineUrl: solution?.lineUrl,
                  facebookUrl: solution?.facebookUrl,
                  instagramUrl: solution?.instagramUrl,
                  tiktokUrl: solution?.tiktokUrl,
                  youtubeUrl: solution?.youtubeUrl,
                }))
              : getExamPlan(normalizedProductId, purchase.examSet || "A").sections.map((section, index) => ({
                  id: section.id,
                  title: section.title,
                  duration: ({ tgat1: "32:10 นาที", tgat2: "28:45 นาที", tgat3: "25:30 นาที" } as Record<string, string>)[section.id] || `${section.durationMinutes}:00 นาที`,
                  index: index + 1,
                  videoUrl: undefined,
                  pdfUrl: undefined,
                  pdfName: undefined,
                  summary: undefined,
                  tutor: undefined,
                  tutorAvatar: undefined,
                  tutorCredential: undefined,
                  tutorBio: undefined,
                }));
            return (
              <section className="wb-solution-purchase" key={purchase.purchaseId ?? purchase.ref}>
                <header className="wb-solutions-head">
                  <span className="wb-subject-chip">
                    {liveMode
                      ? `${purchase.productName || ""} · ชุด ${purchase.examSet || ""}`
                      : purchase.productId === "tgat-full"
                        ? `TGAT 90 ความถนัดทั่วไป - ชุด ${purchase.examSet || "A"} `
                        : `${product?.name || ""} ${product?.parts || ""} · ชุด ${purchase.examSet || "A"}`}
                  </span>
                </header>
                {(!liveMode || updatedAt) && <p className="wb-solutions-purchase-ref">
                  {liveMode
                    ? <>อัปเดตเมื่อ <time dateTime={updatedAt}>
                        {new Intl.DateTimeFormat("th-TH", { timeZone: "Asia/Bangkok", dateStyle: "medium", timeStyle: "short" }).format(new Date(updatedAt!))}
                      </time></>
                    : purchase.productId === "tgat-full"
                      ? `อัปเดตเมื่อ : ${WEBB_SOLUTION_UPDATED_AT}`
                      : `เลขรายการ ${purchase.ref}`}
                </p>}
                <table className="wb-solutions-table">
                  <thead>
                    <tr>
                      <th>ลำดับ</th>
                      <th>เนื้อหา</th>
                      <th aria-label={liveMode ? "สื่อเฉลย" : "วิดีโอเฉลย"} />
                    </tr>
                  </thead>
                  <tbody>
                    {solutionRows.map((solution, index) => {
                      const videoUnavailable = liveMode && !solution.videoUrl;
                      const videoLabel = liveMode || normalizedProductId === "tgat3" || /\btgat[\s-]*3\b/i.test(solution.title)
                        ? "ดูวิดีโอเฉลย"
                        : "เปิดเอกสารเฉลย";
                      return (
                        <tr key={solution.id}>
                          <td>{index + 1}</td>
                          <td>
                            <b role={solution.id === "unpublished" ? "status" : undefined}>{solution.title}</b>
                            {solution.duration && <small>ความยาว {solution.duration}</small>}
                          </td>
                          <td>
                            <div className="wb-solutions-actions">
                              <button
                                type="button"
                                className="wb-solutions-play-btn"
                                disabled={videoUnavailable}
                                title={videoUnavailable ? "ยังไม่ได้เผยแพร่วิดีโอเฉลย" : undefined}
                                aria-label={videoUnavailable ? `${videoLabel} (ยังไม่ได้เผยแพร่)` : videoLabel}
                                onClick={() =>
                                  setSelectedSolution({
                                    id: solution.id,
                                    purchaseId: purchase.purchaseId,
                                    name: solution.title,
                                    duration: solution.duration,
                                    index: solution.index,
                                    productName: purchase.productName || `${product?.name || ""} ${product?.parts || ""}`.trim(),
                                    set: purchase.examSet || "A",
                                    videoUrl: solution.videoUrl,
                                    pdfUrl: solution.pdfUrl,
                                    pdfName: solution.pdfName,
                                    summary: solution.summary,
                                    tutor: solution.tutor,
                                    tutorAvatar: solution.tutorAvatar,
                                    tutorCredential: solution.tutorCredential,
                                    tutorBio: solution.tutorBio,
                                    lineUrl: solution.lineUrl,
                                    facebookUrl: solution.facebookUrl,
                                    instagramUrl: solution.instagramUrl,
                                    tiktokUrl: solution.tiktokUrl,
                                    youtubeUrl: solution.youtubeUrl,
                                  })
                                }
                              >
                                <span className="wb-solutions-btn-desktop">
                                  {videoLabel}
                                </span>
                                <span className="wb-solutions-btn-mobile">ดู</span>
                                <LuPlay
                                  className="wb-solutions-play-icon"
                                  aria-hidden="true"
                                />
                              </button>
                              {solution.pdfUrl ? (
                                <a
                                  className="wb-solutions-play-btn"
                                  href={solution.pdfUrl}
                                  aria-label={`ดาวน์โหลด PDF ${solution.pdfName || solution.title}`}
                                  title={solution.pdfName || "ดาวน์โหลด PDF เฉลย"}
                                >
                                  <span className="wb-solutions-btn-desktop">ดาวน์โหลด PDF</span>
                                  <span className="wb-solutions-btn-mobile">PDF</span>
                                  <LuDownload aria-hidden="true" className="wb-solutions-play-icon" />
                                </a>
                              ) : liveMode && (
                                <button
                                  type="button"
                                  className="wb-solutions-play-btn"
                                  disabled
                                  aria-label="ดาวน์โหลด PDF (ยังไม่ได้เผยแพร่)"
                                  title="ยังไม่ได้เผยแพร่ PDF เฉลย"
                                >
                                  <span className="wb-solutions-btn-desktop">ดาวน์โหลด PDF</span>
                                  <span className="wb-solutions-btn-mobile">PDF</span>
                                  <LuDownload aria-hidden="true" className="wb-solutions-play-icon" />
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
                {!liveMode && publishedVideos.length > 0 && (
                  <section className="mt-5 rounded-2xl border border-slate-200 bg-slate-50 p-4 sm:p-5">
                    <div className="mb-3">
                      <h3 className="font-bold text-slate-900">วิดีโอเฉลยจากผู้สอน</h3>
                      <p className="mt-1 text-sm text-slate-600">รายการวิดีโอที่ผู้ดูแลเผยแพร่สำหรับชุดนี้</p>
                    </div>
                    <div className="grid gap-3 md:grid-cols-2">
                      {publishedVideos.map((solution, index) => (
                        <article key={solution.id} className="flex items-center justify-between gap-4 rounded-xl border border-slate-200 bg-white p-4">
                          <div className="min-w-0">
                            <p className="text-xs font-semibold text-indigo-700">
                              {solution.questionNumber ? `ข้อ ${solution.questionNumber}` : "เฉลยทั้งชุด"}
                            </p>
                            <h4 className="mt-1 truncate font-bold text-slate-900">{solution.name}</h4>
                            <p className="mt-1 text-xs text-slate-500">{solution.product} · {solution.duration || "ไม่ระบุความยาว"}</p>
                          </div>
                          <button
                            type="button"
                            className="wb-solutions-play-btn shrink-0"
                            onClick={() =>
                              setSelectedSolution({
                                id: solution.id,
                                name: solution.name,
                                duration: solution.duration || "ไม่ระบุความยาว",
                                index: solution.questionNumber || index + 1,
                                productName: solution.product.split("·")[0].trim(),
                                set: purchase.examSet || "A",
                                summary: solution.summary,
                                tutor: solution.tutor,
                                tutorAvatar: solution.tutorAvatar,
                                tutorCredential: solution.tutorCredential,
                                tutorBio: solution.tutorBio,
                                videoUrl: solution.videoUrl,
                                pdfUrl: solution.pdfUrl,
                                pdfName: solution.pdfName,
                                lineUrl: solution.lineUrl,
                                facebookUrl: solution.facebookUrl,
                                instagramUrl: solution.instagramUrl,
                                tiktokUrl: solution.tiktokUrl,
                                youtubeUrl: solution.youtubeUrl,
                              })
                            }
                          >
                            <span className="wb-solutions-btn-desktop">ดูวิดีโอเฉลย</span>
                            <span className="wb-solutions-btn-mobile">ดู</span>
                            <LuPlay className="wb-solutions-play-icon" aria-hidden="true" />
                          </button>
                        </article>
                      ))}
                    </div>
                  </section>
                )}
              </section>
            );
          })
        )}
      </section>
      {selectedSolution && selectedSolutionAvailable && (
        <VideoSolutionModal
          solution={selectedSolution}
          onClose={() => setSelectedSolution(null)}
        />
      )}
    </div>
  );
}

