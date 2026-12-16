"use client";

import type { ExamProduct } from "./data";
import { LiveCheckout } from "./student/LiveCheckout";

export default function WebBCheckout({ product, requestedProductId, requestedSet, orderRef }: { product: ExamProduct; requestedProductId?: string; requestedSet?: string; orderRef?: string }) {
  return <LiveCheckout productId={requestedProductId ?? product.id} set={requestedSet} orderRef={orderRef} />;
}
