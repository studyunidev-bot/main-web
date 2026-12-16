"use client";

import { useInputsChanged } from "@/hooks/use-inputs-changed";
import { useCallback, useEffect, useRef, useState } from "react";
import { LuChevronDown, LuChevronUp } from "react-icons/lu";
import { loadTrialPdfBytes } from "./student/trial-pdf-cache";

type PdfDocument = import("pdfjs-dist").PDFDocumentProxy;

type PdfPageSize = { width: number; height: number };

function PdfPageCanvas({ pdf, pageNumber, size, scrollRoot, onError, onMeasured }: {
  pdf: PdfDocument;
  pageNumber: number;
  size: PdfPageSize;
  scrollRoot: HTMLElement | null;
  onError: () => void;
  onMeasured: (pageNumber: number, size: PdfPageSize) => void;
}) {
  const wrapperRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [nearViewport, setNearViewport] = useState(false);

  useEffect(() => {
    const wrapper = wrapperRef.current;
    if (!wrapper || !scrollRoot) return;
    const observer = new IntersectionObserver(
      ([entry]) => setNearViewport(entry.isIntersecting),
      { root: scrollRoot, rootMargin: "1200px 0px" },
    );
    observer.observe(wrapper);
    return () => observer.disconnect();
  }, [scrollRoot]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!nearViewport || !canvas) return;
    let cancelled = false;
    let renderTask: { cancel: () => void; promise: Promise<void> } | undefined;
    const render = async () => {
      try {
        const page = await pdf.getPage(pageNumber);
        if (cancelled) return;
        const base = page.getViewport({ scale: 1 });
        const viewport = page.getViewport({ scale: size.width / base.width });
        const pixelRatio = Math.min(window.devicePixelRatio || 1, 2);
        const context = canvas.getContext("2d", { alpha: false });
        if (!context) return;
        canvas.width = Math.floor(viewport.width * pixelRatio);
        canvas.height = Math.floor(viewport.height * pixelRatio);
        renderTask = page.render({
          canvas,
          canvasContext: context,
          viewport,
          transform: pixelRatio === 1 ? undefined : [pixelRatio, 0, 0, pixelRatio, 0, 0],
        });
        await renderTask.promise;
        if (!cancelled) onMeasured(pageNumber, { width: viewport.width, height: viewport.height });
      } catch (error) {
        if (!cancelled) {
          console.error("PDF page render error:", error);
          onError();
        }
      }
    };
    void render();
    return () => {
      cancelled = true;
      renderTask?.cancel();
      canvas.width = 0;
      canvas.height = 0;
    };
  }, [pdf, pageNumber, size, nearViewport, onError, onMeasured]);

  return (
    <div className="wb-purchased-pdf-page" data-page={pageNumber} ref={wrapperRef} style={{ minHeight: size.height }}>
      <canvas ref={canvasRef} width={0} height={0} aria-label={`หน้า ${pageNumber}`} style={{ width: size.width, height: size.height }} />
    </div>
  );
}

