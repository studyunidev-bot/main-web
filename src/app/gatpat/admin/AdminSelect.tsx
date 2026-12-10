"use client";

import dynamic from "next/dynamic";

// The select's generated IDs are local to the browser's React tree.
export default dynamic(() => import("@/components/ui/AdminSelect"), { ssr: false });
