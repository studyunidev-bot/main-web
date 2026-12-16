"use client";

import Image from "next/image";
import { useEffect, useState } from "react";
import { FaFacebookF, FaInstagram, FaLine, FaTiktok, FaYoutube } from "react-icons/fa6";
import { LuClock, LuDownload, LuMaximize2, LuPause, LuPlay, LuVolume2, LuX } from "react-icons/lu";
import { isLiveWebbApi } from "../webb-client-api";
import { safeSolutionUrl, solutionVideoSource } from "./solution-video-utils";

export function VideoSolutionModal({
  solution,
  onClose,
}: {
  solution: {
    id: string;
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
  };
  onClose: () => void;
}) {
  const [isPlaying, setIsPlaying] = useState(false);
  const [playbackSpeed, setPlaybackSpeed] = useState("1.0x");
  const liveMode = isLiveWebbApi();
  const videoSource = liveMode ? solutionVideoSource(solution.videoUrl) : null;
  const tutorSocials = [
    { id: "line", label: "LINE", href: safeSolutionUrl(solution.lineUrl), icon: <FaLine aria-hidden="true" /> },
    { id: "facebook", label: "Facebook", href: safeSolutionUrl(solution.facebookUrl), icon: <FaFacebookF aria-hidden="true" /> },
    { id: "instagram", label: "Instagram", href: safeSolutionUrl(solution.instagramUrl), icon: <FaInstagram aria-hidden="true" /> },
    { id: "tiktok", label: "TikTok", href: safeSolutionUrl(solution.tiktokUrl), icon: <FaTiktok aria-hidden="true" /> },
    { id: "youtube", label: "YouTube", href: safeSolutionUrl(solution.youtubeUrl), icon: <FaYoutube aria-hidden="true" /> },
  ];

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
          {liveMode ? (
            videoSource ? (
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
            )
          ) : (
          <div
            className="wb-video-player-sample"
            onClick={() => setIsPlaying((playing) => !playing)}
          >
            <div className="wb-video-screen-content">
              <span className="wb-video-screen-watermark">
                STUDY UNITH · วิดีโอเฉลย
              </span>
              <div className="wb-video-play-center">
                <button
                  type="button"
                  className={`wb-video-big-play-btn ${isPlaying ? "is-playing" : ""}`}
                  aria-label={isPlaying ? "หยุดวิดีโอ" : "เล่นวิดีโอ"}
                  onClick={(event) => {
                    event.stopPropagation();
                    setIsPlaying((playing) => !playing);
                  }}
                >
                  {isPlaying ? (
                    <LuPause size={30} aria-hidden="true" />
                  ) : (
                    <LuPlay
                      size={30}
                      className="wb-video-play-icon-offset"
                      aria-hidden="true"
                    />
                  )}
                </button>
                <p className="wb-video-play-hint">
                  {solution.videoUrl ? (
                    <a
                      href={solution.videoUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 text-amber-300 hover:text-amber-200 underline font-semibold"
                      onClick={(e) => e.stopPropagation()}
                    >
                      เปิดดูคลิปวิดีโอเฉลย (ลิงก์วิดีโอ)
                    </a>
                  ) : isPlaying ? (
                    "กำลังเล่นวิดีโอเฉลยตัวอย่าง (คลิกเพื่อหยุด)"
                  ) : (
                    "คลิกเพื่อดูวิดีโอเฉลยตัวอย่าง"
                  )}
                </p>
              </div>
              <div className="wb-video-screen-info">
                <span>
                  {solution.productName} · ชุด {solution.set}
                </span>
                <b>วิดีโอเฉลย: {solution.name}</b>
              </div>
            </div>
            <div
              className="wb-video-controls"
              onClick={(event) => event.stopPropagation()}
            >
              <div className="wb-video-progress-bar">
                <div
                  className="wb-video-progress-fill"
                  style={{ width: isPlaying ? "48%" : "30%" }}
                />
                <div
                  className="wb-video-progress-thumb"
                  style={{ left: isPlaying ? "48%" : "30%" }}
                />
              </div>
              <div className="wb-video-controls-row">
                <div className="wb-video-controls-left">
                  <button
                    type="button"
                    className="wb-video-ctrl-btn"
                    onClick={() => setIsPlaying((playing) => !playing)}
                    aria-label={isPlaying ? "หยุด" : "เล่น"}
                  >
                    {isPlaying ? <LuPause size={17} /> : <LuPlay size={17} />}
                  </button>
                  <div className="wb-video-time">
                    <span>{isPlaying ? "14:20" : "09:12"}</span>
                    <i>/</i>
                    <span>{solution.duration}</span>
                  </div>
                  <button
                    type="button"
                    className="wb-video-ctrl-btn"
                    title="ระดับเสียง"
                    aria-label="ระดับเสียง"
                  >
                    <LuVolume2 size={17} />
                  </button>
                </div>
                <div className="wb-video-controls-right">
                  <button
                    type="button"
                    className="wb-video-speed-btn"
                    onClick={() =>
                      setPlaybackSpeed((current) => {
                        const speeds = ["1.0x", "1.25x", "1.5x", "2.0x"];
                        return speeds[
                          (speeds.indexOf(current) + 1) % speeds.length
                        ];
                      })
                    }
                    title="ความเร็วในการเล่น"
                  >
                    {playbackSpeed}
                  </button>
                  <span className="wb-video-quality-tag">1080p HD</span>
                  <button
                    type="button"
                    className="wb-video-ctrl-btn"
                    title="เต็มจอ"
                    aria-label="เต็มหน้าจอ"
                  >
                    <LuMaximize2 size={16} />
                  </button>
                </div>
              </div>
            </div>
          </div>
          )}
          <div className="wb-video-meta-section">
            <div className="wb-video-meta-top">
              <div className="wb-video-meta-desc">
                <h4>สรุปประเด็นเฉลย</h4>
                <p>{solution.summary || (isLiveWebbApi() ? "" : "วิดีโอนี้อธิบายแนวคิดและวิธีวิเคราะห์โจทย์ของหัวข้อนี้ พร้อมเทคนิคการตัดตัวเลือก")}</p>
              </div>
              <div className="wb-video-meta-tags">
                <span className="wb-video-tag">
                  <LuClock size={13} aria-hidden="true" />
                  ความยาว {solution.duration}
                </span>
              </div>
            </div>
            <section className="wb-video-tutor-card" aria-label="ประวัติและช่องทางติดตามติวเตอร์">
              {solution.tutorAvatar ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={solution.tutorAvatar}
                  alt={solution.tutor || "ติวเตอร์"}
                  className="size-[52px] rounded-full object-cover shrink-0"
                />
              ) : (
                <Image src="/images/user/user-01.png" alt="ติวเตอร์แมว" width={52} height={52} />
              )}
              <div className="wb-video-tutor-info">
                <h4>{solution.tutor || "ติวเตอร์แมว"}</h4>
                <p>{solution.tutorCredential || "ครุศาสตร์ จุฬาลงกรณ์มหาวิทยาลัย · ประสบการณ์สอน 5 ปี"}</p>
                <small>{solution.tutorBio || "ติวเตรียมสอบ TGAT และแนะนำเทคนิควิเคราะห์โจทย์"}</small>
              </div>
              {tutorSocials.some((channel) => channel.href) && (
                <div className="wb-video-tutor-social">
                  <b>ช่องทางติดตาม</b>
                  <div>
                    {tutorSocials.filter((channel) => channel.href).map((channel) => (
                      <a key={channel.id} href={channel.href} target="_blank" rel="noreferrer" aria-label={`ติดตามติวเตอร์ทาง ${channel.label}`} title={channel.label}>
                        {channel.icon}
                      </a>
                    ))}
                  </div>
                </div>
              )}
            </section>
          </div>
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
