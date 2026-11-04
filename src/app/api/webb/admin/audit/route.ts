import { authorizeWebbAdmin } from "@/server/webb/permissions";
import { webbPrisma } from "@/server/webb/prisma";
import { createAdminAuditHandler } from "@/server/webb/admin-audit-api";

const readAudit = createAdminAuditHandler({
  authorize: () => authorizeWebbAdmin("audit.read"),
  prisma: webbPrisma,
});

export function GET(request: Request) {
  return readAudit(request);
}
