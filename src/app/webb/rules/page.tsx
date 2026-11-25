import WebBFlow from "@/components/webb/WebBFlow";
export const metadata = { title: "กติกาการสอบ · Web B" };
export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{
    product?: string;
    title?: string;
    set?: string;
    ref?: string;
    purchaseId?: string;
    type?: string;
    back?: string;
  }>;
}) {
  const { product, title, set, ref, purchaseId, type, back } = await searchParams;
  return (
    <WebBFlow
      mode="rules"
      productId={product}
      productTitle={title}
      examSet={set || "A"}
      purchaseRef={ref}
      purchaseId={purchaseId}
      examType={type === "trial" ? "trial" : "purchased"}
      returnTo={back === "home" || back === "exam" ? back : "overview"}
    />
  );
}
