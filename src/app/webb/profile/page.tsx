import WebBStudentArea from "@/components/webb/WebBStudentArea";
import { studentViewTitles } from "@/components/webb/student/student-view-model";
export const metadata = { title: studentViewTitles.profile };
export default function Page() {
  return <WebBStudentArea mode="profile" />;
}
