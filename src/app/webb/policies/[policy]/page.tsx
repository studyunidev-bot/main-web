import Link from "next/link";
import { notFound } from "next/navigation";
import { LuDownload } from "react-icons/lu";
import { PublicShell } from "@/components/webb/PublicShell";
import { policyPages } from "./policy-data";

export function generateStaticParams() {
  return Object.keys(policyPages).map((policy) => ({ policy }));
}

export async function generateMetadata({ params }: { params: Promise<{ policy: string }> }) {
  const { policy } = await params;
  const page = policyPages[policy as keyof typeof policyPages];
  return { title: page ? `${page.title} · Study Unith` : "ไม่พบหน้า · Study Unith" };
}

export default async function PolicyPage({ params }: { params: Promise<{ policy: string }> }) {
  const { policy } = await params;
  const page = policyPages[policy as keyof typeof policyPages];
  if (!page) notFound();

  return (
    <PublicShell>
      <main className="webb-inner-page wb-policy-page">
        <div className="wb-container">
          <header className="webb-page-head">
            <div>
              <span className="webb-kicker">STUDY UNITH · ข้อมูลการใช้บริการ</span>
              <h1>{page.title}</h1>
              {page.effectiveDate && <p>{page.effectiveDate}</p>}
              {(Array.isArray(page.intro) ? page.intro : [page.intro]).filter(Boolean).map((paragraph) => <p key={paragraph}>{paragraph}</p>)}
              {page.pdfUrl && (
                <div style={{ marginTop: "1rem" }}>
                  <a
                    href={page.pdfUrl}
                    target="_blank"
                    rel="noreferrer"
                    download
                    style={{
                      display: "inline-flex",
                      alignItems: "center",
                      gap: "0.5rem",
                      padding: "0.55rem 1.1rem",
                      background: "#ffed99",
                      color: "#473b00",
                      borderRadius: "8px",
                      fontWeight: 600,
                      textDecoration: "none",
                      fontSize: "0.9rem",
                    }}
                  >
                    <LuDownload aria-hidden="true" />
                    ดาวน์โหลดเอกสารฉบับเต็ม (PDF)
                  </a>
                </div>
              )}
            </div>
          </header>

          <article className="wb-policy-content">
            {page.sections.map((section) => (
              <section key={section.heading}>
                {section.heading && <h2>{section.heading}</h2>}
                {section.paragraphs.map((paragraph) => <p key={paragraph}>{paragraph}</p>)}
                {section.bullets && <ul>{section.bullets.map((item) => <li key={item}>{item}</li>)}</ul>}
                {section.orderedList && (
                  <ol className={section.orderedListStyle === "parenthesized" ? "wb-policy-list-parenthesized" : undefined}>
                    {section.orderedList.map((item) => <li key={item}>{item}</li>)}
                  </ol>
                )}
                {section.table && (
                  <div className="wb-policy-table-wrap">
                    <table className="wb-policy-table">
                      <thead><tr>{section.table.headers.map((header) => <th key={header} scope="col">{header}</th>)}</tr></thead>
                      <tbody>{section.table.rows.map((row) => (
                        <tr key={row[0]}>{row.map((cell, index) => index === 0
                          ? <th key={index} scope="row">{cell}</th>
                          : <td key={index}>{cell}</td>)}</tr>
                      ))}</tbody>
                    </table>
                  </div>
                )}
              </section>
            ))}
            {page.updatedAt && <p className="wb-policy-updated">ปรับปรุงล่าสุด {page.updatedAt}</p>}
          </article>
        </div>
      </main>
    </PublicShell>
  );
}
