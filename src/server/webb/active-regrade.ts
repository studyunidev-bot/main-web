import type { Prisma } from "@prisma/client";

export const historicalRegradeClosedMessage = "Version นี้ปิดรอบสอบและมีการปรับคะแนนย้อนหลังแล้ว";

export async function readWebbActiveRegradeVersionIds(
  db: Pick<Prisma.TransactionClient, "webbResultRegrade">,
  examVersionIds: readonly string[],
) {
  if (!examVersionIds.length) return new Set<string>();
  const rows = await db.webbResultRegrade.findMany({
    where: { examVersionId: { in: [...new Set(examVersionIds)] }, undoesId: null, undoneBy: null },
    distinct: ["examVersionId"],
    select: { examVersionId: true },
  });
  return new Set(rows.map(({ examVersionId }) => examVersionId));
}
