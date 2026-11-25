"use client";

import { useEffect } from "react";
import { usePathname } from "next/navigation";
import { resetBodyScrollLock } from "./scroll-lock";

export default function WebBAdminScrollRecovery() {
  const pathname = usePathname();

  useEffect(() => {
    // When changing route / admin screen, always ensure body scroll is unlocked
    resetBodyScrollLock();
  }, [pathname]);

  return null;
}

