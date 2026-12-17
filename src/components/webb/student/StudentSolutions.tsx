"use client";

import { useState } from "react";
import { LuDownload, LuPlay } from "react-icons/lu";
import { useStudentSolutions } from "./useStudentSolutions";
import { solutionVideoSource } from "./solution-video-utils";
import { VideoSolutionModal } from "./StudentSolutionVideoModal";

export default function StudentSolutions({
  enrollmentGroup,
}: {
  onAction: (message: string) => void;
  enrollmentGroup?: string;
}) {
  const [selection, setSelection] = useState<{ id: string; purchaseId: string } | null>(null);
  const {
    eligiblePurchases: allEligiblePurchases,
    managedSolutions,
    solutionsPublished,
    loading,
    error,
    reload,
    refresh,
  } = useStudentSolutions();

  const eligiblePurchases = enrollmentGroup
    ? allEligiblePurchases.filter((purchase) => purchase.enrollmentGroup === enrollmentGroup)
    : allEligiblePurchases;
  const selectedSolution = selection && eligiblePurchases.some((purchase) => purchase.purchaseId === selection.purchaseId)
    ? managedSolutions.find((solution) => solution.id === selection.id && solution.purchaseId === selection.purchaseId && solution.active && solution.videoUrl)
    : undefined;
  if (selection && !selectedSolution) setSelection(null);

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
            const purchaseId = purchase.purchaseId;
            const matchingPublishedSolutions = managedSolutions.filter((solution) =>
              purchaseId && solution.active && solution.purchaseId === purchaseId);
            const updatedAt = matchingPublishedSolutions.reduce<string | undefined>((latest, solution) =>
              solution.updatedAt && (!latest || Date.parse(solution.updatedAt) > Date.parse(latest)) ? solution.updatedAt : latest, undefined);
            const solutionRows = matchingPublishedSolutions.length ? matchingPublishedSolutions : [null];
            return (
              <section className="wb-solution-purchase" key={purchase.purchaseId ?? purchase.ref}>
                <header className="wb-solutions-head">
                  <span className="wb-subject-chip">
                    {`${purchase.productName || ""} · ชุด ${purchase.examSet || ""}`}
                  </span>
                </header>
                {updatedAt && <p className="wb-solutions-purchase-ref">
                  อัปเดตเมื่อ <time dateTime={updatedAt}>
                    {new Intl.DateTimeFormat("th-TH", { timeZone: "Asia/Bangkok", dateStyle: "medium", timeStyle: "short" }).format(new Date(updatedAt))}
                  </time>
                </p>}
                <table className="wb-solutions-table">
                  <thead>
                    <tr>
                      <th>ลำดับ</th>
                      <th>เนื้อหา</th>
                      <th aria-label="สื่อเฉลย" />
                    </tr>
                  </thead>
                  <tbody>
                    {solutionRows.map((solution, index) => {
                      const videoUnavailable = !solutionVideoSource(solution?.videoUrl);
                      const videoLabel = "ดูวิดีโอเฉลย";
                      return (
                        <tr key={solution?.id ?? "unpublished"}>
                          <td>{index + 1}</td>
                          <td>
                            <b role={solution ? undefined : "status"}>{solution?.name ?? "ยังไม่มีสื่อเฉลยที่เผยแพร่สำหรับรายการนี้"}</b>
                            {solution?.duration && <small>ความยาว {solution.duration}</small>}
                          </td>
                          <td>
                            <div className="wb-solutions-actions">
                              <button
                                type="button"
                                className="wb-solutions-play-btn"
                                disabled={videoUnavailable}
                                title={videoUnavailable ? "ยังไม่ได้เผยแพร่วิดีโอเฉลย" : undefined}
                                aria-label={videoUnavailable ? `${videoLabel} (ยังไม่ได้เผยแพร่)` : videoLabel}
                                onClick={async () => {
                                  if (!solution || !purchaseId) return;
                                  await refresh();
                                  setSelection({ id: solution.id, purchaseId });
                                }}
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
                              {solution?.pdfUrl ? (
                                <a
                                  className="wb-solutions-play-btn"
                                  href={solution.pdfUrl}
                                  aria-label={`ดาวน์โหลด PDF ${solution.pdfName || solution.name}`}
                                  title={solution.pdfName || "ดาวน์โหลด PDF เฉลย"}
                                >
                                  <span className="wb-solutions-btn-desktop">ดาวน์โหลด PDF</span>
                                  <span className="wb-solutions-btn-mobile">PDF</span>
                                  <LuDownload aria-hidden="true" className="wb-solutions-play-icon" />
                                </a>
                              ) : (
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
              </section>
            );
          })
        )}
      </section>
      {selectedSolution && (
        <VideoSolutionModal
          solution={selectedSolution}
          onClose={() => setSelection(null)}
        />
      )}
    </div>
  );
}

