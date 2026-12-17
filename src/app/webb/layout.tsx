import "@/css/public.css";
import "@/css/webb-home.css";
import { formatWebbTitle, WEBB_TITLE_TEMPLATE } from "@/lib/webb-title";
import type { Metadata } from "next";
import type { ReactNode } from "react";
import { Sarabun } from "next/font/google";

export const metadata: Metadata = {
  title: {
    default: formatWebbTitle("หน้าหลัก"),
    template: WEBB_TITLE_TEMPLATE,
  },
};

const sarabun = Sarabun({
  subsets: ["thai", "latin"],
  weight: ["300", "400", "500", "600", "700"],
  variable: "--font-sarabun",
});

export default function WebBDemoLayout({ children }: { children: ReactNode }) {
  return (
    <div lang="th" className={`webb-demo ${sarabun.className}`}>
      {children}
    </div>
  );
}
