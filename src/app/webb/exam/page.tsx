import WebBExam from "@/components/webb/WebBExam";
import { getProduct } from "@/components/webb/data";
export const metadata = { title: "ห้องสอบจำลอง · Web B" };
export default async function ExamPage({
  searchParams,
}: {
  searchParams: Promise<{ product?: string; title?: string; set?: string; ref?: string; type?: string; attempt?: string; trialAttempt?: string; back?: string; purchaseId?: string }>;
}) {
  const { product, title, set, ref, type, attempt, trialAttempt, back, purchaseId } = await searchParams;
  return (
    <WebBExam
      product={getProduct(product, title)}
      examSet={set || "A"}
      purchaseRef={ref}
      purchaseId={purchaseId}
      attemptId={attempt}
      trialAttemptId={trialAttempt}
      examType={type === "trial" ? "trial" : "purchased"}
      trialProductId={product}
      returnTo={back === "home" ? "home" : "exam"}
    />
  );
}
