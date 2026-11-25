import Link from "next/link";

export const metadata = { title: "ไม่มีสิทธิ์เข้าถึง · Study Unith" };

export default function AccessDeniedPage() {
  return (
    <main className="grid min-h-screen place-items-center bg-slate-50 px-4 py-12">
      <section className="w-full max-w-lg rounded-3xl border border-slate-200 bg-white p-8 text-center shadow-sm">
        <h1 className="text-2xl font-bold text-slate-900">บัญชีนี้ไม่มีสิทธิ์เข้าถึงหน้านี้</h1>
        <p className="mt-3 text-sm leading-6 text-slate-600">
          คุณเข้าสู่ระบบอยู่แล้ว แต่บัญชีนี้ไม่มีสิทธิ์ในส่วนที่ร้องขอ กรุณาเลือกหน้าที่ได้รับอนุญาตหรือติดต่อผู้ดูแลระบบ
        </p>
        <div className="mt-6 flex flex-wrap justify-center gap-3">
          <Link href="/webb" className="rounded-xl bg-indigo-700 px-4 py-2.5 text-sm font-semibold text-white">ไปหน้า WebB</Link>
          <Link href="/" className="rounded-xl border border-slate-300 px-4 py-2.5 text-sm font-semibold text-slate-700">กลับหน้าหลัก</Link>
        </div>
      </section>
    </main>
  );
}
