import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Sparkles, ArrowDownLeft, ArrowUpRight, ScanLine, WalletMinimal, PiggyBank, ArrowRight, Target, ReceiptText, ListChecks } from "lucide-react";
import api from "../api/axios";
import { useAuth } from "../context/AuthContext";
import { useQuickAdd } from "../context/QuickAddContext";
import { formatMoney } from "../utils/format";
import { monthNow, monthLabel } from "../utils/months";
import { txTitle } from "../utils/txDisplay";
import { txNote, hasNote, txSign, txColor } from "../utils/txTable";
import BudgetsPanel from "../components/BudgetsPanel";
import SavingsGoalsPanel from "../components/SavingsGoalsPanel";
import InboxList from "../components/InboxList";
import MonthStepper from "../components/MonthStepper";
import { CategoryBadge } from "../components/CategoryLabel";
import Skeleton from "../components/Skeleton";
import { Empty, ErrorBar, card } from "../components/ui";
import TrendChart from "../components/TrendChart";
import SpendingPieChart from "../components/SpendingPieChart";

const greeting = () => {
  const h = new Date().getHours();
  return h < 12 ? "Good morning" : h < 18 ? "Good afternoon" : "Good evening";
};

const dueLabel = (iso) => {
  const d = new Date();
  const today = Date.UTC(d.getFullYear(), d.getMonth(), d.getDate());
  const n = Math.round((new Date(iso).getTime() - today) / 86400000);
  return n < 0 ? "Overdue" : n === 0 ? "Due today" : n === 1 ? "Tomorrow" : `In ${n} days`;
};
const overviewDate = (iso) => new Intl.DateTimeFormat("en-PH", {
  month: "short", day: "numeric", timeZone: "UTC",
}).format(new Date(iso));
function MetricCard({ label, value, icon: Icon, iconTone, detail, valueTone = "text-slate-900", children }) {
  return (
    <div className={`${card} relative overflow-hidden p-5`}>
      <div className="relative flex items-start justify-between gap-3">
        <div>
          <div className="flex items-center gap-2 text-sm font-medium text-slate-600">
            <span className={`flex h-9 w-9 items-center justify-center rounded-xl ${iconTone}`}>
              <Icon size={18} aria-hidden="true" />
            </span>
            <span>{label}</span>
          </div>
          <div className={`mt-4 truncate text-3xl font-bold tracking-tight ${valueTone}`}>{value}</div>
        </div>
        {children}
      </div>
      {detail && <div className="relative mt-3 text-xs text-slate-600">{detail}</div>}
    </div>
  );
}

