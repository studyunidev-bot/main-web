import "flatpickr/dist/flatpickr.min.css";
import "react-toastify/dist/ReactToastify.css";
import "@/css/style.css";
import type { Metadata } from "next";
import { ToastContainer } from "react-toastify";
import type { ReactNode } from "react";
import { Sarabun } from "next/font/google";
import { Providers } from "@/components/providers";
import SessionProvider from "@/components/session-provider";
import { Sidebar } from "@/components/Layouts/sidebar";
import { Header } from "@/components/Layouts/header";
import NextTopLoader from "nextjs-toploader";
import { ThemeProvider } from "@wrksz/themes/next";
import WebBAdminAccess from "@/components/webb/WebBAdminAccess";
import WebBAdminScrollRecovery from "@/components/webb/WebBAdminScrollRecovery";
import { WEBB_TITLE_TEMPLATE } from "@/lib/webb-title";

export const metadata: Metadata = {
  title: {
    default: "ระบบจัดการข้อสอบ",
    template: WEBB_TITLE_TEMPLATE,
  },
};

const sarabun = Sarabun({
  subsets: ["thai", "latin"],
  weight: ["300", "400", "500", "600", "700"],
  variable: "--font-sarabun",
});

export default function WebBAdminLayout({ children }: { children: ReactNode }) {
  return (
    <div
      lang="th"
      className={`webb-demo ${sarabun.className} ${sarabun.variable}`}
      style={{ fontFamily: "var(--font-sarabun), sans-serif" }}
    >
      <ToastContainer
        autoClose={2500}
        theme="colored"
        style={{ zIndex: 11000, fontFamily: "var(--font-sarabun), sans-serif" }}
      />
      <ThemeProvider defaultTheme="light" attribute="class">
        <SessionProvider>
          <Providers>
            <NextTopLoader color="#5750F1" showSpinner={false} />
            <WebBAdminScrollRecovery />
            <WebBAdminAccess>
              <div className="flex min-h-screen">
                <Sidebar demoSite="webb" />
                <div className="w-full min-w-0 bg-gray-2 dark:bg-[#020d1a]">
                  <Header demoSite="webb" />
                  <main className="relative mx-auto w-full max-w-screen-2xl overflow-auto p-4 md:p-6 2xl:p-10">
                    {children}
                  </main>
                </div>
              </div>
            </WebBAdminAccess>
          </Providers>
        </SessionProvider>
      </ThemeProvider>
    </div>
  );
}
