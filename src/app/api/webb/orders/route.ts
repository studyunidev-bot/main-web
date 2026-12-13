import { z } from "zod";
import { isSameOriginMutation, getWebbStudentIdentity } from "@/server/webb/student-auth";
import { readWebbCatalog } from "@/server/webb/catalog-service";
import { inspectWebbOrderIdempotency, isSerializationConflict, normalizeWebbOrderItems, retryWebbOrderTransaction, webbOrderRefForIdempotency } from "@/server/webb/order-idempotency-core";
import { webbPrisma } from "@/server/webb/prisma";
import { webbBangkokDay } from "@/server/webb/dashboard-reporting";
import { isWebbPaymentSimulatorEnabled, isWebbPublicDemoOrder, readWebbPublicDemoExamSetId, WEBB_DEMO_PAYMENT_METHOD, withWebbPaymentWindow } from "@/server/webb/payment-simulator-policy";
import { resolveWebbGlobalSalesOpen } from "@/server/webb/public-catalog-policy";

export const runtime = "nodejs";

const schema = z.object({
  items: z.array(z.object({ offerId: z.string().trim().min(1), examSetId: z.string().trim().min(1), quote: z.string().regex(/^[a-f0-9]{64}$/).optional() }).strict()).min(1).max(10),
}).strict();

export async function GET(request: Request) {
  const identity = await getWebbStudentIdentity(request);
  if (!identity) return Response.json({ ok: false, error: "Authentication required" }, { status: 401 });
  const orderRef = new URL(request.url).searchParams.get("ref");
  if (orderRef !== null && (!orderRef || orderRef !== orderRef.trim() || orderRef.length > 128)) {
    return Response.json({ ok: false, error: "เลขคำสั่งซื้อไม่ถูกต้อง" }, { status: 400 });
  }
  const demoExamSetId = readWebbPublicDemoExamSetId(process.env);
  const localSimulatorEnabled = demoExamSetId === null && isWebbPaymentSimulatorEnabled(process.env, identity.student.id);
  try {
    const [orders, salesSetting] = await Promise.all([
      webbPrisma.webbOrder.findMany({
        where: { studentId: identity.student.id, ...(orderRef === null ? {} : { orderRef }) },
        include: { items: true, purchases: { select: { id: true, productId: true, examSetId: true, examVersionId: true, setName: true, manifestHash: true, versionBindingStatus: true, examStatus: true, revocation: { select: { id: true } } } }, bundle: true },
        orderBy: { createdAt: "desc" },
      }),
      demoExamSetId ? webbPrisma.webbSystemSetting.findUnique({ where: { settingKey: "sales" }, select: { value: true } }) : null,
    ]);
    const demoOpen = demoExamSetId !== null && resolveWebbGlobalSalesOpen(true, salesSetting?.value);
    const data = orders.map((order) => withWebbPaymentWindow(order, localSimulatorEnabled ||
      (demoOpen && isWebbPublicDemoOrder(order, demoExamSetId))));
    return Response.json({ ok: true, data, simulatorEnabled: localSimulatorEnabled || demoOpen, serverTime: new Date() }, { headers: { "Cache-Control": "private, no-store" } });
  } catch {
    return Response.json({ ok: false, error: "ไม่สามารถโหลดประวัติคำสั่งซื้อได้" }, { status: 503 });
  }
}

