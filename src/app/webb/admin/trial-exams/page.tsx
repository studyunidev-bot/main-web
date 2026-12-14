import WebBAdminDemo from "@/components/webb/WebBAdminDemo";
import { TrialExamEditorProvider } from "@/components/webb/admin/TrialExamEditorContext";

export const metadata = { title: "ชุดทดลอง Web B · Study Unith" };

export default async function WebBAdminTrialExamsPage({
  searchParams,
}: {
  searchParams: Promise<{ product?: string; set?: string; tab?: string; view?: string }>;
}) {
  const { product, set, tab, view } = await searchParams;
  return (
    <TrialExamEditorProvider>
      <WebBAdminDemo activeScreen="trial-exams" initialProductId={product} initialSetId={set} initialExamTab={tab} initialExamView={view} />
    </TrialExamEditorProvider>
  );
}
