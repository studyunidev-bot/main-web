import WebBAdminDemo from "@/components/webb/WebBAdminDemo";

export const metadata = { title: "ชุดสอบจริง" };

export default async function WebBAdminRealExamsPage({
  searchParams,
}: {
  searchParams: Promise<{ product?: string; set?: string; tab?: string; view?: string; family?: string }>;
}) {
  const { product, set, tab, view, family } = await searchParams;
  return <WebBAdminDemo activeScreen="real-exams" initialProductId={product} initialSetId={set} initialExamTab={tab} initialExamView={view} initialFamilyId={family} />;
}
