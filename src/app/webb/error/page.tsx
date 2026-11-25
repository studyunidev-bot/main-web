import WebBFlow from "@/components/webb/WebBFlow";
export const metadata = { title: "หมดเวลาสอบ · Web B" };
export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ purchaseId?: string; product?: string; set?: string; reason?: string }>;
}) {
  const { purchaseId, product, set, reason } = await searchParams;
  return <WebBFlow mode="error" purchaseId={purchaseId} productId={product} examSet={set} interrupted={reason === "interrupted"} versionUpdated={reason === "version-updated"} />;
}
