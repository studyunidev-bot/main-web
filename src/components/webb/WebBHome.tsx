"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { PublicShell, usePublicSiteLogo, type PublicStudentSession } from "./PublicShell";
import { WebBImage } from "./WebBImage";
import { fetchPublicWebBHomeSettings } from "./homepage-settings-client";
import { emptyWebBHomeSettings } from "./webb-home-settings-contract";
import { fetchPublicHomeCatalog, type PublicHomeFamily } from "./home-catalog-client";
import { selectMainExamFamilies } from "./catalog-family-list";

const guide = [
  {
    icon: "✍️",
    title: "การเตรียมตัวก่อนสอบ",
    detail:
      "แนะนำให้ใช้คอมพิวเตอร์ แล็ปท็อป หรือแท็บเล็ตตรวจสอบแบตเตอรี่และการเชื่อมต่ออินเทอร์เน็ตให้เสถียร",
  },
  {
    icon: "⏰",
    title: "ระหว่างการสอบ",
    detail:
      "เวลาเริ่มนับถอยหลังทันทีที่กด “เริ่มทำข้อสอบ” ระบบบันทึกคำตอบอัตโนมัติ (Auto-save) หากหลุดสามารถล็อกอินกลับมาทำต่อได้",
  },
  {
    icon: "✅",
    title: "การส่งข้อสอบ",
    detail:
      "ทบทวนคำตอบอีกครั้งก่อนกด “ส่งข้อสอบ” หากหมดเวลาแต่ยังไม่กดส่ง ระบบจะส่งและบันทึกคำตอบล่าสุดให้โดยอัตโนมัติ",
  },
  {
    icon: "⁉️",
    title: "กรณีพบปัญหา",
    detail:
      "หากระบบมีปัญหา ถ่ายภาพหน้าจอหรือวิดีโอพร้อมเวลาที่เกิดเหตุ ระบุชื่อและอีเมล แจ้งแอดมินทันที",
  },
];

const steps = [
  { icon: "☝️", title: "สมัครสอบ", detail: "สร้างบัญชีและรหัสผ่าน" },
  {
    icon: "📄",
    title: "กรอกข้อมูลผู้สมัคร",
    detail: "กรอกข้อมูลเพื่อสมัครสอบ",
  },
  {
    icon: "☷",
    title: "เลือกวิชาสอบ",
    detail: "สมัครสอบได้ตั้งแต่ 1 วิชาขึ้นไป",
  },
  { icon: "▦", title: "ชำระเงินจำลอง (Demo)", detail: "ทดลองชำระเงินโดยไม่มีการตัดเงินจริง" },
  { icon: "✓", title: "สำเร็จ", detail: "พร้อมลุย ทำข้อสอบ" },
];

const conditions = [
  {
    icon: "♟",
    title: "การสมัครสอบ",
    detail:
      "ผู้สมัครต้องตรวจสอบรายวิชา แพ็กเกจ และสิทธิ์การใช้งานให้ถูกต้องก่อนชำระเงิน เมื่อชำระเงินสำเร็จถือว่าการสมัครเสร็จสมบูรณ์ สิทธิ์สอบเป็นสิทธิ์ส่วนบุคคล ไม่สามารถโอน ยกเลิก หรือขอคืนเงินได้ทุกกรณี",
  },
  {
    icon: "✍️",
    title: "การเข้าสอบ",
    detail:
      "หากเกิดปัญหาทางเทคนิคจากฝั่งระบบ/แพลตฟอร์ม เช่น ระบบล่ม ข้อสอบไม่สมบูรณ์ ระบบจับเวลาผิดพลาด บริษัทจะพิจารณาให้สิทธิ์สอบใหม่ตามหลักเกณฑ์ที่ระบุ",
  },
  {
    icon: "⁉️",
    title: "ปัญหาจากอุปกรณ์ผู้สอบ",
    detail:
      "กรณีปัญหาจากอุปกรณ์หรืออินเทอร์เน็ตของผู้สอบเอง ระบบมี Auto-Save ให้กลับเข้ามาทำต่อได้ แต่เวลาสอบจะยังคงเดินต่อเนื่อง ไม่สามารถขอชดเชยเวลาหรือคืนเงินได้",
  },
];

function HeroBrand() {
  const logo = usePublicSiteLogo();
  return (
    <div className="wb-hero-lockup">
      {logo ? (
        <WebBImage src={logo} alt="โลโก้ StudyUnith" className="wb-hero-uploaded-logo" />
      ) : (
        <>
          <span className="wb-hero-brand-mark" aria-hidden="true">
            <i />
            <i />
            <i />
          </span>
          <div>
            <strong>TCAS 70</strong>
            <b>MOCK EXAM</b>
          </div>
        </>
      )}
    </div>
  );
}

