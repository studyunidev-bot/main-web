"use client";

import { useHydrated } from "@/hooks/use-hydrated";
import { useEffect, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { lockBodyScroll, unlockBodyScroll } from "./scroll-lock";

export default function WebBModalPortal({
  children,
  enabled = true,
  lockScroll = true,
}: {
  children: ReactNode;
  enabled?: boolean;
  lockScroll?: boolean;
}) {
  const mounted = useHydrated();

  useEffect(() => {
    if (!enabled) return;
    if (!lockScroll) return;
    lockBodyScroll();
    return () => {
      unlockBodyScroll();
    };
  }, [enabled, lockScroll]);

  if (!enabled) return <>{children}</>;
  if (!mounted || typeof document === "undefined") return null;

  return createPortal(children, document.body);
}
