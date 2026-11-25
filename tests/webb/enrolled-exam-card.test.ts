import assert from "node:assert/strict";
import test from "node:test";
import { enrolledExamLabel } from "@/components/webb/student/enrollment-model";
import { mapWebbEntitlements } from "@/components/webb/webb-client-api";

test("enrollment labels use the purchased title and the exact purchased set", () => {
  const purchases = mapWebbEntitlements([
    { id: "purchase-1", productId: "product-a", subjectTitle: "ชื่อก่อนเปลี่ยน", setName: "B", examStatus: "available" },
    { id: "purchase-2", productId: "product-b", subjectTitle: "TGAT ชุด B ทดสอบ", setName: "B", examStatus: "submitted" },
    { id: "purchase-3", productId: "product-c", subjectTitle: "TGAT ชุด B2 ทดสอบ", setName: "B", examStatus: "available" },
  ]);
  assert.deepEqual(purchases.map(enrolledExamLabel), [
    "ชื่อก่อนเปลี่ยน · ชุด B",
    "TGAT ชุด B ทดสอบ",
    "TGAT ชุด B2 ทดสอบ · ชุด B",
  ]);
  assert.deepEqual(mapWebbEntitlements([]), []);
});
