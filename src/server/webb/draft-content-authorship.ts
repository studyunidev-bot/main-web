import "server-only";
import type { Prisma } from "@prisma/client";

export async function appendDraftContentAuthor(tx: Prisma.TransactionClient, examVersionId: string, authorId: string) {
  const version = await tx.webbExamVersion.findUnique({ where: { id: examVersionId }, select: { status: true, contentAuthorIds: true } });
  if (!version || version.status !== "DRAFT") throw new Error("Content authorship can only be recorded on an existing Draft Version");
  if (!version.contentAuthorIds.includes(authorId)) {
    await tx.webbExamVersion.update({ where: { id: examVersionId }, data: { contentAuthorIds: { push: authorId } } });
  }
}
