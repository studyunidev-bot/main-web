"use client";

let lockCount = 0;
let originalOverflow: string | null = null;

/**
 * Acquire a body scroll lock. Safe for nested modals.
 */
export function lockBodyScroll() {
  if (typeof document === "undefined") return;
  if (lockCount === 0) {
    originalOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
  }
  lockCount += 1;
}

/**
 * Release a body scroll lock. Restores overflow only when all locks are released.
 */
export function unlockBodyScroll() {
  if (typeof document === "undefined") return;
  lockCount = Math.max(0, lockCount - 1);
  if (lockCount === 0) {
    if (originalOverflow !== null && originalOverflow !== "hidden") {
      document.body.style.overflow = originalOverflow;
    } else {
      document.body.style.removeProperty("overflow");
    }
    originalOverflow = null;
  }
}

/**
 * Hard reset body scroll lock (used on route navigation or emergency cleanup).
 */
export function resetBodyScrollLock() {
  if (typeof document === "undefined") return;
  lockCount = 0;
  originalOverflow = null;
  document.body.style.removeProperty("overflow");
}

