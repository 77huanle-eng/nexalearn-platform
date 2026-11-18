import React from 'react';
import { CheckCircle2, AlertCircle, BarChart2, Table as TableIcon, Layers } from 'lucide-react';

function renderCellValue(val) {
  if (val === null || val === undefined) return '—';
  if (typeof val === 'boolean') return val ? 'Có' : 'Không';
  if (typeof val === 'object') return JSON.stringify(val);
  return String(val);
}

export default function GenerativeUI({ type, data }) {
  const payload = data && typeof data === 'object' ? data : null;
  const resolvedType = (type || payload?.type || '').toLowerCase();

  if (!payload && !resolvedType) return null;

  // 1. Dynamic Comparison / Data Table
  const columns =
    payload?.headers ||
    payload?.columns ||
    (Array.isArray(payload?.rows) && payload.rows[0] && !Array.isArray(payload.rows[0]) && typeof payload.rows[0] === 'object'
      ? Object.keys(payload.rows[0])
      : null);
  const rows = Array.isArray(payload?.rows) ? payload.rows : Array.isArray(payload?.items) && resolvedType.includes('table') ? payload.items : null;

  if ((resolvedType === 'comparison_table' || resolvedType === 'table' || (columns && rows)) && rows && rows.length > 0) {
    const tableHeaders = columns || Object.keys(rows[0] || {});
    return (
      <div className="my-2 border border-slate-200 dark:border-slate-700 rounded-lg overflow-hidden text-xs bg-white dark:bg-slate-900 shadow-xs">
        {payload?.title && (
          <div className="px-3 py-2 bg-slate-50 dark:bg-slate-800 border-b border-slate-200 dark:border-slate-700 font-bold text-slate-800 dark:text-slate-100 flex items-center gap-1.5">
            <TableIcon className="w-3.5 h-3.5 text-[#0056D2]" />
            <span>{payload.title}</span>
          </div>
        )}
        <div className="overflow-x-auto">
          <table className="w-full text-left">
            {tableHeaders.length > 0 && (
              <thead className="bg-[#EBF3FF] dark:bg-slate-800 text-[#0056D2] dark:text-blue-300 font-bold">
                <tr>
                  {tableHeaders.map((col, idx) => (
                    <th key={idx} className="p-2 border-b border-slate-200 dark:border-slate-700 whitespace-nowrap">
                      {typeof col === 'object' ? col.label || col.name || col.key : String(col)}
                    </th>
                  ))}
                </tr>
              </thead>
            )}
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-slate-700 dark:text-slate-200">
              {rows.map((row, rIdx) => {
                const cells = Array.isArray(row)
                  ? row
                  : tableHeaders.map((col) => {
                      const key = typeof col === 'object' ? col.key || col.name || col.label : col;
                      return row?.[key];
                    });
                return (
                  <tr key={rIdx} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                    {cells.map((cell, cIdx) => (
                      <td key={cIdx} className={`p-2 ${cIdx === 0 ? 'font-semibold' : ''}`}>
                        {renderCellValue(cell)}
                      </td>
                    ))}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    );
  }

  // 2. Dynamic Metric Card
  const metricsList = Array.isArray(payload?.metrics)
    ? payload.metrics
    : payload && (resolvedType === 'metric_card' || resolvedType === 'metrics')
    ? Object.entries(payload)
        .filter(([k]) => !['type', 'title', 'status', 'badge', 'summary', 'description'].includes(k))
        .map(([k, v]) => ({ label: k, value: v }))
    : null;

  if ((resolvedType === 'metric_card' || resolvedType === 'metrics' || (metricsList && metricsList.length > 0)) && metricsList && metricsList.length > 0) {
    return (
      <div className="my-2 p-3 bg-gradient-to-r from-blue-50 to-indigo-50 dark:from-slate-800 dark:to-slate-900 border border-blue-200 dark:border-slate-700 rounded-lg text-xs space-y-2">
        <div className="flex items-center justify-between gap-2 font-bold text-[#0056D2] dark:text-blue-300">
          <span className="flex items-center gap-1.5">
            <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
            <span>{payload?.title || 'Chỉ Số Phân Tích'}</span>
          </span>
          {(payload?.status || payload?.badge) && (
            <span className="text-[10px] px-2 py-0.5 rounded-full bg-emerald-100 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300 font-bold">
              {payload.status || payload.badge}
            </span>
          )}
        </div>
        <div className={`grid gap-2 pt-1 text-center font-mono ${metricsList.length <= 2 ? 'grid-cols-2' : 'grid-cols-2 sm:grid-cols-3'}`}>
          {metricsList.map((m, idx) => (
            <div key={idx} className="p-2 bg-white dark:bg-slate-950 rounded border border-blue-100 dark:border-slate-700">
              <span className="text-[10px] text-slate-400 block truncate">{m.label || m.name}</span>
              <strong className="text-slate-800 dark:text-slate-100 break-words">
                {renderCellValue(m.value)}
                {m.unit ? ` ${m.unit}` : ''}
              </strong>
            </div>
          ))}
        </div>
        {(payload?.summary || payload?.description) && (
          <p className="text-[11px] text-slate-600 dark:text-slate-300 leading-relaxed pt-1">
            {payload.summary || payload.description}
          </p>
        )}
      </div>
    );
  }

  // 3. Dynamic Bar / Series Chart
  const chartItems = payload?.series || payload?.bars || payload?.chart_data || (Array.isArray(payload?.data) ? payload.data : null);
  if ((resolvedType.includes('chart') || (Array.isArray(chartItems) && chartItems.length > 0)) && Array.isArray(chartItems) && chartItems.length > 0) {
    const numericMax = Math.max(
      1,
      ...chartItems.map((item) => Number(item?.value ?? item?.score ?? item?.count ?? 0) || 0)
    );
    return (
      <div className="my-2 p-3 border border-slate-200 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-900 text-xs space-y-2.5">
        <div className="flex items-center gap-1.5 font-bold text-slate-800 dark:text-slate-100">
          <BarChart2 className="w-3.5 h-3.5 text-[#0056D2]" />
          <span>{payload?.title || 'Biểu Đồ Dữ Liệu'}</span>
        </div>
        <div className="space-y-2">
          {chartItems.map((item, idx) => {
            const label = item?.label || item?.name || item?.date || `#${idx + 1}`;
            const val = Number(item?.value ?? item?.score ?? item?.count ?? 0) || 0;
            const pct = Math.max(4, Math.min(100, Math.round((val / numericMax) * 100)));
            return (
              <div key={idx} className="space-y-1">
                <div className="flex items-center justify-between text-[11px]">
                  <span className="font-medium text-slate-700 dark:text-slate-300">{label}</span>
                  <span className="font-mono font-bold text-[#0056D2] dark:text-blue-300">{val}</span>
                </div>
                <div className="w-full h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                  <div className="h-full rounded-full bg-[#0056D2] dark:bg-blue-500 transition-all" style={{ width: `${pct}%` }} />
                </div>
              </div>
            );
          })}
        </div>
      </div>
    );
  }

  // 4. Dynamic Cards Grid
  const cards = Array.isArray(payload?.cards) ? payload.cards : Array.isArray(payload?.items) ? payload.items : null;
  if (cards && cards.length > 0) {
    return (
      <div className="my-2 space-y-2 text-xs">
        {payload?.title && (
          <div className="font-bold text-slate-800 dark:text-slate-100 flex items-center gap-1.5">
            <Layers className="w-3.5 h-3.5 text-[#0056D2]" />
            <span>{payload.title}</span>
          </div>
        )}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          {cards.map((card, idx) => (
            <div key={idx} className="p-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 space-y-1">
              {(card.title || card.name || card.label) && (
                <div className="font-bold text-slate-800 dark:text-slate-100">{card.title || card.name || card.label}</div>
              )}
              {(card.description || card.summary || card.text || card.value !== undefined) && (
                <div className="text-[11px] text-slate-600 dark:text-slate-300">
                  {card.description || card.summary || card.text || renderCellValue(card.value)}
                </div>
              )}
            </div>
          ))}
        </div>
      </div>
    );
  }

  // 5. Generic structured JSON fallback (never silently drop real data)
  if (payload && Object.keys(payload).length > 0) {
    const entries = Object.entries(payload).filter(([k]) => k !== 'type');
    if (entries.length === 0) return null;
    return (
      <div className="my-2 p-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-xs space-y-1.5">
        {payload.title && (
          <div className="font-bold text-slate-800 dark:text-slate-100 flex items-center gap-1.5">
            <AlertCircle className="w-3.5 h-3.5 text-[#0056D2]" />
            <span>{payload.title}</span>
          </div>
        )}
        <div className="space-y-1">
          {entries
            .filter(([k]) => k !== 'title')
            .map(([k, v]) => (
              <div key={k} className="flex items-start justify-between gap-3 text-[11px]">
                <span className="font-semibold text-slate-500 dark:text-slate-400">{k}:</span>
                <span className="text-slate-800 dark:text-slate-200 text-right break-words">{renderCellValue(v)}</span>
              </div>
            ))}
        </div>
      </div>
    );
  }

  return null;
}
