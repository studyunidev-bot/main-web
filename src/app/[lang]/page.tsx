import { LOCALES } from "@/lib/locales";

export const dynamicParams = false;

export function generateStaticParams() {
  return LOCALES.map((lang) => ({ lang }));
}

export default function HomePage() {
  return (
    <main className="flex min-h-screen items-center justify-center p-8">
      <h1 className="text-4xl font-bold">หน้าหลัก</h1>
    </main>
  );
}
