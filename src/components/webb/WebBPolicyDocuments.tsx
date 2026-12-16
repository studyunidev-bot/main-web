"use client";

import { useLayoutEffect } from "react";
import { useEffect, useRef, useState, type UIEvent } from "react";

type PdfDocument = import("pdfjs-dist").PDFDocumentProxy;
type PdfPage = import("pdfjs-dist").PDFPageProxy;
type PolicyPage = { key: string; title: string; pageNumber: number; page: PdfPage; cropBox: number[] };

const documents = [
  // Crop boxes follow the visible text bounds in each byte-identical source PDF copy.
  {
    id: "privacy", title: "ประกาศความเป็นส่วนตัว", src: "/policies/privacy-notice.pdf",
    cropBoxes: [[68, 77.2, 525.4, 773.8], [68, 93.3, 527.6, 773.9], [68, 104.5, 527.6, 773.9], [68, 159.5, 526.1, 773.9], [68, 92.3, 526.4, 773.8], [68, 113.7, 529.7, 773.9], [68, 575.4, 521.7, 774.6]],
  },
  {
    id: "terms", title: "ข้อกำหนดและเงื่อนไขการใช้งาน", src: "/policies/term-and-condition.pdf",
    cropBoxes: [[68, 99.7, 528.9, 796.1], [68, 83.4, 529.7, 796.2], [68, 83.6, 527.5, 796.2], [68, 65.4, 527, 796.2], [68, 99.3, 524.9, 796.2], [68, 231.3, 529.8, 796.2]],
  },
  {
    id: "refund", title: "นโยบายการยกเลิกคำสั่งซื้อและการคืนเงิน", src: "/policies/cancellation-and-refund.pdf",
    cropBoxes: [[68, 614, 526.6, 773.8]],
  },
] as const;

