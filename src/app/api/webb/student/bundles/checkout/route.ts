import { createHash } from "node:crypto";
import { z } from "zod";
import { getWebbStudentIdentity, isSameOriginMutation } from "@/server/webb/student-auth";
import { buildWebbBundleSnapshot } from "@/server/webb/bundle-checkout-contract";
import { readWebbCatalog } from "@/server/webb/catalog-service";
import { webbPrisma } from "@/server/webb/prisma";
import { webbBangkokDay } from "@/server/webb/dashboard-reporting";
import { isWebbPaymentSimulatorEnabled, isWebbPublicPaymentDemoEnabled, isWebbSimulatedOrder, WEBB_DEMO_PAYMENT_METHOD, withWebbPaymentWindow } from "@/server/webb/payment-simulator-policy";

export const runtime = "nodejs";

const schema = z.object({ offerId: z.string().trim().min(1).max(120), quotes: z.record(z.string().min(1).max(120), z.string().regex(/^[a-f0-9]{64}$/)).optional() }).strict();

export async function POST(request: Request) {
  if (!isSameOriginMutation(request)) return Response.json({ ok: false, error: "คำขอไม่ถูกต้อง" }, { status: 403 });
  const identity = await getWebbStudentIdentity(request);
  if (!identity) return Response.json({ ok: false, error: "Authentication required" }, { status: 401 });
  const publicDemoEnabled = isWebbPublicPaymentDemoEnabled(process.env);
  const localSimulatorEnabled = !publicDemoEnabled && isWebbPaymentSimulatorEnabled(process.env, identity.student.id);
  const idempotencyKey = request.headers.get("idempotency-key");
  if (!idempotencyKey || idempotencyKey.length > 200 || idempotencyKey.trim() !== idempotencyKey || /[\u0000-\u001f\u007f]/.test(idempotencyKey)) {
    return Response.json({ ok: false, error: "กรุณาระบุ Idempotency Key ที่ถูกต้อง" }, { status: 400 });
  }
  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return Response.json({ ok: false, error: "กรุณาระบุ Bundle Offer ที่ต้องการซื้อ" }, { status: 400 });
  try {
    const result = await webbPrisma.$transaction(async (tx) => {
      const keyDigest = createHash("sha256").update(`${identity.student.id}\0${idempotencyKey}`).digest("hex");
      const deterministicRef = `WB-${keyDigest}`;
      const existing = await tx.webbOrder.findFirst({
        where: { studentId: identity.student.id, orderRef: deterministicRef },
        include: { items: true, bundle: true, purchases: true },
      });
      if (existing) {
        if (existing.bundle?.offerId !== parsed.data.offerId) throw new Error("IDEMPOTENCY_CONFLICT");
        return { order: existing, replayed: true };
      }

      const offer = await tx.webbOffer.findUnique({
        where: { id: parsed.data.offerId },
        include: { product: true, examSets: { include: { examSet: true, examVersion: true }, orderBy: [{ position: "asc" }, { examSetId: "asc" }] } },
      });
      if (!offer || offer.examSets.length < 2 || offer.examSets.some((row) => !row.examVersion || row.versionBindingStatus !== "KNOWN" ||
        row.examVersionId !== row.examVersion?.id || row.examVersion.status !== "PUBLISHED" || row.examVersion.examSetId !== row.examSetId)) {
        throw new Error("BUNDLE_NOT_READY");
      }
      const catalog = await readWebbCatalog(tx);
      const memberRows = offer.examSets.map((member) => catalog.data.find((row) =>
        row.offer.id === offer.id && row.examSet.id === member.examSetId && row.examVersion?.id === member.examVersionId));
      const knownBundleGate = "Bundle composition, pricing, entitlement and version-pin contract is not finalized";
      if (!offer.product.isActive || !offer.product.isOnSale || offer.status !== "ACTIVE" || !catalog.globalSalesOpen ||
        memberRows.some((row) => !row || row.readiness.reasons.some((reason) => reason !== knownBundleGate))) {
        throw new Error("BUNDLE_NOT_READY");
      }
      const readyMembers = memberRows.filter((row) => row !== undefined);
      const quotes = parsed.data.quotes;
      if (readyMembers.some((row) => (quotes || row.offer.hasClosedParts) && quotes?.[row.examSet.id] !== row.offer.quote)) {
        throw new Error("ORDER_PART_SCOPE_CHANGED");
      }
      const snapshot = buildWebbBundleSnapshot({
        offer: {
          id: offer.id, code: offer.code, name: offer.name, price: offer.price,
          payPrice: offer.payPrice, currencyCode: offer.currencyCode, taxTreatment: offer.taxTreatment,
        },
        members: offer.examSets.map((member, index) => ({
          examSetId: member.examSetId, examSetName: member.examSet.name, position: member.position,
          productId: offer.productId, examVersionId: member.examVersionId!,
          manifestHash: member.examVersion!.manifestHash, versionBindingStatus: member.versionBindingStatus,
          requiredPartIds: readyMembers[index].offer.requiredParts,
        })),
      });
      const now = new Date();
      const created = await tx.webbOrder.create({
        data: {
          orderRef: deterministicRef,
          studentId: identity.student.id,
          baseAmount: snapshot.baseAmount,
          chargedAmount: snapshot.chargedAmount,
          currencyCode: snapshot.currencyCode,
          paymentMethod: publicDemoEnabled || localSimulatorEnabled ? WEBB_DEMO_PAYMENT_METHOD : "ยังไม่ได้เลือกช่องทางชำระเงิน",
          status: "PENDING",
          createdAt: now,
          day: webbBangkokDay(now),
          items: { create: [{ productId: offer.productId, title: offer.name, price: snapshot.baseAmount, setId: "BUNDLE" }] },
          bundle: { create: {
            offerId: offer.id, composition: snapshot, compositionHash: snapshot.compositionHash,
            currencyCode: snapshot.currencyCode, taxTreatment: snapshot.taxTreatment,
          } },
        },
        include: { items: true, bundle: true },
      });
      return { order: created, replayed: false };
    }, { isolationLevel: "Serializable" });
    const simulatorEnabled = localSimulatorEnabled || (publicDemoEnabled && isWebbSimulatedOrder(result.order));
    return Response.json({ ok: true, data: withWebbPaymentWindow(result.order, simulatorEnabled), replayed: result.replayed, simulatorEnabled, serverTime: new Date() }, {
      status: result.replayed ? 200 : 201,
      headers: { "Cache-Control": "private, no-store" },
    });
  } catch (error) {
    if (error instanceof Error && error.message === "IDEMPOTENCY_CONFLICT") return Response.json({ ok: false, error: "Idempotency Key นี้ถูกใช้กับ Bundle อื่นแล้ว" }, { status: 409 });
    if (error instanceof Error && error.message === "ORDER_PART_SCOPE_CHANGED") {
      return Response.json({ ok: false, code: error.message, error: "รายละเอียดชุดสอบมีการเปลี่ยนแปลง กรุณาตรวจสอบรายการล่าสุดก่อนยืนยันซื้อ" }, { status: 409 });
    }
    if (error instanceof Error && error.message === "BUNDLE_NOT_READY") return Response.json({ ok: false, error: "Bundle ยังไม่พร้อมสำหรับการซื้อ" }, { status: 409 });
    if (typeof error === "object" && error !== null && "code" in error && error.code === "P2034") return Response.json({ ok: false, error: "Bundle เปลี่ยนระหว่างสร้างคำสั่งซื้อ กรุณาตรวจสอบแล้วลองใหม่" }, { status: 409 });
    return Response.json({ ok: false, error: "ไม่สามารถสร้างคำสั่งซื้อ Bundle ได้ในขณะนี้" }, { status: 503 });
  }
}
