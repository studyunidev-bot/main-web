import WebBStudentArea from "@/components/webb/WebBStudentArea";
import { studentViewTitles, type StudentMode } from "@/components/webb/student/student-view-model";

type StudentPageProps = {
  searchParams: Promise<{ view?: string; part?: string; result?: string | string[] }>;
};

const validModes: readonly StudentMode[] = [
  "student", "overview", "profile", "personal", "solutions", "results",
  "ranking", "exam", "detail", "subresults",
];

function resolveMode(view?: string) {
  return validModes.find((candidate) => candidate === view) ?? "student";
}

export async function generateMetadata({ searchParams }: StudentPageProps) {
  const mode = resolveMode((await searchParams).view);
  return { title: studentViewTitles[mode === "student" ? "overview" : mode] };
}

export default async function Page({
  searchParams,
}: StudentPageProps) {
  const { view, part, result } = await searchParams;
  const mode = resolveMode(view);
  return <WebBStudentArea mode={mode} initialPart={part} initialResultId={typeof result === "string" ? result : undefined} />;
}
