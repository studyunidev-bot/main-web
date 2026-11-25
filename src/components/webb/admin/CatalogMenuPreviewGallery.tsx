"use client";

import Image from "next/image";
import type { Dispatch, SetStateAction } from "react";
import { managementImageGroups } from "./catalog-fixtures";
import type { ImagePreview } from "./catalog-view-model";

export default function CatalogMenuPreviewGallery({
  setImagePreview,
}: {
  setImagePreview: Dispatch<SetStateAction<ImagePreview | null>>;
}) {
  return (
    <section
      aria-label="ตัวอย่างรูปแบบการเลือกข้อสอบ"
      className="space-y-3"
    >
      <div>
        <h2 className="text-lg font-extrabold">
          ภาพจำลองเส้นทางและเมนูหลังบ้าน
        </h2>
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        {(() => {
          const preview = {
            src: "/images/webb/exam-flow-both-types.webp",
            alt: "ตัวอย่างเส้นทางเลือกข้อสอบของนักเรียน A เปรียบเทียบ TGAT แบบประเภทสอบ ชุด พาร์ทและแพ็กเกต กับ TPAT แบบประเภทสอบ วิชาย่อย ชุดและแพ็กเกต",
            width: 1600,
            height: 1000,
          };
          return (
            <button
              type="button"
              onClick={() => setImagePreview(preview)}
              aria-label={`ขยายภาพ: ${preview.alt}`}
              title="กดเพื่อดูภาพขนาดใหญ่"
              className="block w-full cursor-zoom-in rounded-2xl text-left focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-indigo-300"
            >
              <Image
                {...preview}
                sizes="100vw"
                className="h-auto w-full rounded-2xl border border-slate-200 shadow-sm transition-shadow hover:shadow-lg"
              />
            </button>
          );
        })()}
      </div>
      <div className="space-y-8 pt-3">
        {managementImageGroups.map((group) => (
          <section
            key={group.id}
            aria-label={`ตัวอย่างเมนู ${group.title}`}
            className="space-y-3"
          >
            <div>
              <h3 className="text-lg font-extrabold">
                ตัวอย่างหน้าที่ของแต่ละเมนู · {group.title}
              </h3>
              <p className="mt-1 text-sm text-slate-500">
                แต่ละภาพอธิบายว่างานนี้ใช้ทำอะไร ·
                ข้อมูลนักเรียนและสถานะเป็นข้อมูลจำลองสำหรับนำเสนอ ·
                กดภาพเพื่อดูรายละเอียด
              </p>
            </div>
            <div className="grid gap-4 lg:grid-cols-2">
              {group.examples.filter(([id]) => id !== "solutions").map(([id, label, purpose, sample]) => {
                const preview = {
                  src: `/images/webb/exam-menu-${group.id}-${id}.webp`,
                  alt: `${group.title} · ${label} ใช้สำหรับ${purpose} ตัวอย่าง: ${sample}`,
                  width: 1600,
                  height: 1000,
                };
                return (
                  <figure key={id} className="space-y-2">
                    <button
                      type="button"
                      onClick={() => setImagePreview(preview)}
                      aria-label={`ขยายภาพ: ${preview.alt}`}
                      title="กดเพื่อดูภาพขนาดใหญ่"
                      className="block w-full cursor-zoom-in rounded-2xl text-left focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-indigo-300"
                    >
                      <Image
                        {...preview}
                        sizes="(max-width: 1024px) 100vw, 50vw"
                        className="h-auto w-full rounded-2xl border border-slate-200 shadow-sm transition-shadow hover:shadow-lg"
                      />
                    </button>
                    <figcaption>
                      <b className="text-sm">{label}</b>
                      <p className="mt-0.5 text-xs leading-5 text-slate-500">
                        {purpose} · ตัวอย่างภาพ: {sample} ·
                        ข้อมูลประกอบเพื่อการนำเสนอ
                      </p>
                    </figcaption>
                  </figure>
                );
              })}
            </div>
          </section>
        ))}
      </div>
    </section>
  );
}

