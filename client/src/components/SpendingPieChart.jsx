import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from "recharts";
import { formatMoney } from "../utils/format";

const CATEGORY_COLORS = ["#4f46e5", "#0f766e", "#d97706", "#e11d48", "#0891b2", "#7c3aed", "#65a30d", "#ea580c", "#64748b", "#db2777"];

export default function SpendingPieChart({ categories, label, compact = false }) {
  const amounts = (categories || [])
    .map((item) => ({
      category: item.category || item._id || "Uncategorized",
      total: Number(item.total),
      percent: item.percent,
    }))
    .filter((item) => Number.isFinite(item.total) && item.total > 0);
  const total = amounts.reduce((sum, item) => sum + item.total, 0);

  if (!amounts.length) {
    return <div className={`flex ${compact ? "h-40" : "h-56"} items-center justify-center text-sm text-slate-500`}>No expenses in this month.</div>;
  }

  return (
    <div className={`grid items-center ${compact ? "gap-2 sm:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)]" : "gap-3 sm:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)]"}`}>
      <div className={`${compact ? "h-40" : "h-56"} min-w-0`} role="img" aria-label={label}>
        <ResponsiveContainer width="100%" height="100%">
          <PieChart>
            <Tooltip formatter={(value) => formatMoney(Number(value))} />
            <Pie data={amounts} dataKey="total" nameKey="category" cx="50%" cy="50%" outerRadius="82%" paddingAngle={1}>
              {amounts.map((item, index) => (
                <Cell key={item.category} fill={CATEGORY_COLORS[index % CATEGORY_COLORS.length]} />
              ))}
            </Pie>
          </PieChart>
        </ResponsiveContainer>
      </div>
      <ul className={`${compact ? "max-h-40" : "max-h-56"} space-y-2 overflow-y-auto`} aria-label="Monthly spending amounts by category">
        {amounts.map((item, index) => {
          const percent = item.percent ?? Math.round((item.total / total) * 100);
          return (
            <li key={item.category} className="flex items-center gap-2 text-sm">
              <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ backgroundColor: CATEGORY_COLORS[index % CATEGORY_COLORS.length] }} aria-hidden="true" />
              <span className="min-w-0 flex-1 truncate" title={item.category}>{item.category}</span>
              <span className="shrink-0 text-right">
                <span className="block font-medium tabular-nums">{formatMoney(item.total)}</span>
                <span className="block text-xs text-slate-500">{percent}%</span>
              </span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
