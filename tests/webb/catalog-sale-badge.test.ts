import test from "node:test";
import assert from "node:assert/strict";
import { catalogFamilySaleStatus, isCatalogSetOnSale, type CatalogFamily, type CatalogOffer, type CatalogSet } from "@/components/webb/webb-exam-catalog-data";
import { publicCatalogVisibilityStatus } from "@/server/webb/public-catalog-policy";

test("a deactivated set is excluded from the public catalog even when its offer is active", () => {
  const candidate = { productActive: true, offerStatus: "ACTIVE", examSetActive: true, familyVisibility: "AVAILABLE" };
  assert.equal(publicCatalogVisibilityStatus(candidate), "AVAILABLE");
  assert.equal(publicCatalogVisibilityStatus({ ...candidate, examSetActive: false }), null);
});

test("the admin badge uses checkout readiness for a package configured for sale", () => {
  const offer: CatalogOffer & { saleReadiness: { purchasable: boolean; reasons: string[] } } = {
    id: "offer-a", name: "TGAT A", price: 200, status: "open", parts: [], productOnSale: true,
    saleReadiness: { purchasable: false, reasons: ["ระบบปิดการขายทั้งหมด"] },
  };
  assert.equal(isCatalogSetOnSale(offer), false);
  offer.saleReadiness = { purchasable: true, reasons: [] };
  assert.equal(isCatalogSetOnSale(offer), true);
});

test("A-Level open-set count drives the same label and tone as TGAT", () => {
  const set: CatalogSet = { id: "set-a", name: "A", parts: [], primaryOffer: { state: "selected", offerId: "offer" },
    offers: [{ id: "offer", name: "A-Level A", price: 100, status: "open", parts: [], productOnSale: true }] };
  const family = { id: "alevel", status: "draft", flow: "subject-first", subjects: [{ id: "math", name: "Math", sets: [set] }] } as CatalogFamily;
  assert.deepEqual(catalogFamilySaleStatus(family), { label: "เปิดขายแล้ว 1 ชุด", active: true });
  set.offers[0].saleBlockedByPart = true;
  assert.deepEqual(catalogFamilySaleStatus(family), { label: "ยังไม่เปิดขาย", active: false });
  set.offers[0].saleBlockedByPart = false;
  set.offers[0].status = "draft";
  family.status = "open";
  assert.deepEqual(catalogFamilySaleStatus(family), { label: "ยังไม่เปิดขาย", active: false });
});
