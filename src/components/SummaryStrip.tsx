import type { SheetSummary } from '../types/order';
import { fmt } from '../lib/format';

interface SummaryStripProps {
  summary: SheetSummary;
}

export function SummaryStrip({ summary }: SummaryStripProps) {
  const cells: Array<{
    label: string;
    value: string;
    sub?: string;
    highlight?: boolean;
    tone?: 'pos' | 'neg' | 'neutral';
  }> = [
    { label: 'Orders', value: String(summary.orders) },
    { label: 'Total COD', value: fmt(summary.totalCod) },
    { label: 'Total Sell', value: fmt(summary.totalSell) },
    { label: 'Total Cost', value: fmt(summary.totalCost) },
    {
      label: 'Total Profit',
      value: fmt(summary.totalProfit),
      highlight: true,
      tone:
        summary.totalProfit > 0 ? 'pos' : summary.totalProfit < 0 ? 'neg' : 'neutral',
    },
    { label: 'Total D.C', value: fmt(summary.totalDc) },
    {
      label: 'COD Charge',
      value: fmt(summary.codCharge),
      sub: '1% of total COD',
    },
    {
      label: 'Net Profit',
      value: fmt(summary.netProfit),
      sub: 'COD − D.C − COD Charge',
      highlight: true,
      tone: summary.netProfit > 0 ? 'pos' : summary.netProfit < 0 ? 'neg' : 'neutral',
    },
  ];

  return (
    <section
      aria-label="Order sheet summary"
      className="border border-[#332b47] rounded-lg overflow-hidden bg-[#1e1929]"
    >
      <div className="grid grid-cols-2 sm:grid-cols-4 xl:grid-cols-8">
        {cells.map((cell, idx) => {
          const valueColor =
            cell.tone === 'pos'
              ? 'text-[#4ade80]'
              : cell.tone === 'neg'
              ? 'text-[#f87171]'
              : cell.highlight
              ? 'text-[#a78bfa]'
              : 'text-[#ece8f5]';

          return (
            <div
              key={cell.label}
              className={`px-3.5 py-3 ${cell.highlight ? 'bg-[#2a2240]' : ''} ${
                idx > 0 ? 'border-t sm:border-t border-[#332b47]' : ''
              } ${idx % 2 === 1 ? 'border-l border-[#332b47]' : ''} sm:border-l sm:first:border-l-0 xl:border-t-0`}
            >
              <div className="text-[11px] font-medium text-[#958bab] mb-1 whitespace-nowrap">
                {cell.label}
              </div>
              <div
                className={`text-lg font-bold font-mono-num leading-tight ${valueColor}`}
              >
                {cell.value}
              </div>
              {cell.sub && (
                <div className="text-[11px] text-[#a78bfa]/90 mt-1 leading-snug">
                  {cell.sub}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </section>
  );
}
