export async function sha256ArrayBuffer(bytes) {
  const digest = await globalThis.crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("");
}

/** @returns {Promise<{id: string, partId: string, objectKey: string, objectVersion: string, sha256: string}>} */
export async function createExamArtifactRef(file, partId, fileName) {
  if (!partId.trim() || file.type !== "application/pdf") {
    throw new Error("ต้องเลือกไฟล์ PDF และ Part ที่ถูกต้อง");
  }
  if (file.size <= 0 || file.size > MAX_EXAM_ARTIFACT_BYTES) throw new Error("PDF ต้องมีขนาดไม่เกิน 50 MiB");
  const bytes = await file.arrayBuffer();
  if (new TextDecoder().decode(bytes.slice(0, 5)) !== "%PDF-") {
    throw new Error("ไฟล์ที่เลือกไม่มีโครงสร้างเริ่มต้นของ PDF");
  }
  const contentHash = await sha256ArrayBuffer(bytes);
  return Object.freeze({
    id: `dev-artifact-${encodeURIComponent(partId)}-${contentHash}`,
    partId,
    objectKey: `indexeddb://webb-exam-artifacts-v1/${contentHash}`,
    objectVersion: contentHash,
    sha256: contentHash,
  });
}

export const MAX_EXAM_ARTIFACT_BYTES = 50 * 1024 * 1024;
