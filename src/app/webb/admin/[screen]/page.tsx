import { notFound, redirect } from "next/navigation";
import WebBAdminDemo from "@/components/webb/WebBAdminDemo";
import WebBExamCatalog from "@/components/webb/WebBExamCatalog";
import { parseCatalogManagementTab } from "@/components/webb/admin/catalog-route-model";

const screens = new Map([
  ["orders", "คำสั่งซื้อและชำระเงิน"],
  ["students", "สมาชิกและผู้เข้าสอบ"],
  ["products", "สินค้าและแพ็กเกจ"],
  ["trial-exams", "ชุดทดลองสอบ"],
  ["real-exams", "ชุดสอบจริง"],
  ["exam-management", "จัดการชุดข้อสอบ"],
  ["exam-catalog", "คลังข้อสอบ"],
  ["content", "ข้อสอบและเฉลย"],
  ["payments", "รายการชำระเงิน"],
  ["entitlements", "สิทธิ์สอบ"],
  ["attempts", "ประวัติการเข้าสอบ"],
  ["results", "ภาพรวมผลสอบ"],
  ["solutions", "สื่อเฉลย"],
  ["finance", "รายงานการเงิน"],
  ["admins", "ผู้ดูแลและสิทธิ์"],
  ["audit", "Audit Log"],
  ["settings", "ตั้งค่าระบบ"],
]);

export async function generateMetadata({ params }: { params: Promise<{ screen: string }> }) {
  const { screen } = await params;
  return { title: screens.get(screen) ?? "ไม่พบหน้า" };
}

export default async function WebBAdminScreenPage({
  params,
  searchParams,
}: {
  params: Promise<{ screen: string }>;
  searchParams: Promise<{ tab?: string; product?: string; family?: string; set?: string; view?: string }>;
}) {
  const { screen } = await params;
  if (!screens.has(screen)) notFound();
  const { tab, product, family, set, view } = await searchParams;
  if (screen === "exam-catalog") return <WebBExamCatalog />;
  if (screen === "exam-management") {
    if (tab === "activity") {
      const query = new URLSearchParams({ tab: "access" });
      if (product) query.set("product", product);
      if (family) query.set("family", family);
      if (set) query.set("set", set);
      return redirect(`/webb/admin/exam-management?${query}`);
    }
    const initialTab = parseCatalogManagementTab(tab) || (["overview", "content", "offers", "access", "results", "solutions"].includes(tab || "")
      ? (tab as "overview" | "content" | "offers" | "access" | "results" | "solutions")
      : "overview");
    return (
      <WebBExamCatalog
        focusFamilyId={family || "tgat"}
        focusSetId={set || "tgat-a"}
        initialTab={initialTab}
        initialProductId={product}
      />
    );
  }
  return <WebBAdminDemo activeScreen={screen} initialExamTab={tab} initialProductId={product} initialFamilyId={family} initialSetId={screen === "products" ? set : undefined} initialExamView={screen === "products" ? view : undefined} />;
}
