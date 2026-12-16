import { useSyncExternalStore } from "react";

export const MOBILE_BREAKPOINT = 850;
const query = `(max-width: ${MOBILE_BREAKPOINT - 1}px)`;

function subscribe(notify: () => void) {
  const media = window.matchMedia(query);
  media.addEventListener("change", notify);
  return () => media.removeEventListener("change", notify);
}

export function useIsMobile() {
  return useSyncExternalStore(subscribe, () => window.matchMedia(query).matches, () => false);
}