function MatrixPreview({ imageSrc }: { imageSrc: string }) {
  if (!imageSrc) return null;
  return (
    <section
      className="wb-matrix-section wb-container my-12"
      aria-label="เรียนต่อมหาลัย TCAS 70 MOCK Exam"
    >
      <div className="w-full overflow-hidden rounded-[24px] sm:rounded-[30px] border border-slate-200/60 shadow-sm">
        <WebBImage priority={false} unoptimized={imageSrc.startsWith("/api/webb/public-images/home/")}
          className="w-full h-auto block object-cover"
          src={imageSrc}
          alt="เรียนต่อมหาลัย TCAS 70 MOCK Exam"
        />
      </div>
    </section>
  );
}

export default function WebBHome() {
  const [studentSession, setStudentSession] = useState<PublicStudentSession>("loading");
  const signedIn = studentSession === "student";
  const [liveFamilies, setLiveFamilies] = useState<PublicHomeFamily[]>([]);
  const [catalogError, setCatalogError] = useState(false);
  const [catalogLoading, setCatalogLoading] = useState(true);
  const [settingsResult, setSettingsResult] = useState<Awaited<ReturnType<typeof fetchPublicWebBHomeSettings>>>();
  const homeSettings = settingsResult ?? emptyWebBHomeSettings;

  const subjects = selectMainExamFamilies(liveFamilies).map((family) => ({
    id: family.id,
    code: family.name,
    name: family.homeSubtitle,
    coverImage: family.homeCoverImage,
    saleAvailable: family.saleAvailable,
    href: `/webb/${family.code.toLowerCase().replace(/[^a-z0-9]/g, "").includes("alevel") ? "a-level" : "tgat"}?family=${encodeURIComponent(family.code)}`,
  }));

  useEffect(() => {
    let active = true;
    void fetchPublicWebBHomeSettings().then((settings) => {
      if (active) setSettingsResult(settings);
    });
    return () => { active = false; };
  }, []);

  useEffect(() => {
    let active = true;
    void fetchPublicHomeCatalog(undefined, { includeTutors: false }).then((result) => {
      if (!active) return;
      setCatalogError(!result.ok);
      setLiveFamilies(result.ok ? result.data : []);
      setCatalogLoading(false);
    });
    return () => { active = false; };
  }, []);

  return (
    <PublicShell onStudentSessionChange={setStudentSession}>
      <main className="wb-home">
        <section className="wb-hero wb-container">
          <div className="wb-hero-intro">
            <span className="wb-eyebrow">TCAS 70 · MOCK EXAM</span>
            <HeroBrand />
            <h1>เพิ่มความมั่นใจ ก่อนสอบจริง!</h1>
            <p>
              ข้อสอบใหม่ อัปเดตจากข้อสอบปีล่าสุด
              ออกข้อสอบโดยติวเตอร์ผู้เชี่ยวชาญ
            </p>
            <div className="wb-hero-actions">
              <Link className="wb-pill-button wb-pill-outline" href={signedIn ? "/webb/student?view=exam" : "/webb/login"}>
                เข้าสอบ
              </Link>
              <Link className="wb-pill-button wb-pill-yellow" href={signedIn ? "/webb/products" : "/webb/register"}>
                สมัคร
              </Link>
            </div>
          </div>
          <figure className="wb-hero-photo">
            {homeSettings.confidenceCover && <WebBImage
              priority
              className="wb-image"
              src={homeSettings.confidenceCover}
              alt="ภาพตัวอย่างนักเรียนเตรียมสอบ"
            />}
          </figure>
          <div className="wb-hero-stats">
            <div>
              <strong>Online</strong>
              <span>เข้าสอบได้ทุกเมื่อ</span>
            </div>
            <div>
              <strong>ข้อสอบใหม่</strong>
              <span>ไม่ซ้ำกับสนามสอบ</span>
            </div>
          </div>
        </section>
        <section className="wb-trial wb-container">
          <div className="wb-trial-photo">
            {homeSettings.freeTrialCover && <WebBImage priority={false} unoptimized={homeSettings.freeTrialCover.startsWith("/api/webb/public-images/home/")} className="wb-image" src={homeSettings.freeTrialCover} alt="ภาพตัวอย่างบรรยากาศทำข้อสอบ" />}
          </div>
          <div className="wb-trial-copy">
            <h2>ทดลองระบบสอบฟรี</h2>
            <p>
              ลองสัมผัสหน้าจอทำข้อสอบ ระบบจับเวลา
              และกระดาษคำตอบเสมือนจริงก่อนสมัครสอบจริง
            </p>
            <Link
              className="wb-pill-button wb-pill-yellow "
              href="/webb/rules?type=trial&back=home"
            >
              ทดลองระบบสอบ
            </Link>
          </div>
        </section>
        <section className="wb-why wb-container" id="why">
          <h2>ทำไมต้องสอบกับเรา?</h2>
          {settingsResult === undefined && <p role="status">กำลังโหลดข้อมูลหน้าแรก…</p>}
          {settingsResult === null && <p role="alert">โหลดข้อมูลหน้าแรกไม่สำเร็จ กรุณาลองใหม่ภายหลัง</p>}
          {settingsResult && !homeSettings.benefits.length && <p>ยังไม่มีข้อมูลจุดเด่นของระบบสอบ</p>}
          <div className="wb-benefit-grid">
            {homeSettings.benefits.map((benefit) => (
              <article className="wb-benefit-card" key={benefit.id}>
                <div className="wb-benefit-image">
                  <WebBImage priority={false}
                    className="wb-image"
                    src={benefit.image}
                    alt="ภาพตัวอย่างจุดเด่นระบบสอบ"
                  />
                </div>
                <h3>{benefit.title}</h3>
                <p>{benefit.detail}</p>
              </article>
            ))}
          </div>
        </section>
        <section className="wb-subjects wb-container" id="subjects">
          <h2>เลือกวิชาที่ใช่ แล้วเริ่มติวได้เลย</h2>
          <p className="wb-section-lead">
            เลือกวิชาและดูชุดข้อสอบกับแพ็กเกตทั้งหมดจากคลังข้อสอบ
          </p>
          <div className="wb-subject-grid">
            {subjects.map((subject) => (
              <article className="wb-subject-card" key={subject.id}>
                <div className="wb-subject-image">
                  {subject.coverImage && <WebBImage priority={false}
                    className="wb-image"
                    src={subject.coverImage}
                    alt={`ภาพตัวอย่าง ${subject.code}`}
                  />}
                </div>
                <h3 className="flex justify-center">
                  {subject.code}
                  <span>{subject.name}</span>
                </h3>
                {subject.saleAvailable ? (
                  <Link
                    className="wb-pill-button wb-pill-yellow"
                    href={subject.href}
                  >
                    ดูรายละเอียด
                  </Link>
                ) : (
                  <button
                    type="button"
                    className="wb-pill-button wb-pill-disabled"
                    disabled
                    aria-label={`ดูรายละเอียด ${subject.code} (ยังไม่เปิดขาย)`}
                  >
                    ดูรายละเอียด
                  </button>
                )}
              </article>
            ))}
          </div>
          {catalogError && <p role="alert">โหลดข้อมูลวิชาไม่สำเร็จ กรุณาลองใหม่ภายหลัง</p>}
          {catalogLoading && <p role="status">กำลังโหลดคลังข้อสอบ…</p>}
          {!catalogLoading && !catalogError && subjects.length === 0 && <p>ยังไม่มีข้อมูลวิชาที่เปิดเผย</p>}
        </section>
        <MatrixPreview imageSrc={homeSettings.tcasMockCover} />
        <section className="wb-guide wb-container" id="guide">
          <h2>คู่มือการสอบ</h2>
          <div className="wb-guide-grid">
            {guide.map((item, index) => (
              <div className="wb-guide-item" key={item.title}>
                <span className="wb-guide-number">0{index + 1}</span>
                <article className="wb-guide-card">
                  <span className={`wb-guide-icon wb-guide-icon-${index}`}>
                    {item.icon}
                  </span>
                  <div>
                    <h3>{item.title}</h3>
                    <p>{item.detail}</p>
                  </div>
                </article>
              </div>
            ))}
          </div>
        </section>
        <section className="wb-steps" id="steps">
          <div className="wb-container">
            <h2>ขั้นตอนการสมัคร</h2>
            <p className="wb-section-lead">สมัครง่าย ใช้เวลาไม่เกิน 5 นาที</p>
            <div className="wb-step-list">
              {steps.map((step, index) => (
                <div className="wb-step-pair" key={step.title}>
                  <article className="wb-step-card">
                    <span className="wb-step-icon">{step.icon}</span>
                    <h3>{step.title}</h3>
                    <p>{step.detail}</p>
                  </article>
                  {index < steps.length - 1 && (
                    <span className="wb-step-arrow">→</span>
                  )}
                </div>
              ))}
            </div>
          </div>
        </section>
        <section className="wb-conditions wb-container">
          <h2>เงื่อนไข</h2>
          <div className="wb-condition-grid">
            {conditions.map((condition) => (
              <article className="wb-condition-card" key={condition.title}>
                <div className="wb-condition-card-title">
                  <span className="wb-condition-icon">{condition.icon}</span>
                  <strong>{condition.title}</strong>
                </div>
                <p>{condition.detail}</p>
              </article>
            ))}
          </div>
        </section>
        <section className="wb-final-cta wb-container">
          <h2>พร้อมพิชิตคะแนนหรือยัง? 🚀</h2>
          <p>
            สมัครวันนี้ เริ่มสอบได้ทันที ไม่ต้องรอรอบ
            เพิ่มความมั่นใจก่อนสนามจริง
          </p>
          <Link
            className="wb-pill-button wb-pill-yellow "
            href="/webb/rules?type=trial&back=home"
          >
            ทดลองระบบสอบ
          </Link>
        </section>
      </main>
    </PublicShell>
  );
}
