import "server-only";

export class InvalidWebbPdfError extends Error {
  constructor() {
    super("เปิดไฟล์ PDF ไม่ได้ กรุณาเลือก PDF ที่เปิดได้โดยไม่ต้องใช้รหัสผ่าน");
  }
}

export async function assertReadableWebbPdf(bytes: Uint8Array): Promise<void> {
  if (new TextDecoder().decode(bytes.subarray(0, 5)) !== "%PDF-") throw new InvalidWebbPdfError();

  const { getDocument, VerbosityLevel } = await import("pdfjs-dist/legacy/build/pdf.mjs");
  const task = getDocument({
    // PDF.js can take ownership of the buffer. Storage still needs the original bytes.
    data: Uint8Array.from(bytes),
    verbosity: VerbosityLevel.ERRORS,
    stopAtErrors: true,
    disableFontFace: true,
    useSystemFonts: false,
  });
  try {
    const document = await task.promise;
    const firstPage = await document.getPage(1);
    await firstPage.getOperatorList();
  } catch {
    throw new InvalidWebbPdfError();
  } finally {
    await task.destroy();
  }
}
