"use client";

import { isStudentSignedIn } from "./student/mock-session";

import { useEffect, useState, type ReactNode } from "react";
import { DEMO_AUTH_KEY } from "./demo-store";
import { fetchWebbStudentSession, isLiveWebbApi } from "./webb-client-api";

export default function WebBRootSessionGuard({ children }: { children: ReactNode }) {
  const [canShowRoot, setCanShowRoot] = useState(false);

  useEffect(() => {
    const routeByAuth = async () => {
      if (isLiveWebbApi()) {
        try {
          const response = await fetchWebbStudentSession();
          if (response.ok) window.location.replace("/webb/student?view=overview");
          else setCanShowRoot(true);
        } catch { setCanShowRoot(true); }
        return;
      }
      if (isStudentSignedIn()) {
        window.location.replace("/webb/student?view=overview");
        return;
      }
      setCanShowRoot(true);
    };
    const restoreSession = (event: PageTransitionEvent) => { if (event.persisted) void routeByAuth(); };

    routeByAuth();
    window.addEventListener("storage", routeByAuth);
    window.addEventListener("webb-demo-auth-updated", routeByAuth);
    window.addEventListener("pageshow", restoreSession);
    window.addEventListener("popstate", routeByAuth);
    return () => {
      window.removeEventListener("storage", routeByAuth);
      window.removeEventListener("webb-demo-auth-updated", routeByAuth);
      window.removeEventListener("pageshow", restoreSession);
      window.removeEventListener("popstate", routeByAuth);
    };
  }, []);

  if (!canShowRoot) return null;
  return children;
}
