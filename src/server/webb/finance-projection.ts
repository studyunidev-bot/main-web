import { Prisma } from "@prisma/client";
import { WEBB_DEMO_PAYMENT_METHOD } from "./payment-simulator-policy";

const financeLifecycleKeys = [
  "cancelledAfterPayment", "cancelledWithoutPaymentRecord", "refunded",
  "refundPendingSettlement", "simulatedPaid",
] as const;

type FinanceLifecycleKey = typeof financeLifecycleKeys[number];
export type FinanceLifecycle = Record<FinanceLifecycleKey, { count: number; amount: number }>;
type FinanceLifecycleRow = { kind: FinanceLifecycleKey; count: number; amount: number };

export function financeLifecycleQuery(from?: string, to?: string) {
  return Prisma.sql`
    WITH orders AS (
      SELECT o.status, o."chargedAmount", o."paymentMethod" = ${WEBB_DEMO_PAYMENT_METHOD} AS "simulated",
        d.status AS "refundStatus", d.amount AS "refundAmount",
        o."paidAt" IS NOT NULL OR EXISTS (
          SELECT 1 FROM webb_purchases p WHERE p."orderId" = o.id
        ) AS "hasPaymentRecord"
      FROM webb_orders o
      LEFT JOIN webb_refund_decisions d ON d."orderId" = o.id
      WHERE TRUE
      ${from ? Prisma.sql`AND o.day >= ${from}` : Prisma.empty}
      ${to ? Prisma.sql`AND o.day <= ${to}` : Prisma.empty}
    )
    SELECT state.kind, COUNT(*)::int AS count, SUM(state.amount)::float8 AS amount
    FROM orders
    CROSS JOIN LATERAL (VALUES
      ('cancelledAfterPayment', NOT "simulated" AND status = 'CANCELLED' AND "hasPaymentRecord", "chargedAmount"),
      ('cancelledWithoutPaymentRecord', NOT "simulated" AND status = 'CANCELLED' AND NOT "hasPaymentRecord", "chargedAmount"),
      ('refunded', NOT "simulated" AND status = 'REFUNDED', "chargedAmount"),
      ('refundPendingSettlement', NOT "simulated" AND status = 'PAID' AND "refundStatus" = 'AUTHORIZED_PENDING_SETTLEMENT', "refundAmount"),
      ('simulatedPaid', "simulated" AND status = 'PAID', "chargedAmount")
    ) AS state(kind, included, amount)
    WHERE state.included GROUP BY state.kind
  `;
}

export function projectFinanceLifecycle(rows: readonly FinanceLifecycleRow[]): FinanceLifecycle {
  const byKind = new Map(rows.map(({ kind, count, amount }) => [kind, { count, amount }]));
  return Object.fromEntries(financeLifecycleKeys.map((key) => [key, byKind.get(key) ?? { count: 0, amount: 0 }])) as FinanceLifecycle;
}

export type FinanceDayGroup = {
  day: string;
  status: string;
  _count?: true | { _all?: number };
  _sum?: { chargedAmount?: number | null; baseAmount?: number | null };
};

export function projectFinanceByDay(groups: FinanceDayGroup[]) {
  const days = new Map<string, Record<string, { count: number; chargedAmount: number; baseAmount: number }>>();

  for (const group of groups) {
    const states = days.get(group.day) ?? {};
    states[group.status] = {
      count: group._count && group._count !== true ? group._count._all ?? 0 : 0,
      chargedAmount: group._sum?.chargedAmount ?? 0,
      baseAmount: group._sum?.baseAmount ?? 0,
    };
    days.set(group.day, states);
  }

  return [...days.entries()]
    .sort(([left], [right]) => left.localeCompare(right))
    .map(([day, states]) => ({ day, states }));
}
