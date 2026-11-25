import { WEBB_PRODUCTS } from "../data";
import { safeRead } from "../demo-store";
import { getExamPlan } from "../exam-documents";
import { adminMockKey, WEBB_ADMIN_MOCK_UPDATED } from "../webb-admin-mock-store";
import { catalogStorageKey, type CatalogFamily } from "../webb-exam-catalog-data";
import { samplePayPrice } from "./catalog-view-model";
import { writeMockValue } from "../mock-storage";

/** Persist catalog edits and the Admin product projection used by the mock screens. */
export function persistCatalog(families: CatalogFamily[], next: CatalogFamily[]) {
  writeMockValue(catalogStorageKey, next);
  const savedTgat = families.find((family) => family.id === "tgat");
  const nextTgat = next.find((family) => family.id === "tgat");
  if (nextTgat && JSON.stringify(savedTgat) !== JSON.stringify(nextTgat)) {
    const tgatA = nextTgat.sets.find((set) => set.id === "tgat-a");
    const productRows = safeRead<
      {
        id: string;
        name?: string;
        parts?: string;
        sectionIds?: string[];
        price?: number;
        payPrice?: number;
        status?: string;
        [key: string]: unknown;
      }[]
    >(
      adminMockKey("products"),
      WEBB_PRODUCTS.map((product, index) => ({
        id: product.id,
        name: product.name,
        parts: product.parts,
        price: product.price,
        payPrice: product.price,
        status: product.id === "tgat-full" ? "เปิดขาย" : "ปิดขาย",
        version: `TGAT-2026.${index + 1}`,
        trial: false,
        contentStatus: product.id === "tgat-full" ? "เผยแพร่" : "Draft",
      })),
    );
    const examSets = safeRead<
      {
        id: string;
        productId: string;
        name: string;
        version: string;
        contentStatus: string;
        questionCount: number;
      }[]
    >(
      adminMockKey("exam-sets"),
      WEBB_PRODUCTS.map((product, index) => ({
        id: `${product.id}:A`,
        productId: product.id,
        name: "A",
        version: `TGAT-2026.${index + 1}`,
        contentStatus: product.id === "tgat-full" ? "เผยแพร่" : "Draft",
        questionCount: getExamPlan(product.id, "A").questionCount,
      })),
    );
    const examSettings = safeRead<{ id: string; questionCount: number }[]>(
      adminMockKey("exam-section-settings"),
      [],
    );
    const previousOffers =
      savedTgat?.sets.find((set) => set.id === "tgat-a")?.offers || [];
    const nextOffers = tgatA?.offers || [];
    const activeOfferIds = new Set(
      nextOffers.map((offer) => offer.productId || offer.id),
    );
    const deletedIds = previousOffers
      .map((offer) => offer.productId || offer.id)
      .filter((id) => !activeOfferIds.has(id));
    let syncedProducts = productRows.filter(
      (product) => !deletedIds.includes(product.id),
    );
    let syncedSets = examSets.filter(
      (set) => !deletedIds.includes(set.productId),
    );
    for (const offer of nextOffers) {
      const productId = offer.productId || offer.id;
      const sectionIds = offer.parts
        .map((part) =>
          part.match(/^TGAT([123])\b/i)?.[1]
            ? `tgat${part.match(/^TGAT([123])\b/i)?.[1]}`
            : "",
        )
        .filter(Boolean);
      const existing = syncedProducts.find(
        (product) => product.id === productId,
      );
      const product = {
        ...existing,
        id: productId,
        name: offer.name,
        parts: offer.parts
          .map((part) => part.replace(/^TGAT[123]\s*/i, ""))
          .join(" + "),
        sectionIds,
        price: offer.price,
        payPrice: offer.payPrice ?? samplePayPrice(offer.price),
        status:
          nextTgat.status === "open" && offer.status === "open"
            ? "เปิดขาย"
            : "ปิดขาย",
        version: String(existing?.version || "TGAT-2026.A"),
        trial: false,
        contentStatus: String(existing?.contentStatus || "Draft"),
      };
      syncedProducts = [
        ...syncedProducts.filter((item) => item.id !== productId),
        product,
      ];
      const questionCount = sectionIds.reduce(
        (count, id) =>
          count +
          (examSettings.find((section) => section.id === id)
            ?.questionCount ||
            ({ tgat1: 60, tgat2: 80, tgat3: 60 } as Record<string, number>)[
              id
            ] ||
            0),
        0,
      );
      const set = {
        id: `${productId}:A`,
        productId,
        name: "A",
        version: product.version,
        contentStatus: product.contentStatus,
        questionCount,
      };
      syncedSets = [
        ...syncedSets.filter((item) => item.id !== set.id),
        set,
      ];
    }
    writeMockValue(adminMockKey("products"), syncedProducts);
    writeMockValue(adminMockKey("exam-sets"), syncedSets);
    window.dispatchEvent(new Event(WEBB_ADMIN_MOCK_UPDATED));
  }
  window.dispatchEvent(new Event("webb-catalog-updated"));
}
