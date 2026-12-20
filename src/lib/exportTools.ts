import html2canvas from 'html2canvas';
import { jsPDF } from 'jspdf';
import type { OrderProject, OrderRow, ProjectOverviewItem } from '../types/order';
import { computeSheetMetrics, dmy, fmt, hasOrderData, num } from './format';

function esc(value: string | number | null | undefined): string {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function safeFileName(name: string): string {
  return (name || 'project').replace(/[\\/:*?"<>|]+/g, '-').trim() || 'project';
}

/**
 * Renders an isolated hex-only offscreen HTML container to a multi-page A4 landscape PDF.
 * In html2canvas's cloned document we remove Tailwind v4 <style> blocks that use oklch()/color-mix()
 * so html2canvas v1.4.1 never throws an unsupported color function error.
 */
async function renderHtmlToLandscapePdf(html: string, filename: string): Promise<void> {
  const host = document.createElement('div');
  host.id = 'sk-pdf-export-root';
  host.style.cssText =
    'position:fixed;left:0;top:0;width:1500px;background:#ffffff;color:#111111;padding:28px;font:15px/1.4 "Plus Jakarta Sans","Hind Siliguri",system-ui,sans-serif;z-index:-1;pointer-events:none;opacity:0;';
  host.innerHTML = html;

  try {
    document.body.appendChild(host);
    if (document.fonts?.ready) {
      await document.fonts.ready;
    }

    const canvas = await html2canvas(host, {
      scale: 2,
      backgroundColor: '#ffffff',
      useCORS: true,
      logging: false,
      width: 1500,
      windowWidth: 1500,
      onclone: (clonedDoc) => {
        // Strip stylesheets containing Tailwind v4 modern color syntax (oklch/oklab/color-mix)
        clonedDoc.querySelectorAll('style').forEach((styleEl) => {
          const text = styleEl.textContent || '';
          if (/oklch|oklab|color-mix|\blch\(|\blab\(/i.test(text)) {
            styleEl.remove();
          }
        });
        clonedDoc.querySelectorAll('link[rel="stylesheet"]').forEach((linkEl) => {
          const href = linkEl.getAttribute('href') || '';
          if (!href.includes('fonts.googleapis.com')) {
            linkEl.remove();
          }
        });

        // Reset body in cloned document to pure hex colors and hide everything except our export node
        clonedDoc.documentElement.style.cssText = 'background:#ffffff;color:#111111;margin:0;padding:0;';
        clonedDoc.body.style.cssText = 'background:#ffffff;color:#111111;margin:0;padding:0;';
        const target = clonedDoc.getElementById('sk-pdf-export-root');
        if (target) {
          Array.from(clonedDoc.body.children).forEach((child) => {
            if (child !== target) {
              (child as HTMLElement).style.display = 'none';
            }
          });
          target.style.cssText =
            'position:static;width:1500px;background:#ffffff;color:#111111;padding:28px;font:15px/1.4 "Plus Jakarta Sans","Hind Siliguri",system-ui,sans-serif;box-sizing:border-box;opacity:1;';
        }
      },
    });

    const docPdf = new jsPDF({
      orientation: 'landscape',
      unit: 'mm',
      format: 'a4',
    });

    const pageWidthMm = 281;
    const pageHeightMm = 194;
    const mmPerPx = pageWidthMm / canvas.width;
    const sliceHeightPx = Math.max(1, Math.floor(pageHeightMm / mmPerPx));

    let y = 0;
    let first = true;
    while (y < canvas.height) {
      const h = Math.min(sliceHeightPx, canvas.height - y);
      const sliceCanvas = document.createElement('canvas');
      sliceCanvas.width = canvas.width;
      sliceCanvas.height = h;
      const ctx = sliceCanvas.getContext('2d');
      if (ctx) {
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, sliceCanvas.width, h);
        ctx.drawImage(canvas, 0, y, canvas.width, h, 0, 0, canvas.width, h);
      }
      if (!first) docPdf.addPage();
      docPdf.addImage(
        sliceCanvas.toDataURL('image/jpeg', 0.92),
        'JPEG',
        8,
        8,
        pageWidthMm,
        h * mmPerPx
      );
      first = false;
      y += h;
    }

    docPdf.save(filename);
  } finally {
    host.remove();
  }
}

function summaryBoxHtml(label: string, value: string, highlight = false): string {
  return `<div style="flex:1;border:${highlight ? '2px solid #6b2fa0' : '1px solid #bbb'};padding:9px 11px;border-radius:4px;background:${highlight ? '#f3ecfb' : '#fafafa'};box-sizing:border-box;">
    <div style="font-size:10.5px;color:#555555;margin-bottom:4px;">${label}</div>
    <div style="font-size:19px;font-weight:700;color:#111111;font-variant-numeric:tabular-nums;">${value}</div>
  </div>`;
}

/**
 * Generates an A4 landscape PDF mirroring the original Shaj Kotha white print chart.
 */
export async function downloadProjectPdf(
  project: OrderProject,
  rows: OrderRow[]
): Promise<void> {
  const { byId, summary } = computeSheetMetrics(rows);
  const thStyle =
    'padding:7px 6px;background:#e9e2f5;color:#111111;border:1px solid #bbb;text-align:left;font-size:11.5px;font-weight:700;';
  const tdStyle =
    'padding:6px;border:1px solid #ccc;font-size:12.5px;vertical-align:top;background:#ffffff;color:#111111;';
  const rightStyle = `${tdStyle}text-align:right;font-variant-numeric:tabular-nums;`;

  let tableRowsHtml = '';
  rows.forEach((row, index) => {
    if (!hasOrderData(row)) return;
    const m = byId[row.id];
    const pfColor = m.profit > 0 ? '#15803d' : m.profit < 0 ? '#b91c1c' : '#111111';
    tableRowsHtml += `<tr>
      <td style="${rightStyle}">${index + 1}</td>
      <td style="${tdStyle}">${esc(row.inv)}</td>
      <td style="${tdStyle}">${esc(dmy(row.date))}</td>
      <td style="${tdStyle}">${esc(row.name)}</td>
      <td style="${tdStyle}">${esc(row.addr)}</td>
      <td style="${rightStyle}">${row.cod !== '' ? fmt(num(row.cod)) : ''}</td>
      <td style="${tdStyle}">${esc(row.prod)}</td>
      <td style="${rightStyle}">${row.sell !== '' ? fmt(num(row.sell)) : ''}</td>
      <td style="${rightStyle}">${row.cost !== '' ? fmt(num(row.cost)) : ''}</td>
      <td style="${rightStyle}color:${pfColor};font-weight:600;">${m.hasProfit ? fmt(m.profit) : ''}</td>
      <td style="${rightStyle}">${row.dc !== '' ? fmt(num(row.dc)) : ''}</td>
      <td style="${rightStyle}">${row.cod !== '' ? fmt(m.runningCod) : ''}</td>
      <td style="${rightStyle}">${m.hasProfit ? fmt(m.runningProfit) : ''}</td>
      <td style="${rightStyle}">${row.dc !== '' ? fmt(m.runningDc) : ''}</td>
    </tr>`;
  });

  if (!tableRowsHtml) {
    tableRowsHtml = `<tr><td colspan="14" style="${tdStyle}text-align:center;color:#666;padding:18px;">No orders recorded in this sheet yet.</td></tr>`;
  }

  const metaHtml = [
    ['Boost No', project.boost],
    ['USD', project.usd],
    ['Start', dmy(project.start)],
    ['End', dmy(project.end)],
  ]
    .map(([label, val]) => `${label}: <b>${esc(val || '-')}</b>`)
    .join('&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;');

  const headers = [
    'SR',
    'INV',
    'Date',
    'Name',
    'Address',
    'COD',
    'Product',
    'Sell',
    'Cost',
    'Profit',
    'D.C',
    'Total COD',
    'Total Profit',
    'Total D.C',
  ];

  const html = `
    <div style="font-size:12px;color:#555555;margin-bottom:2px;">Shaj Kotha সাজকথা</div>
    <div style="font-size:26px;font-weight:700;margin:0 0 6px;color:#111111;">${esc(project.name || 'Project')}</div>
    <div style="margin-bottom:14px;font-size:13px;color:#333333;">${metaHtml}</div>
    <table style="border-collapse:collapse;width:100%;">
      <thead>
        <tr>${headers.map((h) => `<th style="${thStyle}">${h}</th>`).join('')}</tr>
      </thead>
      <tbody>${tableRowsHtml}</tbody>
    </table>
    <div style="display:flex;gap:10px;margin-top:16px;">
      ${summaryBoxHtml('Orders', String(summary.orders))}
      ${summaryBoxHtml('Total COD', fmt(summary.totalCod))}
      ${summaryBoxHtml('Total Sell', fmt(summary.totalSell))}
      ${summaryBoxHtml('Total Cost', fmt(summary.totalCost))}
      ${summaryBoxHtml('Total Profit', fmt(summary.totalProfit), true)}
      ${summaryBoxHtml('Total D.C', fmt(summary.totalDc))}
      ${summaryBoxHtml('COD Charge (1% of Total COD)', fmt(summary.codCharge), true)}
      ${summaryBoxHtml('Net Profit (COD − D.C − COD Charge)', fmt(summary.netProfit), true)}
    </div>
  `;

  await renderHtmlToLandscapePdf(html, `Shaj-Kotha-${safeFileName(project.name)}.pdf`);
}

/**
 * Generates an A4 landscape summary PDF across all projects.
 */
export async function downloadOverviewPdf(items: ProjectOverviewItem[]): Promise<void> {
  const totals = items.reduce(
    (acc, item) => ({
      orders: acc.orders + item.summary.orders,
      cod: acc.cod + item.summary.totalCod,
      sell: acc.sell + item.summary.totalSell,
      cost: acc.cost + item.summary.totalCost,
      profit: acc.profit + item.summary.totalProfit,
      dc: acc.dc + item.summary.totalDc,
      charge: acc.charge + item.summary.codCharge,
      net: acc.net + item.summary.netProfit,
    }),
    { orders: 0, cod: 0, sell: 0, cost: 0, profit: 0, dc: 0, charge: 0, net: 0 }
  );

  const thStyle =
    'padding:8px 8px;background:#e9e2f5;color:#111111;border:1px solid #bbb;text-align:left;font-size:12px;font-weight:700;';
  const tdStyle =
    'padding:7px 8px;border:1px solid #ccc;font-size:13px;background:#ffffff;color:#111111;';
  const rightStyle = `${tdStyle}text-align:right;font-variant-numeric:tabular-nums;`;

  const rowsHtml = items
    .map(({ project, summary }) => {
      const range = [project.start ? dmy(project.start) : '', project.end ? dmy(project.end) : '']
        .filter(Boolean)
        .join(' – ');
      const pCol = summary.totalProfit > 0 ? '#15803d' : summary.totalProfit < 0 ? '#b91c1c' : '#111111';
      const nCol = summary.netProfit > 0 ? '#15803d' : summary.netProfit < 0 ? '#b91c1c' : '#111111';

      return `<tr>
        <td style="${tdStyle};font-weight:600;">${esc(project.name)}</td>
        <td style="${tdStyle}">${esc(project.boost || '-')}</td>
        <td style="${tdStyle}">${esc(project.usd || '-')}</td>
        <td style="${tdStyle}">${esc(range || '-')}</td>
        <td style="${rightStyle}">${summary.orders}</td>
        <td style="${rightStyle}">${fmt(summary.totalCod)}</td>
        <td style="${rightStyle}color:${pCol};font-weight:600;">${fmt(summary.totalProfit)}</td>
        <td style="${rightStyle}">${fmt(summary.totalDc)}</td>
        <td style="${rightStyle}">${fmt(summary.codCharge)}</td>
        <td style="${rightStyle}color:${nCol};font-weight:700;">${fmt(summary.netProfit)}</td>
      </tr>`;
    })
    .join('');

  const html = `
    <div style="font-size:12px;color:#555555;margin-bottom:2px;">Shaj Kotha সাজকথা</div>
    <div style="font-size:26px;font-weight:700;margin:0 0 6px;color:#111111;">All Projects Summary</div>
    <div style="margin-bottom:14px;font-size:13px;color:#333333;">Total Sheets: <b>${items.length}</b></div>
    <table style="border-collapse:collapse;width:100%;">
      <thead>
        <tr>
          <th style="${thStyle}">Project</th>
          <th style="${thStyle}">Boost No</th>
          <th style="${thStyle}">USD</th>
          <th style="${thStyle}">Dates</th>
          <th style="${thStyle};text-align:right;">Orders</th>
          <th style="${thStyle};text-align:right;">Total COD</th>
          <th style="${thStyle};text-align:right;">Total Profit</th>
          <th style="${thStyle};text-align:right;">Total D.C</th>
          <th style="${thStyle};text-align:right;">COD Charge (1%)</th>
          <th style="${thStyle};text-align:right;">Net Profit</th>
        </tr>
      </thead>
      <tbody>${rowsHtml}</tbody>
    </table>
    <div style="display:flex;gap:10px;margin-top:16px;">
      ${summaryBoxHtml('Orders', String(totals.orders))}
      ${summaryBoxHtml('Total COD', fmt(totals.cod))}
      ${summaryBoxHtml('Total Sell', fmt(totals.sell))}
      ${summaryBoxHtml('Total Cost', fmt(totals.cost))}
      ${summaryBoxHtml('Total Profit', fmt(totals.profit), true)}
      ${summaryBoxHtml('Total D.C', fmt(totals.dc))}
      ${summaryBoxHtml('COD Charge (1%)', fmt(totals.charge), true)}
      ${summaryBoxHtml('Net Profit', fmt(totals.net), true)}
    </div>
  `;

  await renderHtmlToLandscapePdf(html, 'Shaj-Kotha-All-Projects.pdf');
}

function csvCell(value: string | number): string {
  const str = String(value ?? '');
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function downloadProjectCsv(project: OrderProject, rows: OrderRow[]): void {
  const { byId, summary } = computeSheetMetrics(rows);
  const lines: string[] = [
    [
      'SR',
      'INV',
      'Date',
      'Name',
      'Address',
      'COD',
      'Product',
      'Sell',
      'Cost',
      'Profit',
      'D.C',
      'Total COD',
      'Total Profit',
      'Total D.C',
    ].join(','),
  ];

  rows.forEach((row, idx) => {
    if (!hasOrderData(row)) return;
    const m = byId[row.id];
    lines.push(
      [
        idx + 1,
        row.inv,
        dmy(row.date),
        row.name,
        row.addr,
        row.cod !== '' ? num(row.cod) : '',
        row.prod,
        row.sell !== '' ? num(row.sell) : '',
        row.cost !== '' ? num(row.cost) : '',
        m.hasProfit ? m.profit : '',
        row.dc !== '' ? num(row.dc) : '',
        row.cod !== '' ? m.runningCod : '',
        m.hasProfit ? m.runningProfit : '',
        row.dc !== '' ? m.runningDc : '',
      ]
        .map(csvCell)
        .join(',')
    );
  });

  lines.push('');
  lines.push(['Summary', 'Value'].join(','));
  lines.push(['Orders', summary.orders].map(csvCell).join(','));
  lines.push(['Total COD', summary.totalCod].map(csvCell).join(','));
  lines.push(['Total Sell', summary.totalSell].map(csvCell).join(','));
  lines.push(['Total Cost', summary.totalCost].map(csvCell).join(','));
  lines.push(['Total Profit', summary.totalProfit].map(csvCell).join(','));
  lines.push(['Total D.C', summary.totalDc].map(csvCell).join(','));
  lines.push(['COD Charge (1%)', summary.codCharge.toFixed(2)].map(csvCell).join(','));
  lines.push(['Net Profit', summary.netProfit.toFixed(2)].map(csvCell).join(','));

  // Prepend UTF-8 BOM so Bengali script displays cleanly in Excel.
  const blob = new Blob(['\uFEFF' + lines.join('\r\n')], {
    type: 'text/csv;charset=utf-8;',
  });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `Shaj-Kotha-${safeFileName(project.name)}.csv`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}