export default function PurchasedExamPdfViewer({
  src,
  title,
  embedded = false,
  pdfCache,
}: {
  src: string;
  title: string;
  embedded?: boolean;
  pdfCache?: Map<string, Promise<ArrayBuffer>>;
}) {
  const viewerRef = useRef<HTMLDivElement>(null);
  const pagesRef = useRef<HTMLDivElement>(null);
  const [pdf, setPdf] = useState<PdfDocument | null>(null);
  const [pageCount, setPageCount] = useState(0);
  const [currentPage, setCurrentPage] = useState(1);
  const [zoom, setZoom] = useState(100);
  const [viewerWidth, setViewerWidth] = useState(0);
  const [pageSizes, setPageSizes] = useState<PdfPageSize[]>([]);
  const [scrollRoot, setScrollRoot] = useState<HTMLElement | null>(null);
  const [error, setError] = useState(false);
  const handlePageError = useCallback(() => setError(true), []);
  const handlePageMeasured = useCallback((pageNumber: number, size: PdfPageSize) => {
    setPageSizes((current) => {
      const previous = current[pageNumber - 1];
      if (!previous || (Math.abs(previous.width - size.width) < 1 && Math.abs(previous.height - size.height) < 1)) return current;
      const next = [...current];
      next[pageNumber - 1] = size;
      return next;
    });
  }, []);

  if (useInputsChanged(src, pdfCache)) {
    setPdf(null);
    setPageCount(0);
    setCurrentPage(1);
    setZoom(100);
    setPageSizes([]);
    setError(false);
  }
  useEffect(() => {
    let cancelled = false;
    let loadingTask: {
      promise: Promise<PdfDocument>;
      destroy: () => Promise<void>;
    } | undefined;



    if (!src) return;

    const load = async () => {
      try {
        const pending = pdfCache ? loadTrialPdfBytes(src, pdfCache) :
          fetch(src, { credentials: "same-origin" }).then(async (res) => {
            if (!res.ok) throw new Error(`Failed to fetch PDF from ${src}: HTTP ${res.status}`);
            return res.arrayBuffer();
          });
        const bytes = await pending;
        const arrayBuffer = pdfCache ? bytes.slice(0) : bytes;
        if (cancelled) return;

        const pdfjs = await import("pdfjs-dist/build/pdf.mjs");
        if (cancelled) return;
        pdfjs.GlobalWorkerOptions.workerSrc = `/api/webb/pdf-worker?v=${encodeURIComponent(pdfjs.version)}`;

        const task = pdfjs.getDocument({ data: arrayBuffer });
        loadingTask = task;
        const document = await task.promise;
        if (!document || cancelled) return;
        setPdf(document);
        setPageCount(document.numPages);
      } catch (err) {
        if (!cancelled) {
          console.error("PDF load error:", err);
          setError(true);
        }
      }
    };

    void load();

    return () => {
      cancelled = true;
      void loadingTask?.destroy().catch(() => {});
    };
  }, [src, pdfCache]);

  useEffect(() => {
    const viewer = viewerRef.current;
    if (!viewer) return;

    const resizeObserver = new ResizeObserver(([entry]) => {
      const nextWidth = Math.round(entry.contentRect.width);
      setViewerWidth((current) => (current === nextWidth ? current : nextWidth));
    });
    resizeObserver.observe(viewer);
    setScrollRoot(embedded ? viewer.closest<HTMLElement>("[data-testid='exam-document-sequence']") : viewer);
    return () => resizeObserver.disconnect();
  }, [embedded]);

  useEffect(() => {
    if (!pdf || !viewerWidth) return;
    let cancelled = false;
    const measureFirstPage = async () => {
      try {
        const page = await pdf.getPage(1);
        const base = page.getViewport({ scale: 1 });
        const scale = Math.max(0.1, (viewerWidth - 24) / base.width) * (zoom / 100);
        const estimate = { width: base.width * scale, height: base.height * scale };
        if (!cancelled) setPageSizes(Array.from({ length: pageCount }, () => estimate));
      } catch (error) {
        if (!cancelled) {
          console.error("PDF page measurement error:", error);
          setError(true);
        }
      }
    };
    void measureFirstPage();
    return () => { cancelled = true; };
  }, [pdf, pageCount, viewerWidth, zoom]);

  useEffect(() => {
    const viewer = viewerRef.current;
    const pages = pagesRef.current;
    if (!viewer || !pages || !pageSizes.length) return;

    const observer = new IntersectionObserver(
      (entries) => {
        const visiblePages = entries
          .filter((entry) => entry.isIntersecting)
          .sort((a, b) => b.intersectionRatio - a.intersectionRatio);
        const page = visiblePages[0]?.target.getAttribute("data-page");
        if (page) setCurrentPage(Number(page));
      },
      { root: scrollRoot ?? viewer, threshold: [0.25, 0.6, 0.9] },
    );

    pages.querySelectorAll<HTMLElement>("[data-page]").forEach((page) => {
      observer.observe(page);
    });
    return () => observer.disconnect();
  }, [pageSizes.length, scrollRoot]);

  const goToPage = useCallback((page: number) => {
    pagesRef.current
      ?.querySelector<HTMLElement>(`[data-page="${page}"]`)
      ?.scrollIntoView({ behavior: "smooth", block: "start" });
  }, []);

  const pdfState = error ? "error" : pdf && pageSizes.length === pageCount ? "ready" : "loading";

  return (
    <section
      className={`wb-pdf-viewer wb-purchased-pdf-viewer${embedded ? " wb-purchased-pdf-viewer--embedded" : ""}`}
      aria-label={title}
      data-pdf-state={pdfState}
    >
      <div className="wb-pdf-toolbar">
        <span className="wb-pdf-page-count" aria-live="polite">
          {pageCount ? `หน้า PDF ${currentPage} / ${pageCount}` : "กำลังเปิดเอกสาร"}
        </span>
        <div className="wb-pdf-toolbar-controls">
          <button
            type="button"
            onClick={() => setZoom((value) => Math.max(50, value - 25))}
            disabled={zoom <= 50}
            aria-label="ย่อ PDF"
            title="ย่อ PDF"
          >
            −
          </button>
          <span className="wb-pdf-zoom-level" aria-live="polite">{zoom}%</span>
          <button
            type="button"
            onClick={() => setZoom((value) => Math.min(200, value + 25))}
            disabled={zoom >= 200}
            aria-label="ขยาย PDF"
            title="ขยาย PDF"
          >
            +
          </button>
        </div>
        <div className="wb-pdf-toolbar-spacer" />
        <button
          type="button"
          onClick={() => goToPage(currentPage - 1)}
          disabled={!pageCount || currentPage <= 1}
          aria-label="หน้าก่อนหน้า"
        >
          <LuChevronUp aria-hidden="true" />
        </button>
        <button
          type="button"
          onClick={() => goToPage(currentPage + 1)}
          disabled={!pageCount || currentPage >= pageCount}
          aria-label="หน้าถัดไป"
        >
          <LuChevronDown aria-hidden="true" />
        </button>
      </div>
      <div className={`wb-purchased-pdf-scroll${embedded ? " wb-purchased-pdf-scroll--embedded" : ""}`} ref={viewerRef}>
        {error ? (
          <p className="wb-purchased-pdf-message" role="alert">
            เปิดเอกสารไม่สำเร็จ กรุณาลองโหลดหน้านี้อีกครั้ง
          </p>
        ) : !pdf ? (
          <p className="wb-purchased-pdf-message" role="status">
            กำลังโหลดเอกสาร…
          </p>
        ) : pageSizes.length !== pageCount ? (
          <p className="wb-purchased-pdf-message" role="status">กำลังโหลดเอกสาร…</p>
        ) : (
          <div className="wb-purchased-pdf-pages" ref={pagesRef}>
            {pageSizes.map((size, index) => (
              <PdfPageCanvas
                key={`${src}-${index + 1}`}
                pdf={pdf}
                pageNumber={index + 1}
                size={size}
                scrollRoot={scrollRoot}
                onError={handlePageError}
                onMeasured={handlePageMeasured}
              />
            ))}
          </div>
        )}
      </div>
    </section>
  );
}
