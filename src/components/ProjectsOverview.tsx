import { ArrowUpRight, FileDown, Plus } from 'lucide-react';
import type { ProjectOverviewItem } from '../types/order';
import { dmy, fmt } from '../lib/format';

interface ProjectsOverviewProps {
  items: ProjectOverviewItem[];
  loading: boolean;
  exportingPdfId: string | null;
  onOpenProject: (projectId: string) => void;
  onExportProjectPdf: (item: ProjectOverviewItem) => void;
  onExportOverviewPdf: () => void;
  onCreateFirstProject: () => void;
}

export function ProjectsOverview({
  items,
  loading,
  exportingPdfId,
  onOpenProject,
  onExportProjectPdf,
  onExportOverviewPdf,
  onCreateFirstProject,
}: ProjectsOverviewProps) {
  const totals = items.reduce(
    (acc, item) => ({
      orders: acc.orders + item.summary.orders,
      cod: acc.cod + item.summary.totalCod,
      profit: acc.profit + item.summary.totalProfit,
      dc: acc.dc + item.summary.totalDc,
      charge: acc.charge + item.summary.codCharge,
      net: acc.net + item.summary.netProfit,
    }),
    { orders: 0, cod: 0, profit: 0, dc: 0, charge: 0, net: 0 }
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="space-y-1">
          <h1 className="text-2xl font-bold tracking-tight text-[#ece8f5]">
            All Projects
          </h1>
          <p className="text-sm text-[#958bab]">
            {items.length} {items.length === 1 ? 'sheet' : 'sheets'} ·{' '}
            <span className="font-mono-num">{totals.orders}</span> total orders · Combined Net
            Profit <span className="font-mono-num text-[#a78bfa]">{fmt(totals.net)}</span>
          </p>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          {items.length > 0 && (
            <button
              type="button"
              onClick={onExportOverviewPdf}
              disabled={exportingPdfId === 'overview'}
              className="inline-flex items-center gap-2 px-3.5 py-2 rounded-md bg-[#1a1624] border border-[#332b47] text-sm font-medium text-[#ece8f5] hover:bg-[#241e34] disabled:opacity-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <FileDown className="w-4 h-4 text-[#a78bfa]" />
              {exportingPdfId === 'overview' ? 'Exporting PDF…' : 'Export PDF'}
            </button>
          )}
          <button
            type="button"
            onClick={onCreateFirstProject}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-md bg-[#a78bfa] text-[#12101a] text-sm font-semibold hover:bg-[#c4b5fd] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            New project
          </button>
        </div>
      </div>

      {loading ? (
        <div className="border border-[#332b47] rounded-lg bg-[#1a1624] divide-y divide-[#332b47]">
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="h-12 px-4 flex items-center gap-6 animate-pulse">
              <div className="h-3.5 w-32 rounded bg-[#2a2240]" />
              <div className="h-3.5 w-20 rounded bg-[#2a2240]" />
              <div className="h-3.5 flex-1 rounded bg-[#2a2240]" />
            </div>
          ))}
        </div>
      ) : items.length === 0 ? (
        <div className="border border-[#332b47] rounded-lg bg-[#1a1624] p-10 text-center space-y-4">
          <div className="space-y-1">
            <h2 className="text-base font-semibold text-[#ece8f5]">No order sheets yet</h2>
            <p className="text-sm text-[#958bab]">
              Create your first Shaj Kotha project to start recording COD orders.
            </p>
          </div>
          <button
            type="button"
            onClick={onCreateFirstProject}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-md bg-[#a78bfa] text-[#12101a] text-sm font-semibold hover:bg-[#c4b5fd] transition-colors whitespace-nowrap cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            Create first project
          </button>
        </div>
      ) : (
        <div className="border border-[#332b47] rounded-lg overflow-hidden bg-[#1e1929]">
          <div className="overflow-x-auto sheet-scroll">
            <table className="w-full min-w-[920px] border-collapse">
              <thead>
                <tr className="bg-[#2a2240] border-b border-[#332b47] text-[11px] font-semibold text-[#c6bed9]">
                  <th className="px-4 py-2.5 text-left">Project</th>
                  <th className="px-3 py-2.5 text-left">Boost No</th>
                  <th className="px-3 py-2.5 text-left">USD</th>
                  <th className="px-3 py-2.5 text-left">Dates</th>
                  <th className="px-3 py-2.5 text-right">Orders</th>
                  <th className="px-3 py-2.5 text-right">Total COD</th>
                  <th className="px-3 py-2.5 text-right">Total Profit</th>
                  <th className="px-3 py-2.5 text-right">Total D.C</th>
                  <th className="px-3 py-2.5 text-right">COD Charge</th>
                  <th className="px-3 py-2.5 text-right">Net Profit</th>
                  <th className="px-3 py-2.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#332b47]">
                {items.map((item) => {
                  const { project, summary } = item;
                  const dateRange = [
                    project.start ? dmy(project.start) : '',
                    project.end ? dmy(project.end) : '',
                  ]
                    .filter(Boolean)
                    .join(' – ');

                  return (
                    <tr
                      key={project.id}
                      onClick={() => onOpenProject(project.id)}
                      className="hover:bg-[#241e34] transition-colors cursor-pointer"
                    >
                      <td className="px-4 py-3 text-sm font-medium text-[#ece8f5]">
                        {project.name}
                      </td>
                      <td className="px-3 py-3 text-xs font-mono-num text-[#c6bed9]">
                        {project.boost || '—'}
                      </td>
                      <td className="px-3 py-3 text-xs font-mono-num text-[#c6bed9]">
                        {project.usd || '—'}
                      </td>
                      <td className="px-3 py-3 text-xs font-mono-num text-[#958bab] whitespace-nowrap">
                        {dateRange || '—'}
                      </td>
                      <td className="px-3 py-3 text-right text-sm font-mono-num text-[#ece8f5]">
                        {summary.orders}
                      </td>
                      <td className="px-3 py-3 text-right text-sm font-mono-num text-[#ece8f5]">
                        {fmt(summary.totalCod)}
                      </td>
                      <td
                        className={`px-3 py-3 text-right text-sm font-mono-num font-medium ${
                          summary.totalProfit > 0
                            ? 'text-[#4ade80]'
                            : summary.totalProfit < 0
                            ? 'text-[#f87171]'
                            : 'text-[#ece8f5]'
                        }`}
                      >
                        {fmt(summary.totalProfit)}
                      </td>
                      <td className="px-3 py-3 text-right text-sm font-mono-num text-[#c6bed9]">
                        {fmt(summary.totalDc)}
                      </td>
                      <td className="px-3 py-3 text-right text-sm font-mono-num text-[#c6bed9]">
                        {fmt(summary.codCharge)}
                      </td>
                      <td
                        className={`px-3 py-3 text-right text-sm font-mono-num font-semibold ${
                          summary.netProfit > 0
                            ? 'text-[#4ade80]'
                            : summary.netProfit < 0
                            ? 'text-[#f87171]'
                            : 'text-[#a78bfa]'
                        }`}
                      >
                        {fmt(summary.netProfit)}
                      </td>
                      <td className="px-3 py-3 text-right">
                        <div className="inline-flex items-center gap-3">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              onExportProjectPdf(item);
                            }}
                            disabled={exportingPdfId === project.id}
                            className="inline-flex items-center gap-1 text-xs font-medium text-[#c6bed9] hover:text-[#ece8f5] disabled:opacity-50 whitespace-nowrap cursor-pointer"
                            title={`Export ${project.name} as PDF`}
                          >
                            <FileDown className="w-3.5 h-3.5 text-[#a78bfa]" />
                            {exportingPdfId === project.id ? '…' : 'PDF'}
                          </button>
                          <span className="inline-flex items-center gap-1 text-xs font-medium text-[#a78bfa] whitespace-nowrap">
                            Open
                            <ArrowUpRight className="w-3.5 h-3.5" />
                          </span>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
              <tfoot>
                <tr className="bg-[#2a2240] border-t border-[#332b47] text-sm font-semibold">
                  <td colSpan={4} className="px-4 py-3 text-[#c6bed9]">
                    Combined total
                  </td>
                  <td className="px-3 py-3 text-right font-mono-num text-[#ece8f5]">
                    {totals.orders}
                  </td>
                  <td className="px-3 py-3 text-right font-mono-num text-[#ece8f5]">
                    {fmt(totals.cod)}
                  </td>
                  <td
                    className={`px-3 py-3 text-right font-mono-num ${
                      totals.profit > 0
                        ? 'text-[#4ade80]'
                        : totals.profit < 0
                        ? 'text-[#f87171]'
                        : 'text-[#ece8f5]'
                    }`}
                  >
                    {fmt(totals.profit)}
                  </td>
                  <td className="px-3 py-3 text-right font-mono-num text-[#ece8f5]">
                    {fmt(totals.dc)}
                  </td>
                  <td className="px-3 py-3 text-right font-mono-num text-[#ece8f5]">
                    {fmt(totals.charge)}
                  </td>
                  <td className="px-3 py-3 text-right font-mono-num text-[#a78bfa]">
                    {fmt(totals.net)}
                  </td>
                  <td />
                </tr>
              </tfoot>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
