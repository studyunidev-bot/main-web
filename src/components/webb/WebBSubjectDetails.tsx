"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useState } from "react";
import { LuArrowLeft, LuArrowRight, LuAward, LuFileText, LuGraduationCap } from "react-icons/lu";
import { PublicShell, type PublicStudentSession } from "./PublicShell";
import WebBSelect from "./WebBSelect";
import { fetchPublicHomeCatalog, type PublicHomeFamily } from "./home-catalog-client";
import { SUBJECT_CATALOG_FAMILY_CODES } from "./catalog-family-list";

type SubjectKind = "tgat" | "a-level";
type PublicHomeSet = PublicHomeFamily["sets"][number];

function setLabel(name: string) {
  return name.includes("ชุด") ? name : `ข้อสอบชุด ${name}`;
}

function saleStatus(set: PublicHomeSet) {
  if (!set.saleOpen) return "ยังไม่เปิดขาย";
  return set.saleAvailable ? "" : "เปิดขายในระบบแล้ว แต่ยังไม่พร้อมให้สั่งซื้อ";
}

export default function WebBSubjectDetails({ kind }: { kind: SubjectKind }) {
  const isALevel = kind === "a-level";
  const tutorPhotoSize = isALevel ? 48 : 64;
  const TutorExperienceIcon = isALevel ? LuAward : LuFileText;
  const [family, setFamily] = useState<PublicHomeFamily | null>();
  const [catalogError, setCatalogError] = useState(false);
  const [examSetId, setExamSetId] = useState("");
  const [selected, setSelected] = useState<string[]>([]);
  const [studentSession, setStudentSession] = useState<PublicStudentSession>("loading");
  const currentSet = family?.sets.find((set) => set.id === examSetId);

  const setGroups = new Map<string, { name: string | null; sets: PublicHomeSet[] }>();
  for (const set of family?.sets ?? []) {
    const key = set.subjectId ?? "";
    let group = setGroups.get(key);
    if (!group) {
      group = { name: set.subjectName, sets: [] };
      setGroups.set(key, group);
    }
    group.sets.push(set);
  }

  useEffect(() => {
    let active = true;
    const params = new URLSearchParams(window.location.search);
    const requestedFamily = params.get("family") || (kind === "a-level" ? "ALEVEL" : "TGAT");
    void fetchPublicHomeCatalog(requestedFamily).then((result) => {
      if (!active) return;
      if (!result.ok) {
        setCatalogError(true);
        setFamily(null);
        return;
      }
      const currentFamily = result.data[0] ?? null;
      const requestedSet = currentFamily?.sets.find((set) => set.id === params.get("setId"))
        ?? currentFamily?.sets.find((set) => set.code === params.get("set") || set.name === params.get("set"))
        ?? currentFamily?.sets.find((set) => set.saleAvailable)
        ?? currentFamily?.sets[0];
      setExamSetId(requestedSet?.id ?? "");
      setFamily(currentFamily);
      setCatalogError(false);
    });
    return () => { active = false; };
  }, [kind]);

  function selectSet(set: PublicHomeSet) {
    if (set.id === examSetId) return;
    setExamSetId(set.id);
    setSelected([]);
    const url = new URL(window.location.href);
    url.searchParams.set("set", set.code);
    url.searchParams.set("setId", set.id);
    window.history.replaceState(null, "", url.toString());
  }

  function toggleSubject(subjectId: string) {
    setSelected((current) =>
      current.includes(subjectId) ? current.filter((id) => id !== subjectId) : [...current, subjectId],
    );
  }

  const purchaseParams = new URLSearchParams({ subject: kind });
  if (currentSet) {
    purchaseParams.set("set", currentSet.code);
    purchaseParams.set("setId", currentSet.id);
  }
  if (selected.length) purchaseParams.set("items", selected.join(","));
  const purchaseHref = `/webb/${studentSession === "student" ? "products" : "register"}?${purchaseParams}`;
  const purchaseDisabled = !currentSet?.saleAvailable || (isALevel && selected.length === 0)
    || studentSession === "loading" || studentSession === "unavailable";
  const priceLabel = currentSet?.saleAvailable && currentSet.price !== null
    ? `${currentSet.price.toLocaleString("th-TH")} บาท`
    : currentSet ? saleStatus(currentSet) || "ยังไม่มีข้อมูลราคา" : "—";

  function renderSetButton(set: PublicHomeSet) {
    return (
      <button key={set.id} type="button" className={currentSet?.id === set.id ? "is-active" : ""}
        aria-pressed={currentSet?.id === set.id}
        title={saleStatus(set) || undefined}
        onClick={() => selectSet(set)}>
        {setLabel(set.name)}
      </button>
    );
  }

  return (
    <PublicShell onStudentSessionChange={setStudentSession}>
      <main className="wb-subject-detail-page">
        <div className="wb-subject-detail-container">
          <Link className="wb-subject-back" href="/webb#subjects">
            <LuArrowLeft aria-hidden="true" />
            <span>ย้อนกลับ</span>
          </Link>
          <section className="wb-subject-detail-hero">
            {family && <>
              <h1>{[family.name, family.homeSubtitle].filter(Boolean).join(" ")}</h1>
              {family.description && <p>{family.description}</p>}
            </>}
            {family === undefined && <p role="status">กำลังโหลดข้อมูลคลังข้อสอบ…</p>}
            {catalogError && <p role="alert">โหลดข้อมูลวิชาไม่สำเร็จ กรุณาลองใหม่ภายหลัง</p>}
            {family === null && !catalogError && <p>ไม่พบข้อมูลวิชานี้</p>}
            {family && !family.sets.length && <p>ยังไม่มีชุดข้อสอบในหมวดนี้</p>}
          </section>

          {family && family.sets.length > 0 && <>
            <div className={`wb-exam-set-switcher${family.sets.some((set) => set.subjectId) ? " is-grouped" : ""}`} role="group" aria-label="เลือกชุดข้อสอบ">
              {Array.from(setGroups, ([key, group]) => group.name ? (
                <div className="wb-exam-subject-group" key={key} role="group" aria-label={group.name}>
                  <span>{group.name}</span>
                  <div>{group.sets.map(renderSetButton)}</div>
                </div>
              ) : group.sets.map(renderSetButton))}
            </div>
            <div className="wb-exam-set-mobile">
              <label htmlFor="webb-public-exam-set">เลือกชุดข้อสอบ</label>
              <WebBSelect
                inputId="webb-public-exam-set"
                value={examSetId}
                onChange={(id) => {
                  const nextSet = family.sets.find((set) => set.id === id);
                  if (nextSet) selectSet(nextSet);
                }}
                options={family.sets.map((set) => ({
                  value: set.id,
                  label: [
                    set.subjectName,
                    setLabel(set.name),
                    !set.saleAvailable ? (set.saleOpen ? "ยังสั่งซื้อไม่ได้" : "ยังไม่เปิดขาย") : "",
                  ].filter(Boolean).join(" · "),
                }))}
              />
            </div>
          </>}

          {currentSet && <>
            <section className={`wb-tutor-panel${isALevel ? "" : " is-tgat"}`}>
              <header>
                <h2>รายวิชา &amp; ผู้ออกข้อสอบ</h2>
                <span>{setLabel(currentSet.name)}{family && SUBJECT_CATALOG_FAMILY_CODES.includes(family.code.toUpperCase().replaceAll("-", "")) && currentSet.durationMinutes != null
                  ? ` · ${currentSet.durationMinutes} นาที` : ""}</span>
              </header>
              <div className={`wb-tutor-grid${isALevel ? " is-a-level" : ""}`}>
                {currentSet.parts.map((part) => {
                  const checked = selected.includes(part.id);
                  const tutor = part.tutor;
                  const image = tutor?.image;
                  const publicTutorImage = image?.startsWith("/api/webb/public-images/tutor/");
                  return (
                    <article
                      className={`wb-tutor-card${!image ? " wb-tutor-card-no-image" : ""}${isALevel ? " is-a-level" : ""}${checked ? " is-selected" : ""}`}
                      key={part.id}
                    >
                      {isALevel && (
                        <input
                          type="checkbox"
                          aria-label={`เลือก ${part.title}`}
                          checked={checked}
                          onChange={() => toggleSubject(part.id)}
                        />
                      )}
                      {image && <Image src={publicTutorImage ? `${image}&size=thumb` : image} alt={tutor?.tutor || part.title} width={tutorPhotoSize} height={tutorPhotoSize} unoptimized={publicTutorImage || image.startsWith("data:")} />}
                      <div className="wb-tutor-info">
                        <h3>{part.title}</h3>
                        {tutor?.tutor && <p>{tutor.tutor}</p>}
                        {(!isALevel || !tutor?.bullets.length) && (
                          <>
                            {tutor?.education && <span className="wb-tutor-meta">
                              <LuGraduationCap aria-hidden="true" />
                              <span>{tutor.education}</span>
                            </span>}
                            {tutor?.experience && <span className="wb-tutor-meta">
                              <TutorExperienceIcon aria-hidden="true" />
                              <span>{tutor.experience}</span>
                            </span>}
                          </>
                        )}
                        {!!tutor?.bullets.length && (
                          <ul className="wb-tutor-bullets">
                            {tutor.bullets.map((bullet, index) => (
                              <li key={index}>{bullet}</li>
                            ))}
                          </ul>
                        )}
                      </div>
                    </article>
                  );
                })}
              </div>
              {!currentSet.parts.length && <p>ชุดนี้ยังไม่มีพาร์ทข้อสอบ</p>}
            </section>

            <section className="wb-subject-purchase-bar">
              <div>
                <span>ราคา</span>
                <strong>{priceLabel}</strong>
                {studentSession === "unavailable" && <p role="alert">ตรวจสอบสถานะการเข้าสู่ระบบไม่สำเร็จ กรุณาโหลดหน้าใหม่</p>}
              </div>
              {purchaseDisabled ? (
                <button type="button" className="wb-pill-button wb-pill-disabled wb-subject-buy-btn" disabled>
                  <span>สมัครสอบ</span>
                  <LuArrowRight aria-hidden="true" />
                </button>
              ) : (
                <Link className="wb-pill-button wb-pill-yellow wb-subject-buy-btn" href={purchaseHref}>
                  <span>สมัครสอบ</span>
                  <LuArrowRight aria-hidden="true" />
                </Link>
              )}
            </section>
          </>}
        </div>
      </main>
    </PublicShell>
  );
}
