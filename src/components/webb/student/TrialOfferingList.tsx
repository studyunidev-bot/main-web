"use client";

import Link from "next/link";
import type { WebbTrialOffering } from "../webb-client-api";

export function buildTrialRulesHref(offering: WebbTrialOffering, returnTo: "home" | "exam" | "overview") {
  const params = new URLSearchParams({
    product: offering.productId,
    title: offering.title,
    set: offering.set,
    type: "trial",
    back: returnTo,
  });
  return `/webb/rules?${params.toString()}`;
}

export default function TrialOfferingList({
  offerings,
  selectedSet,
  returnTo,
}: {
  offerings: readonly WebbTrialOffering[];
  selectedSet?: string;
  returnTo: "home" | "exam" | "overview";
}) {
  if (!offerings.length) return null;

  return (
    <nav aria-label="รายการชุดทดลองสอบ" className="mt-4 rounded-xl border border-slate-200 bg-white p-4">
      <h2 className="font-bold text-slate-900">เลือกรายการทดลองสอบ</h2>
      <ol className="mt-3 grid gap-2">
        {offerings.map((offering, index) => {
          const selected = offering.set === selectedSet;
          return (
            <li key={`${offering.offerId || offering.setId}:${offering.setId}`}>
              <Link
                href={buildTrialRulesHref(offering, returnTo)}
                aria-current={selected ? "page" : undefined}
                className={`flex flex-wrap items-center justify-between gap-2 rounded-lg border px-3 py-2.5 text-sm transition-colors ${selected
                  ? "border-indigo-400 bg-indigo-50 text-indigo-950"
                  : "border-slate-200 text-slate-700 hover:border-indigo-300 hover:bg-indigo-50/60"
                }`}
              >
                <span className="font-semibold">{index + 1}. ชุด {offering.set}</span>
                <span className="text-xs text-slate-500">
                  {offering.questionCount} ข้อ · {offering.durationMinutes ?? "—"} นาที
                </span>
              </Link>
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
