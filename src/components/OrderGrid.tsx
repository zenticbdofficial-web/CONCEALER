import type { KeyboardEvent } from 'react';
import { Trash2 } from 'lucide-react';
import type {
  ComputedRowMetrics,
  OrderRow,
  OrderRowEditableKey,
} from '../types/order';
import { fmt } from '../lib/format';
import { LIMITS } from '../lib/validation';

interface OrderGridProps {
  rows: OrderRow[];
  metricsById: Record<string, ComputedRowMetrics>;
  searchQuery: string;
  loading: boolean;
  onCellChange: (rowId: string, key: OrderRowEditableKey, value: string) => void;
  onCellBlur: (rowId: string) => void;
  onDeleteRow: (rowId: string) => void;
}

const HEADERS = [
  { label: 'SR', align: 'right' as const, sticky: true },
  { label: 'INV', align: 'left' as const },
  { label: 'Date', align: 'left' as const },
  { label: 'Name', align: 'left' as const },
  { label: 'Address', align: 'left' as const },
  { label: 'COD', align: 'right' as const },
  { label: 'Product', align: 'left' as const },
  { label: 'Sell', align: 'right' as const },
  { label: 'Cost', align: 'right' as const },
  { label: 'Profit', align: 'right' as const },
  { label: 'D.C', align: 'right' as const },
  { label: 'Total COD', align: 'right' as const },
  { label: 'Total Profit', align: 'right' as const },
  { label: 'Total D.C', align: 'right' as const },
  { label: '', align: 'center' as const },
];

