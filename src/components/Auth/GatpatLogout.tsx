"use client";

import { handleLogout } from "@/lib/utils";

export default function GatpatLogout() {
  return (
    <button
      className="ml-auto text-sm text-slate-600 underline"
      onClick={() => void handleLogout("/")}
    >
      ออกจากระบบ
    </button>
  );
}
