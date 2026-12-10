import type { Prisma } from "@prisma/client";

export const subjectGroupRootKey = (groupId: string) => `exam-subject-group-root:v1:${groupId}`;

export async function readSubjectGroupRoots(db: Pick<Prisma.TransactionClient, "webbSystemSetting">, groupIds: readonly string[]) {
  const keys = new Map(groupIds.map((id) => [subjectGroupRootKey(id), id]));
  if (!keys.size) return new Map<string, string>();
  const settings = await db.webbSystemSetting.findMany({
    where: { settingKey: { in: [...keys.keys()] } }, select: { settingKey: true, value: true },
  });
  return new Map(settings.flatMap(({ settingKey, value }) => typeof value === "string" ? [[keys.get(settingKey)!, value]] : []));
}
