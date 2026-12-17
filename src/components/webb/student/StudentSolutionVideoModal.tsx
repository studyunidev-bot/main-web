"use client";

import { useEffect } from "react";
import { FaFacebookF, FaInstagram, FaLine, FaTiktok, FaYoutube } from "react-icons/fa6";
import { LuClock, LuDownload, LuX } from "react-icons/lu";
import type { ManagedSolution } from "./mock-admin-content";
import { solutionSocialLinks, solutionVideoSource } from "./solution-video-utils";

const socialIcons = { LINE: FaLine, Facebook: FaFacebookF, Instagram: FaInstagram, TikTok: FaTiktok, YouTube: FaYoutube };

export function VideoSolutionModal({
  solution,
  onClose,
}: {
  solution: ManagedSolution;
  onClose: () => void;
}) {
  const videoSource = solutionVideoSource(solution.videoUrl);
  const tutorSocials = solutionSocialLinks(solution);
  const hasTutorText = Boolean(solution.tutor || solution.tutorCredential || solution.tutorBio);
  const hasTutor = hasTutorText || Boolean(solution.tutorAvatar) || tutorSocials.length > 0;
  const hasSummaryOrDuration = Boolean(solution.summary || solution.duration);

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [onClose]);

  return (
    <div
      className="wb-video-modal-overlay"
      role="presentation"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div
        className="wb-video-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="wb-video-modal-title"
      >
        <div className="wb-video-modal-header">
          <div className="wb-video-modal-title-group">
            <h3 id="wb-video-modal-title">{solution.name}</h3>
          </div>
          <button
            type="button"
            className="wb-video-modal-close"
            aria-label="ปิดหน้าต่างวิดีโอ"
            onClick={onClose}
          >
            <LuX aria-hidden="true" />
          </button>
        </div>
        <div className="wb-video-modal-body">
          {videoSource ? (
            videoSource.kind === "youtube" || videoSource.kind === "page" ? (
              <iframe
                className="wb-video-player-sample"
                src={videoSource.src}
                title={solution.name}
                loading="lazy"
                referrerPolicy="strict-origin-when-cross-origin"
                allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
                allowFullScreen
                style={{ border: 0 }}
              />
            ) : (
              <video
                className="wb-video-player-sample"
                controls
                controlsList="nodownload"
                preload="metadata"
                src={videoSource.src}
              />
            )
          ) : (
            <div className="wb-video-player-sample" role="status">ไม่พบสื่อเฉลยที่เผยแพร่</div>
          )}
          {(hasSummaryOrDuration || hasTutor) && (
            <div className="wb-video-meta-section">
              {hasSummaryOrDuration && (
                <div className="wb-video-meta-top">
                  {solution.summary && (
                    <div className="wb-video-meta-desc">
                      <h4>สรุปประเด็นเฉลย</h4>
                      <p>{solution.summary}</p>
                    </div>
                  )}
                  {solution.duration && (
                    <div className="wb-video-meta-tags">
                      <span className="wb-video-tag">
                        <LuClock size={13} aria-hidden="true" />
                        ความยาว {solution.duration}
                      </span>
                    </div>
                  )}
                </div>
              )}
              {hasTutor && (
                <section className="wb-video-tutor-card" aria-label="ประวัติและช่องทางติดตามติวเตอร์">
                  {(hasTutorText || solution.tutorAvatar) && (
                    <div className="wb-video-tutor-profile">
                      {solution.tutorAvatar && (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={solution.tutorAvatar} alt={solution.tutor || "ติวเตอร์"} />
                      )}
                      {hasTutorText && (
                        <div className="wb-video-tutor-info">
                          {solution.tutor && <h4>{solution.tutor}</h4>}
                          {solution.tutorCredential && <p className="wb-video-tutor-credential">{solution.tutorCredential}</p>}
                          {solution.tutorBio && <p className="wb-video-tutor-bio">{solution.tutorBio}</p>}
                        </div>
                      )}
                    </div>
                  )}
                  {tutorSocials.length > 0 && (
                    <div className="wb-video-tutor-social">
                      <b>ช่องทางติดตาม</b>
                      <div>
                        {tutorSocials.map(({ label, href }) => {
                          const Icon = socialIcons[label];
                          return (
                            <a key={label} href={href} target="_blank" rel="noreferrer" aria-label={`ติดตามติวเตอร์ทาง ${label}`} title={label}>
                              <Icon aria-hidden="true" />
                            </a>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </section>
              )}
            </div>
          )}
        </div>
        <div className="wb-video-modal-footer">
          {solution.pdfUrl && (
            <a
              className="wb-video-footer-download"
              href={solution.pdfUrl}
              aria-label={`ดาวน์โหลด PDF ${solution.pdfName || solution.name}`}
              title={solution.pdfName || "ดาวน์โหลด PDF เฉลย"}
            >
              <LuDownload aria-hidden="true" />
              ดาวน์โหลด PDF
            </a>
          )}
          <button
            type="button"
            className="wb-video-footer-close"
            onClick={onClose}
          >
            ปิดหน้าต่าง
          </button>
        </div>
      </div>
    </div>
  );
}
