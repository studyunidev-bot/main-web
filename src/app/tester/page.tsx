import type { Metadata } from "next";
import Link from "next/link";
import { testerSections } from "./checklist";
import type { TesterCase } from "./checklist-types";
import styles from "./tester.module.css";

export const metadata: Metadata = {
  title: "เช็กลิสต์สำหรับ Tester · Study Unith",
  robots: { index: false, follow: false },
};

function CaseCard({ entry }: { entry: TesterCase }) {
  return (
    <article className={styles.card} id={entry.id} aria-labelledby={`${entry.id}-title`}>
      <div className={styles.caseHeader}>
        <div>
          <a href={`#${entry.id}`} className={styles.caseId} aria-label={`ลิงก์ไปยังเคส ${entry.id}`}>{entry.id}</a>
          <h3 id={`${entry.id}-title`}>{entry.title}</h3>
          <p className={styles.role}>{entry.role}</p>
        </div>
        <label className={styles.status}>
          <span>ผลการตรวจ</span>
          <select aria-label={`ผลการตรวจ ${entry.id}`} defaultValue="">
            <option value="">ยังไม่ตรวจ</option>
            <option value="pass">PASS</option>
            <option value="fail">FAIL</option>
            <option value="blocked">BLOCKED</option>
            <option value="skip">SKIP</option>
          </select>
        </label>
      </div>
      <ol className={styles.steps}>
        {entry.steps.map((step) => <li key={step}>{step}</li>)}
      </ol>
      <div className={styles.expected}>
        <h4>ผลที่ต้องได้</h4>
        <p>{entry.expected}</p>
      </div>
      {((entry.pages?.length ?? 0) > 0 || (entry.api?.length ?? 0) > 0) && (
        <details className={styles.references}>
          <summary>หน้าและ API ที่เกี่ยวข้อง</summary>
          {entry.pages && (
            <ul aria-label="หน้าที่เกี่ยวข้อง">
              {entry.pages.map((page) => (
                <li key={page}>
                  {page.includes("[") ? <code>{page}</code> : (
                    <Link href={page} target="_blank" rel="noopener noreferrer" prefetch={false}><code>{page}</code></Link>
                  )}
                </li>
              ))}
            </ul>
          )}
          {entry.api && (
            <ul aria-label="API ที่เกี่ยวข้อง">
              {entry.api.map((api) => <li key={api}><code>{api}</code></li>)}
            </ul>
          )}
        </details>
      )}
    </article>
  );
}