export default function Dashboard() {
  const { user } = useAuth();
  const { open: openAdd, openReceipt } = useQuickAdd();
  const [month, setMonth] = useState(monthNow());
  const [summary, setSummary] = useState(null);
  const [monthlyReport, setMonthlyReport] = useState(null);
  const [reportError, setReportError] = useState("");
  const [ins, setIns] = useState(null);
  const [accounts, setAccounts] = useState(null);
  const [recent, setRecent] = useState([]);
  const [error, setError] = useState("");
  const [refreshKey, setRefreshKey] = useState(0);

  const load = useCallback(async () => {
    try {
      const [s, t, a, ni] = await Promise.all([
        api.get("/transactions/summary", { params: { month } }),
        api.get("/transactions", { params: { limit: 6 } }),
        api.get("/accounts"),
        api.get("/insights", { params: { month } }).catch(() => ({ data: null })),
      ]);
      setSummary(s.data);
      setRecent(t.data);
      setAccounts(a.data);
      setIns(ni.data);
      setError("");
    } catch (err) {
      setError(err.response ? "Something went wrong loading your overview." : "Can't reach the server. Make sure it's running, then try again.");
    }
  }, [month]);

  useEffect(() => { load(); }, [load]);
  useEffect(() => {
    api.get("/reports", { params: { period: "monthly" } })
      .then(({ data }) => { setMonthlyReport(data); setReportError(""); })
      .catch((err) => setReportError(err.response ? "Could not load the earnings overview." : "Can't reach the server to load the earnings overview."));
  }, [refreshKey]);

  const handleSaved = () => { load(); setRefreshKey((k) => k + 1); };

  const firstName = (user?.name || "").split(" ")[0];
  const bankAccounts = (accounts || []).filter((a) => a.type === "Bank Account");
  const available = bankAccounts.reduce((s, a) => s + Math.max(a.currentBalance, 0), 0);
  const isEmpty = summary && accounts && accounts.length === 0 && recent.length === 0;
  return (
    <div className="w-full">
      <header className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="mb-2 text-xs font-semibold text-slate-600">
            {new Date().toLocaleDateString("en-PH", { weekday: "long", month: "long", day: "numeric" })}
          </p>
          <h2 className="text-[30px] font-bold tracking-tight">{greeting()}, {firstName}</h2>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <button onClick={() => openAdd({ type: "expense" })}
              className="flex items-center gap-2 rounded-lg bg-indigo-600 px-3 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-indigo-700 hover:shadow-md">
              <ArrowUpRight size={16} aria-hidden="true" /> Add Expense
            </button>
            <button onClick={() => openAdd({ type: "income" })}
              className="flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm font-medium text-slate-700 hover:border-indigo-200 hover:bg-indigo-50/50">
              <ArrowDownLeft size={16} aria-hidden="true" /> Add Income
            </button>
            <button onClick={openReceipt} className="flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm font-medium text-slate-700 hover:border-indigo-200 hover:bg-indigo-50/50">
              <ScanLine size={16} aria-hidden="true" /> Scan Receipt
            </button>
          </div>
        </div>
      </header>

      {error && <ErrorBar message={error} onRetry={load} />}

      {!summary && !error && (
        <div className="grid items-start gap-4 xl:grid-cols-3">
          <Skeleton className="h-[34rem]" />
          <div className="space-y-4 xl:col-span-2">
            <div className="grid gap-4 sm:grid-cols-2"><Skeleton className="h-32" /><Skeleton className="h-32" /></div>
            <Skeleton className="h-[24rem]" />
          </div>
        </div>
      )}

      {summary && isEmpty && (
        <Empty icon={Sparkles} title="Get started with PocketWise"
          action={
            <div className="grid w-full max-w-2xl gap-2 text-left sm:grid-cols-2">
              <Link to="/accounts" className="group flex items-center gap-3 rounded-xl border border-slate-200 bg-white p-3 transition hover:border-indigo-300 hover:bg-indigo-50/50">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-indigo-100 text-indigo-700"><WalletMinimal size={19} aria-hidden="true" /></span>
                <span className="min-w-0 flex-1"><strong className="block text-sm font-semibold text-slate-900">Add an account</strong><span className="block text-xs text-slate-600">Connect a bank or wallet</span></span>
                <ArrowRight size={16} className="text-slate-400 transition-transform group-hover:translate-x-0.5 group-hover:text-indigo-600" aria-hidden="true" />
              </Link>
              <button onClick={() => openAdd({ type: "expense" })} className="group flex items-center gap-3 rounded-xl border border-slate-200 bg-white p-3 text-left transition hover:border-indigo-300 hover:bg-indigo-50/50">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-rose-100 text-rose-700"><ReceiptText size={19} aria-hidden="true" /></span>
                <span className="min-w-0 flex-1"><strong className="block text-sm font-semibold text-slate-900">Record an expense</strong><span className="block text-xs text-slate-600">Add your first transaction</span></span>
                <ArrowRight size={16} className="text-slate-400 transition-transform group-hover:translate-x-0.5 group-hover:text-indigo-600" aria-hidden="true" />
              </button>
              <Link to="/goals" className="group flex items-center gap-3 rounded-xl border border-slate-200 bg-white p-3 transition hover:border-indigo-300 hover:bg-indigo-50/50">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-100 text-amber-700"><Target size={19} aria-hidden="true" /></span>
                <span className="min-w-0 flex-1"><strong className="block text-sm font-semibold text-slate-900">Create a savings goal</strong><span className="block text-xs text-slate-600">Plan for something important</span></span>
                <ArrowRight size={16} className="text-slate-400 transition-transform group-hover:translate-x-0.5 group-hover:text-indigo-600" aria-hidden="true" />
              </Link>
              <Link to="/setup" className="group flex items-center gap-3 rounded-xl border border-slate-200 bg-white p-3 transition hover:border-indigo-300 hover:bg-indigo-50/50">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-100 text-emerald-700"><ListChecks size={19} aria-hidden="true" /></span>
                <span className="min-w-0 flex-1"><strong className="block text-sm font-semibold text-slate-900">Open setup guide</strong><span className="block text-xs text-slate-600">Complete the remaining steps</span></span>
                <ArrowRight size={16} className="text-slate-400 transition-transform group-hover:translate-x-0.5 group-hover:text-indigo-600" aria-hidden="true" />
              </Link>
            </div>
          }>
        </Empty>
      )}

      {summary && !isEmpty && (
        <>
          <div className="grid items-start gap-4 xl:grid-cols-12">
            <section className={`${card} flex flex-col p-4 sm:p-5 xl:col-span-4`} aria-labelledby="account-balance-title">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h3 id="account-balance-title" className="text-lg font-semibold">Account Balance</h3>
                  <p className="mt-0.5 text-sm text-slate-500">Available cash</p>
                </div>
                <Link to="/accounts" className="shrink-0 text-sm font-medium text-indigo-700 hover:underline">Manage</Link>
              </div>
              <p className="mt-4 text-4xl font-extrabold tabular-nums tracking-tight text-indigo-700 sm:text-5xl">
                {bankAccounts.length ? formatMoney(available) : "—"}
              </p>
            </section>

            <div className="grid min-w-0 gap-4 xl:col-span-8">
              <div className="grid gap-3 sm:grid-cols-2">
                <MetricCard label="Total Expenses" value={formatMoney(summary.expenses)}
                  icon={ArrowUpRight} iconTone="bg-rose-100 text-rose-700"
                  detail={monthLabel(month)} />
                <MetricCard label="Total Savings" value={formatMoney(summary.goalSavings)}
                  icon={PiggyBank} iconTone="bg-amber-100 text-amber-700"
                  detail="Across your savings goals" />
              </div>
            </div>
          </div>

          <div className="mt-4 grid items-stretch gap-4 xl:grid-cols-12">
            <section className={`${card} min-w-0 p-4 sm:p-5 xl:col-span-7`} aria-labelledby="overview-title">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h3 id="overview-title" className="text-lg font-semibold">Overview</h3>
                  <p className="mt-0.5 text-sm text-slate-500">Earnings over the last 12 months</p>
                </div>
              </div>
              <div className="grid min-w-0 gap-4">
                <div className="min-w-0">
                  {reportError ? (
                    <p role="alert" className="py-6 text-center text-sm text-slate-600">{reportError}</p>
                  ) : monthlyReport ? (
                    <TrendChart
                      data={monthlyReport.series}
                      series={[{ key: "income", name: "Earnings", color: "#059669" }]}
                      label="Earnings over the last 12 months"
                      heightClassName="h-48 sm:h-52"
                    />
                  ) : (
                    <Skeleton className="h-48 sm:h-52" />
                  )}
                </div>
                <div className="min-w-0 border-t border-slate-100 pt-4">
                  <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                    <h4 className="font-semibold">Spending by category</h4>
                    <div className="flex flex-wrap items-center gap-2">
                      <MonthStepper month={month} onChange={setMonth} />
                    </div>
                  </div>
                  <SpendingPieChart
                    categories={summary.byCategory || []}
                    label={`Spending by category for ${monthLabel(month)}`}
                    compact
                  />
                </div>
              </div>
            </section>

            <section className={`${card} min-w-0 p-4 sm:p-5 xl:col-span-5`} aria-labelledby="recent-title">
              <div className="mb-3 flex items-baseline justify-between gap-3">
                <h3 id="recent-title" className="text-lg font-semibold">Recent Transactions</h3>
                <Link to="/transactions" className="text-sm font-medium text-indigo-700 hover:underline">View all</Link>
              </div>
              {recent.length === 0 ? (
                <p className="text-slate-600">No transactions yet.</p>
              ) : (
                <table className="w-full table-fixed text-left text-xs">
                  <thead className="border-b border-slate-200 text-[10px] font-semibold uppercase tracking-wide text-slate-500 sm:text-xs">
                    <tr>
                      <th scope="col" className="w-[46%] px-1.5 py-2">Activity</th>
                      <th scope="col" className="w-[23%] px-1.5 py-2">Date</th>
                      <th scope="col" className="w-[31%] px-1.5 py-2 text-right">Amount</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {recent.map((t) => (
                      <tr key={t._id}>
                        <td className="px-1.5 py-3">
                          <div className="flex min-w-0 items-center gap-1.5">
                            <CategoryBadge t={t} size="sm" />
                            <div className="min-w-0">
                              <p className="truncate font-medium text-slate-800">{txTitle(t)}</p>
                              {hasNote(t) && <p className="truncate text-[11px] text-slate-500">{txNote(t)}</p>}
                            </div>
                          </div>
                        </td>
                        <td className="whitespace-nowrap px-1.5 py-3 text-slate-600">{overviewDate(t.date)}</td>
                        <td className={`whitespace-nowrap px-1.5 py-3 text-right text-[11px] font-semibold ${txColor(t)}`}>
                          {txSign(t)}{formatMoney(t.amount)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </section>
          </div>

          <div className="mt-4"><SavingsGoalsPanel refreshKey={refreshKey} /></div>

          <div className="mt-4"><InboxList refreshKey={refreshKey} onChanged={handleSaved} /></div>

          <div className="mt-5 grid gap-5 xl:grid-cols-2">
            <section className={`${card} p-4 sm:p-5`} aria-labelledby="due-title">
              <div className="mb-3 flex items-baseline justify-between gap-3">
                <h3 id="due-title" className="text-lg font-semibold">Bills Due</h3>
                <Link to="/bills" className="text-sm font-medium text-indigo-700 hover:underline">Manage Bills</Link>
              </div>
              {ins?.billsDue?.items.length ? (
                <>
                  <ul className="divide-y divide-slate-100">
                    {ins.billsDue.items.map((b) => (
                      <li key={b._id} className="flex items-center gap-3 py-2.5">
                        <CategoryBadge t={{ type: "expense", category: b.category, description: b.name }} size="sm" />
                        <div className="min-w-0 flex-1">
                          <div className="truncate font-medium">{b.name}</div>
                          <div className={`text-xs ${dueLabel(b.nextDate) === "Overdue" || dueLabel(b.nextDate) === "Due today" ? "font-medium text-amber-800" : "text-slate-600"}`}>{dueLabel(b.nextDate)}</div>
                        </div>
                        <div className="font-semibold">{formatMoney(b.amount)}</div>
                      </li>
                    ))}
                  </ul>
                  <p className="mt-2 border-t border-slate-100 pt-2 text-sm text-slate-700">
                    Total due soon: <span className="font-semibold">{formatMoney(ins.billsDue.total)}</span>
                  </p>
                </>
              ) : (
                <p className="text-slate-600">Nothing due soon. <Link to="/bills" className="font-medium text-indigo-700 hover:underline">Add a bill</Link> to be reminded.</p>
              )}
            </section>
            <BudgetsPanel refreshKey={refreshKey} />
          </div>
        </>
      )}
    </div>
  );
}