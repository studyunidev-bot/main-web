import { redirect } from "next/navigation";
import ApplicationsListClient from "./ApplicationsListClient";

export const dynamic = "force-dynamic";

export default async function StudentApplicationsPage({ searchParams }: { searchParams: Promise<{ id?: string | string[] }> }) {
  const { id } = await searchParams;
  if (id !== undefined) redirect("/gatpat/student/applications");
  return <ApplicationsListClient />;
}
