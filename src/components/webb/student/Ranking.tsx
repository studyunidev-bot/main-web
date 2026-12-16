"use client";

import { useInputsChanged } from "@/hooks/use-inputs-changed";
import { useEffect, useState } from "react";
import { LuX } from "react-icons/lu";
import Select from "react-select";
import { QRCodeSVG } from "qrcode.react";
import { WebBBrand } from "../PublicShell";
import { WEBB_PROVINCES, WEBB_SELECT_STYLES } from "../WebBProvinceSelect";
import { selectStudentResult } from "./student-results-state";
import type { LiveStudentResult } from "./StudentResults";
import type { StudentInfo } from "./student-types";
import { educationOptions } from "./student-view-model";

const gradeOptions = ["ทุกระดับชั้น", ...educationOptions]
  .map((label, index) => ({ value: index ? label : "", label }));
const provinceOptions = [{ value: "", label: "ทุกจังหวัด" }, ...WEBB_PROVINCES];
const periodOptions = [
  { value: "", label: "ทุกช่วงเวลา" },
  { value: "month", label: "เดือนนี้" },
  { value: "week", label: "สัปดาห์นี้" },
];

type RankingData = { rankPosition: number | null; rankTotal: number | null; suppressed: boolean };

export default function Ranking({
  student,
  onClose,
  resultId,
  previewMode = false,
  previewScore,
}: {
  student: StudentInfo;
  onClose: () => void;
  resultId?: string;
  previewMode?: boolean;
  previewScore?: number | null;
}) {
  const [result, setResult] = useState<LiveStudentResult | null>(null);
  const [resultMessage, setResultMessage] = useState("กำลังโหลดผลสอบ…");
  const [grade, setGrade] = useState("");
  const [province, setProvince] = useState("");
  const [period, setPeriod] = useState("");
  const [rankState, setRankState] = useState<{ key: string; data: RankingData | null } | null>(null);

  if (useInputsChanged(previewMode, resultId) && (!previewMode)) {
    setResult(null);
    setResultMessage("กำลังโหลดผลสอบ…");
  }
  useEffect(() => {
    if (previewMode) return;
    const controller = new AbortController();
    const url = resultId
      ? `/api/webb/student/results?result=${encodeURIComponent(resultId)}`
      : "/api/webb/student/results";

    void fetch(url, { credentials: "same-origin", cache: "no-store", signal: controller.signal })
      .then(async (response) => {
        const payload = await response.json();
        if (!response.ok || !payload?.ok || !Array.isArray(payload.data)) throw new Error("Unable to load results");
        const row = selectStudentResult<LiveStudentResult>(payload.data, resultId);
        if (!controller.signal.aborted) {
          setResult(row ?? null);
          setResultMessage(row ? "" : "ยังไม่มีผลสอบที่เผยแพร่");
        }
      })
      .catch(() => {
        if (!controller.signal.aborted) setResultMessage("โหลดผลสอบไม่สำเร็จ กรุณาลองใหม่");
      });
    return () => controller.abort();
  }, [previewMode, resultId]);

  const rankingQuery = result?.examVersionId
    ? new URLSearchParams({
      examVersionId: result.examVersionId,
      resultId: result.id,
      ...(grade ? { grade } : {}),
      ...(province ? { province } : {}),
      ...(period ? { period } : {}),
    }).toString()
    : null;

  useEffect(() => {
    if (!rankingQuery) return;
    const controller = new AbortController();
    void fetch(`/api/webb/student/ranking?${rankingQuery}`, {
      credentials: "same-origin", cache: "no-store", signal: controller.signal,
    })
      .then(async (response) => {
        const payload = await response.json();
        if (!response.ok || !payload?.ok || !payload.data) throw new Error("Unable to load Ranking");
        if (!controller.signal.aborted) setRankState({ key: rankingQuery, data: payload.data });
      })
      .catch(() => {
        if (!controller.signal.aborted) setRankState({ key: rankingQuery, data: null });
      });
    return () => controller.abort();
  }, [rankingQuery]);

  useEffect(() => {
    const onEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onEscape);
    return () => window.removeEventListener("keydown", onEscape);
  }, [onClose]);

  const rank = rankState?.key === rankingQuery ? rankState.data : null;
  const rankMessage = rank?.suppressed
    ? "แสดงอันดับเมื่อผลนี้อยู่ในกลุ่มที่มีผู้เข้าสอบเข้าเกณฑ์อย่างน้อย 10 คน"
    : rankState?.key === rankingQuery
      ? "โหลดอันดับไม่สำเร็จ กรุณาลองใหม่"
      : "กำลังโหลดอันดับ…";
  const subject = [result?.purchase?.subjectTitle, result?.purchase?.setName ? `ชุด ${result.purchase.setName}` : ""]
    .filter(Boolean).join(" · ");

  return (
    <div
      className="wb-ranking-overlay !z-[10050]"
      role="presentation"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <section className="wb-ranking-view" role="dialog" aria-modal="true" aria-label="อันดับผู้เข้าสอบ">
        <button type="button" className="wb-ranking-close" onClick={onClose} aria-label="ปิดหน้าจัดอันดับ">
          <LuX aria-hidden="true" className="size-5" />
        </button>
        <div className="wb-ranking-brand"><WebBBrand /></div>
        {student.name && <h2>{student.name}</h2>}
        {subject && <p>วิชา {subject}</p>}
        {previewMode ? (
          <>
            {typeof previewScore === "number" && <div className="wb-ranking-score"><span>คะแนน</span><b>{previewScore.toFixed(1)}/100</b></div>}
            <p className="wb-ranking-place" role="status">ผลจาก Preview ไม่ถูกนำไปจัดอันดับ</p>
          </>
        ) : !result ? (
          <p className="wb-ranking-place" role="status">{resultMessage}</p>
        ) : (
          <>
            <div className="wb-ranking-score">
              <span>คะแนน</span>
              <b>{result.totalScore.toFixed(1)}/{result.maxScore}</b>
            </div>
            <div className="wb-ranking-place" role="status">
              {rank && !rank.suppressed ? (
                <>อันดับของคุณ <strong>{rank.rankPosition}</strong>/{rank.rankTotal}</>
              ) : rankMessage}
              <small>คำนวณจากผลล่าสุดของผู้เข้าสอบแต่ละคนในชุดและเวอร์ชันเดียวกัน</small>
            </div>
            <h3>กรองข้อมูลการจัดอันดับ</h3>
            <div className="wb-ranking-filters">
              <label htmlFor="wb-ranking-grade">ระดับชั้น
                <Select
                  inputId="wb-ranking-grade"
                  className="wb-ranking-select"
                  classNamePrefix="wb-select"
                  options={gradeOptions}
                  value={gradeOptions.find((option) => option.value === grade)}
                  onChange={(option) => setGrade(option?.value ?? "")}
                  isSearchable
                  styles={WEBB_SELECT_STYLES as never}
                />
              </label>
              <label htmlFor="wb-ranking-province">จังหวัด
                <Select
                  inputId="wb-ranking-province"
                  className="wb-ranking-select"
                  classNamePrefix="wb-select"
                  options={provinceOptions}
                  value={provinceOptions.find((option) => option.value === province)}
                  onChange={(option) => setProvince(option?.value ?? "")}
                  isSearchable
                  styles={WEBB_SELECT_STYLES as never}
                />
              </label>
              <label htmlFor="wb-ranking-period">ช่วงเวลา
                <Select
                  inputId="wb-ranking-period"
                  className="wb-ranking-select"
                  classNamePrefix="wb-select"
                  options={periodOptions}
                  value={periodOptions.find((option) => option.value === period)}
                  onChange={(option) => setPeriod(option?.value ?? "")}
                  isSearchable
                  styles={WEBB_SELECT_STYLES as never}
                />
              </label>
            </div>
            <div className="wb-ranking-qr-wrap">
              <QRCodeSVG value="https://studyunith.com/webb/register" size={96} level="M" title="QR สมัครสอบ" />
              <span>สแกน QR สมัครสอบเลย!</span>
            </div>
          </>
        )}
      </section>
    </div>
  );
}
