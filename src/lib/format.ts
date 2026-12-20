import type { ComputedRowMetrics, OrderRow, OrderRowFields, SheetSummary } from '../types/order';

export function todayIso(): string {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function num(value: string | number | null | undefined): number {
  const parsed = typeof value === 'number' ? value : parseFloat(String(value ?? ''));
  return Number.isFinite(parsed) ? parsed : 0;
}

export function fmt(value: number): string {
  return value.toLocaleString('en-IN', { maximumFractionDigits: 2 });
}

export function dmy(value: string | null | undefined): string {
  if (!value) return '';
  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    const [y, m, d] = value.split('-');
    return `${d}/${m}/${y}`;
  }
  return value;
}

export function hasOrderData(row: Pick<OrderRowFields, 'inv' | 'name' | 'addr' | 'cod' | 'prod' | 'sell' | 'cost' | 'dc'>): boolean {
  return Boolean(
    row.inv ||
      row.name ||
      row.addr ||
      row.cod ||
      row.prod ||
      row.sell ||
      row.cost ||
      row.dc
  );
}

/**
 * Computes running totals and summary strip using the exact Shaj Kotha accounting formula:
 * - Profit = Sell - Cost
 * - COD Charge = 1% of Total COD
 * - Net Profit = Total COD - Total D.C - COD Charge
 */
export function computeSheetMetrics(rows: OrderRow[]): {
  byId: Record<string, ComputedRowMetrics>;
  summary: SheetSummary;
} {
  const byId: Record<string, ComputedRowMetrics> = {};
  let runningCod = 0;
  let runningProfit = 0;
  let runningDc = 0;
  let totalSell = 0;
  let totalCost = 0;
  let orders = 0;

  for (const row of rows) {
    const hasData = hasOrderData(row);
    if (hasData) orders += 1;

    const hasProfit = row.sell !== '' || row.cost !== '';
    const profit = num(row.sell) - num(row.cost);

    runningCod += num(row.cod);
    runningProfit += profit;
    runningDc += num(row.dc);
    totalSell += num(row.sell);
    totalCost += num(row.cost);

    byId[row.id] = {
      hasData,
      hasProfit,
      profit,
      runningCod,
      runningProfit,
      runningDc,
    };
  }

  const codCharge = runningCod * 0.01;
  const netProfit = runningCod - runningDc - codCharge;

  return {
    byId,
    summary: {
      orders,
      totalCod: runningCod,
      totalSell,
      totalCost,
      totalProfit: runningProfit,
      totalDc: runningDc,
      codCharge,
      netProfit,
    },
  };
}
