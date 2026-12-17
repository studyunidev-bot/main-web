import WebBStudentArea from "@/components/webb/WebBStudentArea";
import { studentViewTitles } from "@/components/webb/student/student-view-model";
export const metadata = { title: studentViewTitles.results };
export default async function Page({ searchParams }: { searchParams: Promise<{ result?: string | string[] }> }) {
  const { result } = await searchParams;
  return <WebBStudentArea mode="results" initialResultId={typeof result === "string" ? result : undefined} />;
}