export async function POST(request: Request) {
  if (!isSameOriginMutation(request)) return Response.json({ ok: false, error: "คำขอไม่ถูกต้อง" }, { status: 403 });
  const identity = await getWebbStudentIdentity(request);
  if (!identity) return Response.json({ ok: false, error: "Authentication required" }, { status: 401 });
  const demoExamSetId = readWebbPublicDemoExamSetId(process.env);
  const localSimulatorEnabled = demoExamSetId === null && isWebbPaymentSimulatorEnabled(process.env, identity.student.id);
  const orderResponse = <T extends Parameters<typeof isWebbPublicDemoOrder>[0] & { createdAt: Date }>(order: T, replayed: boolean) => {
    const simulatorEnabled = localSimulatorEnabled || isWebbPublicDemoOrder(order, demoExamSetId);
    return Response.json({
      ok: true, data: withWebbPaymentWindow(order, simulatorEnabled), replayed, simulatorEnabled, serverTime: new Date(),
    }, { status: replayed ? 200 : 201, headers: { "Cache-Control": "private, no-store" } });
  };
  const idempotencyKey = request.headers.get("idempotency-key");
  if (!idempotencyKey || idempotencyKey.length > 200 || idempotencyKey.trim() !== idempotencyKey || /[\u0000-\u001f\u007f]/.test(idempotencyKey)) {
    return Response.json({ ok: false, error: "กรุณาระบุ Idempotency Key ที่ถูกต้อง" }, { status: 400 });
  }
  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return Response.json({ ok: false, error: "กรุณาระบุ Offer และ Exam Set ที่ต้องการซื้อ" }, { status: 400 });
  const items = normalizeWebbOrderItems(parsed.data.items);
  if (demoExamSetId !== null && (items.length !== 1 || items[0].examSetId !== demoExamSetId)) {
    return Response.json({ ok: false, error: "ซื้อแบบ Demo ได้เฉพาะชุดที่กำหนด" }, { status: 409 });
  }
  const quoteBySelection = new Map(parsed.data.items.map((item) => [JSON.stringify([item.offerId, item.examSetId]), item.quote]));
  const unique = new Set(items.map((item) => `${item.offerId}\0${item.examSetId}`));
  if (unique.size !== parsed.data.items.length) return Response.json({ ok: false, error: "รายการซื้อซ้ำในคำสั่งซื้อเดียว" }, { status: 400 });
  const orderRef = webbOrderRefForIdempotency(identity.student.id, idempotencyKey);

  try {
    const result = await retryWebbOrderTransaction(() => webbPrisma.$transaction(async (tx) => {
      const existing = await tx.webbOrder.findFirst({
        where: { orderRef, studentId: identity.student.id },
        include: { items: true },
      });
      const existingState = inspectWebbOrderIdempotency(existing, items);
      if (existingState === "conflict") throw new Error("IDEMPOTENCY_CONFLICT");
      if (existingState === "replay") return { order: existing!, replayed: true };

      const catalog = await readWebbCatalog(tx);
      const selections = items.map((item) => {
        const row = catalog.data.find((entry) => entry.offer.id === item.offerId && entry.examSet.id === item.examSetId);
        const quote = quoteBySelection.get(JSON.stringify([item.offerId, item.examSetId]));
        if ((quote !== undefined || row?.offer.hasClosedParts) &&
          (!row?.readiness.purchasable || !row.examVersion || quote !== row.offer.quote)) {
          throw new Error("ORDER_PART_SCOPE_CHANGED");
        }
        if (!row || !row.readiness.purchasable || !row.examVersion) {
          throw new Error(`OFFER_NOT_PURCHASABLE:${row?.readiness.reasons.join("; ") || "Offer หรือ Exam Set ไม่พบใน Catalog"}`);
        }
        return row;
      });

      for (const row of selections) {
        const alreadyPurchased = await tx.webbPurchase.findFirst({
          where: {
            studentId: identity.student.id,
            revocation: null,
            OR: [
              { offerId: row.offer.id, examSetId: row.examSet.id },
              { examSetId: row.examSet.id },
              { examVersionId: row.examVersion!.id },
              { productId: row.product.id, setName: row.examSet.name },
            ],
          },
          select: { id: true, subjectTitle: true, setName: true },
        });
        if (alreadyPurchased) {
          throw new Error(`ALREADY_PURCHASED:คุณมีสิทธิ์สอบรายการ ${row.offer.name} (ชุด ${row.examSet.name}) แล้ว ไม่สามารถซื้อซ้ำได้`);
        }
      }

      const baseAmount = Math.round(selections.reduce((total, row) => total + row.offer.price, 0) * 100) / 100;
      const chargedAmount = Math.round(selections.reduce((total, row) => total + row.offer.payPrice, 0) * 100) / 100;
      if (!Number.isFinite(baseAmount) || baseAmount <= 0 || !Number.isFinite(chargedAmount) || chargedAmount <= 0) throw new Error("INVALID_SERVER_PRICE");
      const now = new Date();
      const created = await tx.webbOrder.create({
        data: {
          orderRef,
          studentId: identity.student.id,
          baseAmount,
          chargedAmount,
          currencyCode: "THB",
          paymentMethod: localSimulatorEnabled || demoExamSetId !== null ? WEBB_DEMO_PAYMENT_METHOD : "ยังไม่ได้เลือกช่องทางชำระเงิน",
          status: "PENDING",
          createdAt: now,
          day: webbBangkokDay(now),
          items: { create: selections.map((row) => ({
            productId: row.product.id,
            title: row.offer.name,
            price: row.offer.price,
            setId: row.examSet.name,
            offerId: row.offer.id,
            examSetId: row.examSet.id,
            examVersionId: row.examVersion!.id,
            manifestHash: row.examVersion!.manifestHash,
            requiredPartIds: [...row.offer.requiredParts].sort(),
          })) },
        },
        include: { items: true },
      });
      return { order: created, replayed: false };
    }, { isolationLevel: "Serializable" }));
    return orderResponse(result.order, result.replayed);
  } catch (error) {
    if (error instanceof Error && error.message.startsWith("ALREADY_PURCHASED:")) {
      return Response.json({ ok: false, error: error.message.slice("ALREADY_PURCHASED:".length) }, { status: 409 });
    }
    if (error instanceof Error && error.message === "ORDER_PART_SCOPE_CHANGED") {
      return Response.json({ ok: false, code: error.message, error: "รายละเอียดชุดสอบมีการเปลี่ยนแปลง กรุณาตรวจสอบรายการล่าสุดก่อนยืนยันซื้อ" }, { status: 409 });
    }
    if (error instanceof Error && error.message === "IDEMPOTENCY_CONFLICT") {
      return Response.json({ ok: false, error: "Idempotency Key นี้ถูกใช้กับรายการซื้ออื่นแล้ว" }, { status: 409 });
    }
    if (error instanceof Error && error.message.startsWith("OFFER_NOT_PURCHASABLE:")) {
      return Response.json({ ok: false, error: error.message.slice("OFFER_NOT_PURCHASABLE:".length) }, { status: 409 });
    }
    if (error instanceof Error && error.message === "INVALID_SERVER_PRICE") return Response.json({ ok: false, error: "ราคาใน Offer ไม่ถูกต้อง" }, { status: 409 });
    const serializationConflict = isSerializationConflict(error);
    if (serializationConflict || (typeof error === "object" && error !== null && "code" in error && error.code === "P2002")) {
      try {
        const existing = await webbPrisma.webbOrder.findFirst({
          where: { orderRef, studentId: identity.student.id },
          include: { items: true },
        });
        const existingState = inspectWebbOrderIdempotency(existing, items);
        if (existingState === "replay" && existing) return orderResponse(existing, true);
        if (existingState === "conflict") return Response.json({ ok: false, error: "Idempotency Key นี้ถูกใช้กับรายการซื้ออื่นแล้ว" }, { status: 409 });
      } catch {
        // Preserve the standard unavailable response when the race winner cannot be read.
      }
    }
    if (serializationConflict) {
      return Response.json({ ok: false, error: "Catalog เปลี่ยนระหว่างสร้าง Order กรุณาตรวจสอบแล้วลองใหม่" }, { status: 409 });
    }
    return Response.json({ ok: false, error: "ไม่สามารถสร้างคำสั่งซื้อได้ในขณะนี้" }, { status: 503 });
  }
}
