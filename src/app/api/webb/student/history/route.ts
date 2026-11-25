import { webbPrisma } from "@/server/webb/prisma";
import { getWebbStudentIdentity } from "@/server/webb/student-auth";
import { createStudentHistoryHandler } from "@/server/webb/student-history-api";

const getHistory = createStudentHistoryHandler({ getIdentity: getWebbStudentIdentity, prisma: webbPrisma });

export function GET(request: Request) {
  return getHistory(request);
}