export default function TesterPage() {
  const caseCount = testerSections.reduce((total, section) => total + section.cases.length, 0);

  return (
    <main className={styles.page}>
      <div className={styles.wrap}>
        <header className={styles.hero}>
          <Link href="/" className={styles.brand} prefetch={false}>Study Unith</Link>
          <h1>เช็กลิสต์สำหรับ Tester</h1>
          <p>ตรวจระบบกลาง, Web A และ Web B ตามขั้นตอนและผลที่คาดหวัง ใช้บัญชีแยกตามบทบาทและตรวจบนข้อมูลจริงของรอบทดสอบ</p>
          <p className={styles.count}>{caseCount} เคส · {testerSections.length} หมวด</p>
        </header>

        <div className={styles.layout}>
          <nav className={styles.navigation} aria-label="หมวดการทดสอบ">
            <h2>หมวดการทดสอบ</h2>
            <a href="#setup">ก่อนเริ่ม</a>
            {testerSections.map((section) => (
              <a key={section.id} href={`#${section.id}`}>
                <span>{section.title}</span>
                <span className={styles.navCount}>{section.cases.length}</span>
              </a>
            ))}
            <a href="#report">ส่งผลและปิดรอบ</a>
          </nav>

          <div className={styles.content}>
            <section className={styles.panel} id="setup" aria-labelledby="setup-title">
              <h2 id="setup-title">ก่อนเริ่ม</h2>
              <ol className={styles.steps}>
                <li>จด revision/build, URL, environment, PostgreSQL database/schema และ storage ของรอบ ตรวจว่าแอปกับเครื่องมือ readback ชี้เป้าหมายเดียวกัน ใช้ฐานและไฟล์ Development/UAT ที่ได้รับอนุญาตสำหรับเคสที่เขียน</li>
                <li>เตรียมบัญชีทดสอบตามบทบาท รวม Student A/B, Guest A/B ที่แยก browser context และ Author/Reviewer/Publisher เตรียมชุด PDF หลายพาร์ท, Structured, V1/V2, ไฟล์ A/B และคำตอบที่คำนวณคะแนนได้</li>
                <li>แตกแต่ละเคสเป็นหนึ่งแถวต่อ action, ฟิลด์, ไฟล์ หรือเงื่อนไขที่ให้ผลต่างกัน ทวนค่าก่อน/หลัง Browser → API → PostgreSQL/ไฟล์ → reload และเปิดจากอีก session สำหรับเคสเขียนที่เกี่ยวข้อง</li>
                <li>งานสิทธิ์ การเงิน และข้าม Admin/Student ให้รันทั้งเส้นทาง รวม validation, กดซ้ำ, conflict, โหลดล้มเหลว และสิทธิ์อีกบัญชี ใช้ Production build ที่ชี้ UAT สำหรับรอบส่งมอบ</li>
              </ol>
              <h3>เส้นทางที่ต้องตรวจต่อเนื่อง</h3>
              <ul className={styles.steps}>
                <li>Web A <a href="#A-05">นำเข้า</a> → <a href="#A-01">เปิดใบสมัคร</a> → <a href="#A-06">เช็กอิน</a> หรือ <a href="#A-07">สละสิทธิ์และปิดคำขอ</a></li>
                <li>สอบจริง <a href="#ADM-08">เผยแพร่</a> → <a href="#B-07">ซื้อ</a> → <a href="#B-10">ทำข้อสอบ</a> → <a href="#ADM-15">ตรวจผล</a> → <a href="#B-16">เปิดเฉลย</a> → <a href="#ADM-14">ทวนการให้สอบใหม่</a></li>
                <li>ทดลองสอบ <a href="#ADM-09">ตั้งชุดและ Preview</a> → <a href="#B-12">Guest A เริ่มทำ</a> → Admin แก้ Version → Guest A เปิดรอบเดิมและ Guest B เปิดรอบใหม่ → <a href="#B-13">ตรวจไฟล์ทั้งสามโหมด</a></li>
              </ul>
            </section>

            {testerSections.map((section) => (
              <section className={styles.group} key={section.id} id={section.id} aria-labelledby={`${section.id}-title`}>
                <h2 id={`${section.id}-title`}>{section.title}</h2>
                {section.cases.map((entry) => <CaseCard key={entry.id} entry={entry} />)}
              </section>
            ))}

            <section className={styles.panel} id="report" aria-labelledby="report-title">
              <h2 id="report-title">ส่งผลและปิดรอบ</h2>
              <dl className={styles.outcomes}>
                <div><dt>PASS</dt><dd>ผลและหลักฐานครบทุกเงื่อนไขของแถวนั้น</dd></div>
                <div><dt>FAIL</dt><dd>ค่าจริงต่างจากที่คาด พร้อมขั้นตอนทำซ้ำและหลักฐาน</dd></div>
                <div><dt>BLOCKED</dt><dd>ระบุเงื่อนไขที่ยังขาด เช่น role, fixture, DB, storage หรือ provider</dd></div>
                <div><dt>SKIP</dt><dd>ระบุสาเหตุที่ไม่ได้รันและขอบเขตที่ยังขาดหลักฐาน</dd></div>
              </dl>
              <p>ผลที่เลือกบนหน้านี้ใช้จดระหว่างตรวจ ให้เก็บผลลงรายงานรอบทดสอบก่อนออกจากหน้า</p>
              <p>รายงานแต่ละแถวใช้ Case ID · action/ฟิลด์ · revision/สภาพแวดล้อม/role · ค่าก่อน/คาด/จริง · method/status/ID · หลักฐาน Browser/API/DB/ไฟล์/reload · สถานะและผลกระทบ ปกปิดข้อมูลส่วนตัวและค่าลับ แล้วคืนเฉพาะ fixture และการตั้งค่าที่อนุมัติไว้</p>
              <p>ปิดรอบเมื่อทุกเคสที่อยู่ในขอบเขตมีหลักฐานตามจริง เคสจำเป็นที่ FAIL, BLOCKED หรือ SKIP ต้องปิดและทดสอบซ้ำก่อนรับรองขอบเขตนั้น</p>
            </section>
          </div>
        </div>
      </div>
    </main>
  );
}
