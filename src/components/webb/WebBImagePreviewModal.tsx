"use client";

import Image from "next/image";
import type { Dispatch, SetStateAction } from "react";
import { createPortal } from "react-dom";
import { LuX } from "react-icons/lu";
import type { ImagePreview } from "./admin/catalog-view-model";

type WebBImagePreviewModalModel = {
  imagePreview: ImagePreview | null;
  portalTarget: HTMLElement | null;
  setImagePreview: Dispatch<SetStateAction<ImagePreview | null>>;
};

export default function WebBImagePreviewModal({ model }: { model: WebBImagePreviewModalModel }) {
  const { imagePreview, portalTarget, setImagePreview } = model;
  return <>
{imagePreview &&
        portalTarget &&
        createPortal(
          <div
            className="fixed inset-0 z-[9999] h-screen w-screen overflow-hidden bg-slate-950/95 [height:100dvh]"
            onMouseDown={(event) => {
              if (event.target === event.currentTarget) setImagePreview(null);
            }}
          >
            <section
              role="dialog"
              aria-modal="true"
              aria-label="ภาพตัวอย่างขนาดเต็มจอ"
              className="relative h-full w-full"
            >
              <button
                type="button"
                autoFocus
                onClick={() => setImagePreview(null)}
                aria-label="ปิดภาพขนาดใหญ่"
                title="ปิดภาพ"
                className="absolute right-3 top-3 z-10 inline-flex items-center gap-2 rounded-xl border border-white/30 bg-slate-950/75 px-4 py-2.5 text-sm font-semibold text-white shadow-lg backdrop-blur hover:bg-slate-800 sm:right-5 sm:top-5"
              >
                ปิด <LuX aria-hidden="true" className="size-4" />
              </button>
              <Image
                src={imagePreview.src}
                alt={imagePreview.alt}
                fill
                sizes="100vw"
                quality={100}
                priority
                className="object-contain p-1 sm:p-3"
              />
            </section>
          </div>,
          portalTarget,
        )}
</>;
}
