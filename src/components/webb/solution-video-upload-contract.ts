export const MAX_SOLUTION_VIDEO_BYTES = 2_000_000_000;
// Keep the entire raw request below a decimal 100 MB proxy limit.
export const SOLUTION_VIDEO_PART_BYTES = 95 * 1024 * 1024;
export const SOLUTION_VIDEO_UPLOAD_TTL_MS = 24 * 60 * 60 * 1000;
export const SOLUTION_VIDEO_TYPES = ["video/mp4", "video/webm"] as const;
export type SolutionVideoMimeType = typeof SOLUTION_VIDEO_TYPES[number];

export function solutionVideoPartLength(byteLength: number, part: number) {
  if (!Number.isSafeInteger(byteLength) || byteLength <= 0 || byteLength > MAX_SOLUTION_VIDEO_BYTES ||
      !Number.isSafeInteger(part) || part < 0 || part >= Math.ceil(byteLength / SOLUTION_VIDEO_PART_BYTES)) return null;
  return Math.min(SOLUTION_VIDEO_PART_BYTES, byteLength - part * SOLUTION_VIDEO_PART_BYTES);
}
