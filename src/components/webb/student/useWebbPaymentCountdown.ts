import { useCallback, useSyncExternalStore } from "react";

export function useWebbPaymentCountdown(deadline: number | null) {
  const remaining = useCallback(() => deadline === null ? null :
    Math.max(0, Math.ceil((deadline - Date.now()) / 1000)), [deadline]);
  const subscribe = useCallback((notify: () => void) => {
    if (!deadline || deadline <= Date.now()) return () => {};
    const timer = window.setInterval(() => {
      notify();
      if (Date.now() >= deadline) window.clearInterval(timer);
    }, 1000);
    return () => window.clearInterval(timer);
  }, [deadline]);
  return useSyncExternalStore(subscribe, remaining, () => null);
}

export function formatWebbPaymentCountdown(seconds: number) {
  return `${String(Math.floor(seconds / 60)).padStart(2, "0")}:${String(seconds % 60).padStart(2, "0")}`;
}
