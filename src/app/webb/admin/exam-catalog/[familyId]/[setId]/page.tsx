import WebBExamCatalog from "@/components/webb/WebBExamCatalog";
import { redirect } from "next/navigation";

export const metadata = { title: "จัดการชุดข้อสอบ" };

export default async function WebBExamCatalogSetPage({
  params,
  searchParams,
}: {
  params: Promise<{ familyId: string; setId: string }>;
  searchParams?: Promise<{ tab?: string; product?: string }>;
}) {
  const { familyId, setId } = await params;
  const { tab, product } = (await searchParams) || {};
  if (tab === "activity") {
    const query = new URLSearchParams({ tab: "access" });
    if (product) query.set("product", product);
    redirect(`/webb/admin/exam-catalog/${encodeURIComponent(familyId)}/${encodeURIComponent(setId)}?${query}`);
  }
  const validTabs = ["overview", "content", "offers", "access", "results", "solutions"] as const;
  const initialTab = tab && validTabs.includes(tab as (typeof validTabs)[number]) ? (tab as (typeof validTabs)[number]) : "overview";
  return (
    <WebBExamCatalog
      focusFamilyId={familyId}
      focusSetId={setId}
      initialTab={initialTab}
      initialProductId={product}
    />
  );
}