export default function WebBPolicyDocuments({
  onReady,
  onScroll,
}: {
  onReady: () => void;
  onScroll: (event: UIEvent<HTMLDivElement>) => void;
}) {
  const scrollRef = useRef<HTMLDivElement>(null);
  const canvasRefs = useRef<Array<HTMLCanvasElement | null>>([]);
  const onReadyRef = useRef(onReady);
  const [pages, setPages] = useState<PolicyPage[]>([]);
  const [viewerWidth, setViewerWidth] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);

  useLayoutEffect(() => { onReadyRef.current = onReady; }, [onReady]);

  useEffect(() => {
    const viewer = scrollRef.current;
    if (!viewer) return;
    const observer = new ResizeObserver(([entry]) => setViewerWidth(entry.contentRect.width));
    observer.observe(viewer);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    let cancelled = false;
    const loadingTasks: Array<{ destroy: () => Promise<void> }> = [];

    async function loadDocuments() {
      try {
        const pdfjs = await import("pdfjs-dist/build/pdf.mjs");
        pdfjs.GlobalWorkerOptions.workerSrc = `/api/webb/pdf-worker?v=${encodeURIComponent(pdfjs.version)}`;
        const loadedPages: PolicyPage[] = [];
        for (const document of documents) {
          const response = await fetch(document.src, { credentials: "same-origin", cache: "force-cache" });
          if (!response.ok) throw new Error(`Unable to load ${document.src}`);
          const task = pdfjs.getDocument({ data: await response.arrayBuffer() });
          loadingTasks.push(task);
          const pdf = await task.promise;
          for (let pageNumber = 1; pageNumber <= pdf.numPages; pageNumber += 1) {
            if (cancelled) return;
            loadedPages.push({
              key: `${document.id}:${pageNumber}`,
              title: document.title,
              pageNumber,
              page: await pdf.getPage(pageNumber),
              cropBox: [...document.cropBoxes[pageNumber - 1]],
            });
          }
        }
        if (!cancelled) {
          setPages(loadedPages);
          setLoading(false);
        }
      } catch {
        if (!cancelled) {
          setError(true);
          setLoading(false);
        }
      }
    }

    void loadDocuments();
    return () => {
      cancelled = true;
      loadingTasks.forEach((task) => { void task.destroy(); });
    };
  }, []);

  useEffect(() => {
    if (!pages.length || !viewerWidth) return;
    let cancelled = false;
    const renderTasks: Array<{ cancel: () => void }> = [];
    const renderPages = async () => {
      const pixelRatio = Math.min(window.devicePixelRatio || 1, 2);
      for (let index = 0; index < pages.length; index += 1) {
        if (cancelled) return;
        const canvas = canvasRefs.current[index];
        const context = canvas?.getContext("2d", { alpha: false });
        if (!canvas || !context) throw new Error("Unable to render policy PDF page");
        const cropBox = pages[index].cropBox;
        const cropWidth = cropBox[2] - cropBox[0];
        const cropHeight = cropBox[3] - cropBox[1];
        const scale = Math.max(0.1, viewerWidth / cropWidth);
        const viewport = pages[index].page.getViewport({ scale });
        const upperLeft = viewport.convertToViewportPoint(cropBox[0], cropBox[3]);
        const lowerRight = viewport.convertToViewportPoint(cropBox[2], cropBox[1]);
        const sourceX = Math.min(upperLeft[0], lowerRight[0]) * pixelRatio;
        const sourceY = Math.min(upperLeft[1], lowerRight[1]) * pixelRatio;
        const sourceWidth = Math.abs(lowerRight[0] - upperLeft[0]) * pixelRatio;
        const sourceHeight = Math.abs(lowerRight[1] - upperLeft[1]) * pixelRatio;
        const renderCanvas = document.createElement("canvas");
        const renderContext = renderCanvas.getContext("2d", { alpha: false });
        if (!renderContext) throw new Error("Unable to render policy PDF page");
        renderCanvas.width = Math.ceil(viewport.width * pixelRatio);
        renderCanvas.height = Math.ceil(viewport.height * pixelRatio);
        canvas.width = Math.ceil(cropWidth * scale * pixelRatio);
        canvas.height = Math.ceil(cropHeight * scale * pixelRatio);
        canvas.style.width = `${cropWidth * scale}px`;
        canvas.style.height = `${cropHeight * scale}px`;
        const task = pages[index].page.render({
          canvas: renderCanvas,
          canvasContext: renderContext,
          viewport,
          transform: pixelRatio === 1 ? undefined : [pixelRatio, 0, 0, pixelRatio, 0, 0],
        });
        renderTasks.push(task);
        await task.promise;
        if (cancelled) return;
        context.drawImage(
          renderCanvas,
          sourceX, sourceY, sourceWidth, sourceHeight,
          0, 0, canvas.width, canvas.height,
        );
      }
      if (!cancelled) {
        scrollRef.current?.scrollTo({ top: 0 });
        onReadyRef.current();
      }
    };

    void renderPages().catch(() => {
      if (!cancelled) setError(true);
    });
    return () => {
      cancelled = true;
      renderTasks.forEach((task) => task.cancel());
    };
  }, [pages, viewerWidth]);

  return (
    <div ref={scrollRef} className="wb-terms-scroll" onScroll={onScroll} tabIndex={0} aria-label="เอกสารข้อกำหนดและนโยบายทั้ง 3 ฉบับ">
      {loading && <p role="status">กำลังโหลดเอกสาร…</p>}
      {error && <p role="alert">โหลดเอกสารไม่สำเร็จ กรุณาลองใหม่ก่อนยอมรับข้อกำหนด</p>}
      {!loading && !error && pages.map((item, index) => (
        <section key={item.key} className="mb-1">
          <canvas
            ref={(canvas) => { canvasRefs.current[index] = canvas; }}
            role="img"
            aria-label={`${item.title} หน้า ${item.pageNumber}`}
            className="mx-auto block max-w-full bg-white"
          />
        </section>
      ))}
    </div>
  );
}
