import WebBStudentArea from "@/components/webb/WebBStudentArea";
export const metadata = { title: "ผลการฝึกสอบ · Web B" };
export default async function Page({ searchParams }: { searchParams: Promise<{ result?: string | string[] }> }) {
  const { result } = await searchParams;
  return <WebBStudentArea mode="results" initialResultId={typeof result === "string" ? result : undefined} />;
}
