import test from "node:test";
import assert from "node:assert/strict";
import { catalogFamilySaleStatus, type CatalogFamily, type CatalogSet } from "@/components/webb/webb-exam-catalog-data";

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
