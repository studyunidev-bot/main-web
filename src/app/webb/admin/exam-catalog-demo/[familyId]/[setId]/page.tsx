import { redirect } from "next/navigation";

export default async function WebBExamCatalogDemoSetPage({
  params,
}: {
  params: Promise<{ familyId: string; setId: string }>;
}) {
  const { familyId, setId } = await params;
  redirect(`/webb/admin/exam-catalog/${encodeURIComponent(familyId)}/${encodeURIComponent(setId)}`);
}
