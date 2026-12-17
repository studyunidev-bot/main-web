import WebBResultDetail from "@/components/webb/WebBResultDetail";
import { studentViewTitles } from "@/components/webb/student/student-view-model";
export const metadata = { title: studentViewTitles.subresults };
export default async function Page({
  params,
}: {
  params: Promise<{ part: string }>;
}) {
  const { part } = await params;
  return <WebBResultDetail part={part} />;
}
