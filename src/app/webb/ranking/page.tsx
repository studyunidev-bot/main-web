import WebBStudentArea from "@/components/webb/WebBStudentArea";
export const metadata = { title: "อันดับผู้เข้าสอบ · Web B" };
export default async function Page({ searchParams }: { searchParams: Promise<{ result?: string | string[] }> }) {
  const { result } = await searchParams;
  return <WebBStudentArea mode="ranking" initialResultId={typeof result === "string" ? result : undefined} />;
}
