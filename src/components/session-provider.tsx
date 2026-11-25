"use client";

import { SessionProvider } from "next-auth/react";
import { ReactNode } from "react";

export default function SessionProviderAuth({ children }: { children: ReactNode }) {
  return (
    <SessionProvider refetchInterval={60 * 30} refetchOnWindowFocus={true}>
      {children}
    </SessionProvider>
  );
}
