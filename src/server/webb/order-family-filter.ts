import type { Prisma } from "@prisma/client";

export type WebbOrderFamily = "TGAT" | "TPAT" | "A-Level" | "NETSAT" | "OTHER";

const families: WebbOrderFamily[] = ["TGAT", "TPAT", "A-Level", "NETSAT"];

function titleContainsFamily(family: string): Prisma.WebbOrderWhereInput {
  return { items: { some: { title: { contains: family, mode: "insensitive" } } } };
}

export function webbOrderFamilyWhere(family?: WebbOrderFamily): Prisma.WebbOrderWhereInput {
  if (!family) return {};
  if (family === "OTHER") {
    return { NOT: { OR: families.map(titleContainsFamily) } };
  }
  const familyIndex = families.indexOf(family);
  return {
    AND: [
      titleContainsFamily(family),
      ...families.slice(0, familyIndex).map((higherPriorityFamily) => ({ NOT: titleContainsFamily(higherPriorityFamily) })),
    ],
  };
}
