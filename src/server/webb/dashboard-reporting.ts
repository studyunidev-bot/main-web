const BANGKOK_UTC_OFFSET_MS = 7 * 60 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;

export function webbBangkokDay(date: Date): string {
  return new Date(date.getTime() + BANGKOK_UTC_OFFSET_MS).toISOString().slice(0, 10);
}

function parseCalendarDay(value: string): number {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) throw new Error("Invalid dashboard date");

  const timestamp = Date.parse(`${value}T00:00:00.000Z`);
  if (!Number.isFinite(timestamp) || new Date(timestamp).toISOString().slice(0, 10) !== value) {
    throw new Error("Invalid dashboard date");
  }
  return timestamp;
}

export function dashboardPeriodMetrics(input: {
  orderCount: number;
  paidItemCount: number;
  paidChargedAmount: number;
  distinctSkuCount: number;
}): { gmv: number; units: number; sku: number; orders: number } {
  return {
    gmv: input.paidChargedAmount,
    units: input.paidItemCount,
    sku: input.distinctSkuCount,
    orders: input.orderCount,
  };
}

/** Convert inclusive Asia/Bangkok calendar dates to UTC [from, toExclusive) instants. */
export function dashboardDateRangeUtc(from?: string, to?: string): {
  from: Date | undefined;
  toExclusive: Date | undefined;
} {
  const fromDay = from === undefined ? undefined : parseCalendarDay(from);
  const toDay = to === undefined ? undefined : parseCalendarDay(to);
  if (fromDay !== undefined && toDay !== undefined && fromDay > toDay) {
    throw new Error("Invalid dashboard date range");
  }

  return {
    from: fromDay === undefined ? undefined : new Date(fromDay - BANGKOK_UTC_OFFSET_MS),
    toExclusive: toDay === undefined ? undefined : new Date(toDay + DAY_MS - BANGKOK_UTC_OFFSET_MS),
  };
}