export function OrderGrid({
  rows,
  metricsById,
  searchQuery,
  loading,
  onCellChange,
  onCellBlur,
  onDeleteRow,
}: OrderGridProps) {
  const q = searchQuery.trim().toLowerCase();
  const visibleRows = rows
    .map((row, index) => ({ row, displaySr: index + 1 }))
    .filter(({ row }) => {
      if (!q) return true;
      return (
        row.inv.toLowerCase().includes(q) ||
        row.name.toLowerCase().includes(q) ||
        row.addr.toLowerCase().includes(q) ||
        row.prod.toLowerCase().includes(q) ||
        row.date.toLowerCase().includes(q)
      );
    });

  function handleKeyDown(
    e: KeyboardEvent<HTMLInputElement>,
    visualRowIdx: number,
    colKey: OrderRowEditableKey
  ) {
    if (e.key === 'Enter') {
      e.preventDefault();
      const next = document.querySelector<HTMLInputElement>(
        `input[data-row="${visualRowIdx + 1}"][data-col="${colKey}"]`
      );
      if (next) {
        next.focus();
        next.select?.();
      } else {
        e.currentTarget.blur();
      }
    }
  }

  if (loading) {
    return (
      <div className="border border-[#332b47] rounded-lg overflow-hidden bg-[#1e1929]">
        <div className="h-9 bg-[#2a2240] border-b border-[#332b47]" />
        <div className="divide-y divide-[#332b47]">
          {Array.from({ length: 6 }).map((_, idx) => (
            <div key={idx} className="h-10 px-4 flex items-center gap-4 animate-pulse">
              <div className="h-3 w-8 rounded bg-[#2a2240]" />
              <div className="h-3 w-20 rounded bg-[#2a2240]" />
              <div className="h-3 w-24 rounded bg-[#2a2240]" />
              <div className="h-3 w-36 rounded bg-[#2a2240]" />
              <div className="h-3 flex-1 rounded bg-[#2a2240]" />
              <div className="h-3 w-16 rounded bg-[#2a2240]" />
            </div>
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="border border-[#332b47] rounded-lg overflow-hidden bg-[#1e1929]">
      <div className="overflow-x-auto sheet-scroll">
        <table className="w-full min-w-[1340px] border-collapse">
          <thead>
            <tr className="bg-[#2a2240] border-b border-[#332b47]">
              {HEADERS.map((h, idx) => (
                <th
                  key={idx}
                  className={`px-2 py-2.5 text-[11px] font-semibold tracking-wide text-[#c6bed9] whitespace-nowrap border-r last:border-r-0 border-[#332b47] ${
                    h.align === 'right'
                      ? 'text-right'
                      : h.align === 'center'
                      ? 'text-center w-10'
                      : 'text-left'
                  } ${
                    h.sticky
                      ? 'sticky left-0 z-20 bg-[#2a2240] w-11'
                      : ''
                  }`}
                >
                  {h.label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-[#332b47]">
            {visibleRows.length === 0 ? (
              <tr>
                <td
                  colSpan={15}
                  className="py-10 px-4 text-center text-sm text-[#958bab] bg-[#1e1929]"
                >
                  {q
                    ? `No orders match "${searchQuery.trim()}".`
                    : 'This sheet has no rows yet. Click "+ Add row" below to start entering orders.'}
                </td>
              </tr>
            ) : (
              visibleRows.map(({ row, displaySr }, visualIdx) => {
                const m = metricsById[row.id];
                const profitColor = !m?.hasProfit
                  ? 'text-[#958bab]'
                  : m.profit > 0
                  ? 'text-[#4ade80]'
                  : m.profit < 0
                  ? 'text-[#f87171]'
                  : 'text-[#ece8f5]';

                return (
                  <tr
                    key={row.id}
                    className="group bg-[#1e1929] hover:bg-[#231d32] transition-colors"
                  >
                    <td className="sticky left-0 z-10 bg-[#1e1929] group-hover:bg-[#231d32] px-2.5 py-2 text-right text-xs font-mono-num text-[#958bab] border-r border-[#332b47] transition-colors">
                      {displaySr}
                    </td>

                    <td className="p-0 border-r border-[#332b47]">
                      <input
                        data-row={visualIdx}
                        data-col="inv"
                        type="text"
                        maxLength={LIMITS.invMax}
                        value={row.inv}
                        aria-label={`Row ${displaySr} invoice`}
                        onChange={(e) => onCellChange(row.id, 'inv', e.target.value)}
                        onBlur={() => onCellBlur(row.id)}
                        onKeyDown={(e) => handleKeyDown(e, visualIdx, 'inv')}
                        className="w-full min-w-[78px] px-2 py-2 bg-transparent text-[13px] font-mono-num text-[#ece8f5] focus:bg-[#12101a] focus:outline-none focus:ring-1 focus:ring-inset focus:ring-[#a78bfa]"
                      />
                    </td>

                    <td className="p-0 border-r border-[#332b47]">
                      <input
                        data-row={visualIdx}
                        data-col="date"
                        type="date"
                        value={row.date}
                        aria-label={`Row ${displaySr} date`}
                        onChange={(e) => onCellChange(row.id, 'date', e.target.value)}
                        onBlur={() => onCellBlur(row.id)}
                        onKeyDown={(e) => handleKeyDown(e, visualIdx, 'date')}
                        className="w-full min-w-[132px] px-2 py-2 bg-transparent text-[13px] font-mono-num text-[#ece8f5] focus:bg-[#12101a] focus:outline-none focus:ring-1 focus:ring-inset focus:ring-[#a78bfa]"
                      />
                    </td>

                    <td className="p-0 border-r border-[#332b47]">
                      <input
                        data-row={visualIdx}
                        data-col="name"
                        type="text"
                        maxLength={LIMITS.customerNameMax}
                        value={row.name}
                        aria-label={`Row ${displaySr} customer name`}
                        onChange={(e) => onCellChange(row.id, 'name', e.target.value)}
                        onBlur={() => onCellBlur(row.id)}
                        onKeyDown={(e) => handleKeyDown(e, visualIdx, 'name')}
                        className="w-full min-w-[120px] px-2 py-2 bg-transparent text-[13px] text-[#ece8f5] focus:bg-[#12101a] focus:outline-none focus:ring-1 focus:ring-inset focus:ring-[#a78bfa]"
                      />
                    </td>

                    <td className="p-0 border-r border-[#332b47]">
                      <input
                        data-row={visualIdx}
                        data-col="addr"
                        type="text"
                        maxLength={LIMITS.addrMax}
                        value={row.addr}
                        aria-label={`Row ${displaySr} address`}
                        onChange={(e) => onCellChange(row.id, 'addr', e.target.value)}
                        onBlur={() => onCellBlur(row.id)}
                        onKeyDown={(e) => handleKeyDown(e, visualIdx, 'addr')}
                        className="w-full min-w-[165px] px-2 py-2 bg-transparent text-[13px] text-[#ece8f5] focus:bg-[#12101a] focus:outline-none focus:ring-1 focus:ring-inset focus:ring-[#a78bfa]"
                      />
                    </td>

                    <td className="p-0 border-r border-[#332b47]">
                      <input
                        data-row={visualIdx}
                        data-col="cod"
                        type="text"
                        inputMode="decimal"
                        maxLength={LIMITS.numericMax}
                        value={row.cod}
                        aria-label={`Row ${displaySr} COD amount`}
                        onChange={(e) => onCellChange(row.id, 'cod', e.target.value)}
                        onBlur={() => onCellBlur(row.id)}
                        onKeyDown={(e) => handleKeyDown(e, visualIdx, 'cod')}
                        className="w-full min-w-[82px] px-2 py-2 bg-transparent text-right text-[13px] font-mono-num text-[#ece8f5] focus:bg-[#12101a] focus:outline-none focus:ring-1 focus:ring-inset focus:ring-[#a78bfa]"
                      />
                    </td>

                    <td className="p-0 border-r border-[#332b47]">
                      <input
                        data-row={visualIdx}
                        data-col="prod"
                        type="text"
                        maxLength={LIMITS.prodMax}
                        value={row.prod}
                        aria-label={`Row ${displaySr} product`}
                        onChange={(e) => onCellChange(row.id, 'prod', e.target.value)}
                        onBlur={() => onCellBlur(row.id)}
                        onKeyDown={(e) => handleKeyDown(e, visualIdx, 'prod')}
                        className="w-full min-w-[140px] px-2 py-2 bg-transparent text-[13px] text-[#ece8f5] focus:bg-[#12101a] focus:outline-none focus:ring-1 focus:ring-inset focus:ring-[#a78bfa]"
                      />
                    </td>

                    <td className="p-0 border-r border-[#332b47]">
                      <input
                        data-row={visualIdx}
                        data-col="sell"
                        type="text"
                        inputMode="decimal"
                        maxLength={LIMITS.numericMax}
                        value={row.sell}
                        aria-label={`Row ${displaySr} sell price`}
                        onChange={(e) => onCellChange(row.id, 'sell', e.target.value)}
                        onBlur={() => onCellBlur(row.id)}
                        onKeyDown={(e) => handleKeyDown(e, visualIdx, 'sell')}
                        className="w-full min-w-[82px] px-2 py-2 bg-transparent text-right text-[13px] font-mono-num text-[#ece8f5] focus:bg-[#12101a] focus:outline-none focus:ring-1 focus:ring-inset focus:ring-[#a78bfa]"
                      />
                    </td>

                    <td className="p-0 border-r border-[#332b47]">
                      <input
                        data-row={visualIdx}
                        data-col="cost"
                        type="text"
                        inputMode="decimal"
                        maxLength={LIMITS.numericMax}
                        value={row.cost}
                        aria-label={`Row ${displaySr} cost price`}
                        onChange={(e) => onCellChange(row.id, 'cost', e.target.value)}
                        onBlur={() => onCellBlur(row.id)}
                        onKeyDown={(e) => handleKeyDown(e, visualIdx, 'cost')}
                        className="w-full min-w-[82px] px-2 py-2 bg-transparent text-right text-[13px] font-mono-num text-[#ece8f5] focus:bg-[#12101a] focus:outline-none focus:ring-1 focus:ring-inset focus:ring-[#a78bfa]"
                      />
                    </td>

                    <td
                      className={`px-2.5 py-2 text-right text-[13px] font-mono-num font-medium whitespace-nowrap border-r border-[#332b47] bg-[#191524]/70 ${profitColor}`}
                    >
                      {m?.hasProfit ? fmt(m.profit) : ''}
                    </td>

                    <td className="p-0 border-r border-[#332b47]">
                      <input
                        data-row={visualIdx}
                        data-col="dc"
                        type="text"
                        inputMode="decimal"
                        maxLength={LIMITS.numericMax}
                        value={row.dc}
                        aria-label={`Row ${displaySr} delivery charge`}
                        onChange={(e) => onCellChange(row.id, 'dc', e.target.value)}
                        onBlur={() => onCellBlur(row.id)}
                        onKeyDown={(e) => handleKeyDown(e, visualIdx, 'dc')}
                        className="w-full min-w-[72px] px-2 py-2 bg-transparent text-right text-[13px] font-mono-num text-[#ece8f5] focus:bg-[#12101a] focus:outline-none focus:ring-1 focus:ring-inset focus:ring-[#a78bfa]"
                      />
                    </td>

                    <td className="px-2.5 py-2 text-right text-[13px] font-mono-num text-[#c6bed9] whitespace-nowrap border-r border-[#332b47] bg-[#191524]/70">
                      {row.cod !== '' && m ? fmt(m.runningCod) : ''}
                    </td>

                    <td className="px-2.5 py-2 text-right text-[13px] font-mono-num text-[#c6bed9] whitespace-nowrap border-r border-[#332b47] bg-[#191524]/70">
                      {m?.hasProfit ? fmt(m.runningProfit) : ''}
                    </td>

                    <td className="px-2.5 py-2 text-right text-[13px] font-mono-num text-[#c6bed9] whitespace-nowrap border-r border-[#332b47] bg-[#191524]/70">
                      {row.dc !== '' && m ? fmt(m.runningDc) : ''}
                    </td>

                    <td className="px-1 py-1 text-center w-10">
                      <button
                        type="button"
                        onClick={() => onDeleteRow(row.id)}
                        title={`Delete row ${displaySr}`}
                        aria-label={`Delete row ${displaySr}`}
                        className="p-1.5 rounded text-[#6f6685] hover:text-[#f87171] hover:bg-[#2a2240] transition-colors cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
