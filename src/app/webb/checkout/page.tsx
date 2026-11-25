import WebBCheckout from "@/components/webb/WebBCheckout";
import { getProduct } from "@/components/webb/data";
export const metadata = { title: "ชำระเงินจำลอง · Web B" };
export default async function CheckoutPage({
  searchParams,
}: {
  searchParams: Promise<{ product?: string; set?: string; setId?: string; orderRef?: string }>;
}) {
  const { product, set, setId, orderRef } = await searchParams;
  return <WebBCheckout product={getProduct(product)} requestedProductId={product} requestedSet={setId || set} orderRef={orderRef} />;
}
