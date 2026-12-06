import { useCallback, useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { Plus, Pencil, Trash2, ChevronLeft, ChevronRight, Sparkles } from "lucide-react";
import api from "../api/axios";
import { formatMoney } from "../utils/format";
import { toast } from "../utils/toast";
import { monthNow, shiftMonth, monthLabel } from "../utils/months";
import useCategories from "../hooks/useCategories";
import Modal from "../components/Modal";
import ConfirmModal from "../components/ConfirmModal";
import CategoryModal from "../components/CategoryModal";
import Skeleton from "../components/Skeleton";
import { IconButton, Stat, TableCard, Progress, ErrorBar, card } from "../components/ui";

const field =
  "w-full rounded-lg border border-slate-300 bg-white px-3 py-2 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100";

export default function Budgets() {
  const [month, setMonth] = useState(monthNow());
  const [period, setPeriod] = useState("monthly");
  const [budgets, setBudgets] = useState(null);
  const [summary, setSummary] = useState(null);
  const [error, setError] = useState("");
  const [suggestionData, setSuggestionData] = useState(null);
  const [suggestionError, setSuggestionError] = useState("");
  const [suggestionsLoading, setSuggestionsLoading] = useState(true);

  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState({ category: "", limit: "" });
  const [formError, setFormError] = useState("");
  const [saving, setSaving] = useState(false);
  const [catOpen, setCatOpen] = useState(false);
  const [toDelete, setToDelete] = useState(null);
  const { expense, reload } = useCategories();

  const load = useCallback(async () => {
    try {
      const [b, s] = await Promise.all([
        api.get("/budgets", { params: { month, period } }),
        api.get("/transactions/summary", { params: { month } }),
      ]);
      setBudgets(b.data);
      setSummary(s.data);
      setError("");
    } catch (err) {
      setError(err.response ? "Could not load budgets." : "Can't reach the server. Make sure it's running, then try again.");
    }
  }, [month, period]);
  useEffect(() => { load(); }, [load]);

  const loadSuggestions = useCallback(async (isActive = () => true) => {
    try {
      const months = [1, 2, 3].map((offset) => shiftMonth(monthNow(), -offset));
      const [recurringResponse, ...responses] = await Promise.all([
        api.get("/recurring"),
        ...months.map((value) => api.get("/transactions/summary", { params: { month: value } })),
        api.get("/budgets", { params: { month: monthNow(), period: "monthly" } }),
      ]);
      const monthlyBudgets = responses.pop().data;
      const monthlyIncome = recurringResponse.data
        .filter((item) => item.active && item.type === "income")
        .reduce((total, item) => total + (
          item.cadence === "weekly" ? item.amount * 52 / 12
            : item.cadence === "yearly" ? item.amount / 12
              : item.amount
        ), 0);
      const categoryTotals = new Map();
      for (const response of responses) {
        for (const category of response.data.byCategory || []) {
          const name = String(category._id || "").trim();
          if (name) categoryTotals.set(name, (categoryTotals.get(name) || 0) + category.total);
        }
      }

      const averageSpend = [...categoryTotals.values()].reduce((total, amount) => total + amount, 0) / months.length;
      const scale = monthlyIncome > 0 && averageSpend > monthlyIncome ? monthlyIncome / averageSpend : 1;
      const recommendations = [...categoryTotals.entries()]
        .map(([category, total]) => {
          const average = total / months.length;
          const current = monthlyBudgets.find((budget) => budget.category.toLowerCase() === category.toLowerCase());
          return {
            category,
            average,
            limit: Math.round(average * scale * 100) / 100,
            current,
          };
        })
        .filter((item) => item.limit >= 1)
        .sort((a, b) => b.limit - a.limit);

      if (isActive()) setSuggestionData({ monthlyIncome, averageSpend, recommendations, monthlyBudgets });
    } catch (err) {
      if (isActive()) setSuggestionError(err.response ? "Could not create budget suggestions." : "Can't reach the server. Make sure it's running, then try again.");
    } finally {
      if (isActive()) setSuggestionsLoading(false);
    }
  }, []);
  useEffect(() => {
    let active = true;
    loadSuggestions(() => active);
    return () => { active = false; };
  }, [loadSuggestions]);

  const isCurrent = month === monthNow();

  const totals = useMemo(() => {
    const limit = (budgets || []).reduce((s, b) => s + b.limit, 0);
    const spent = (budgets || []).reduce((s, b) => s + b.spent, 0);
    return { limit, spent, left: limit - spent };
  }, [budgets]);

  const unbudgeted = useMemo(() => {
    const have = new Set((budgets || []).map((b) => b.category.toLowerCase()));
    return (summary?.byCategory || [])
      .filter((c) => c._id && !have.has(c._id.toLowerCase()))
      .sort((a, b) => b.total - a.total);
  }, [budgets, summary]);

  const openAdd = (category = "") => { reload(); setEditing(null); setForm({ category, limit: "", rollover: false }); setFormError(""); setOpen(true); };
  const openEdit = (b) => { setEditing(b); setPeriod(b.period || "monthly"); setForm({ category: b.category, limit: b.limit, rollover: b.rollover === true }); setFormError(""); setOpen(true); };
  const applySuggestion = (suggestion) => {
    if (suggestion.current) {
      openEdit(suggestion.current);
      return;
    }
    reload();
    setPeriod("monthly");
    setEditing(null);
    setForm({ category: suggestion.category, limit: String(suggestion.limit), rollover: false });
    setFormError("");
    setOpen(true);
  };
  const retrySuggestions = () => {
    setSuggestionsLoading(true);
    setSuggestionError("");
    loadSuggestions();
  };

  const available = expense.filter((c) => !(budgets || []).some((b) => b.category.toLowerCase() === c.toLowerCase()));
  const options = form.category && !available.includes(form.category) ? [form.category, ...available] : available;

  const handleCategory = (e) => {
    if (e.target.value === "__new__") setCatOpen(true);
    else setForm({ ...form, category: e.target.value });
  };

  const save = async (e) => {
    e.preventDefault();
    if (saving) return;
    setFormError("");
    const payload = { category: form.category, limit: Number(form.limit), period, rollover: form.rollover === true };
    if (!payload.category) return setFormError("Choose a category.");
    if (!Number.isFinite(payload.limit) || payload.limit <= 0) return setFormError("Enter a monthly limit greater than zero.");
    setSaving(true);
    try {
      const { data: savedBudget } = editing
        ? await api.put(`/budgets/${editing._id}`, payload)
        : await api.post("/budgets", payload);
      setOpen(false);
      toast.success(editing ? "Budget updated." : "Budget created.");
      setSuggestionData((current) => current && ({
        ...current,
        monthlyBudgets: [
          ...current.monthlyBudgets.filter((budget) => budget._id !== savedBudget._id),
          savedBudget,
        ],
        recommendations: current.recommendations.map((item) => (
          item.category.toLowerCase() === savedBudget.category.toLowerCase()
            ? { ...item, current: savedBudget }
            : item
        )),
      }));
      load();
    } catch (err) {
      setFormError(err.response?.data?.message || "Something went wrong");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="w-full">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-2xl font-semibold">Budgets</h2>
          <p className="mt-1 text-sm text-slate-600">Plan weekly or monthly spending and carry unused funds forward.</p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <div className="inline-flex items-center rounded-lg border border-slate-200 bg-white p-0.5">
            {["monthly", "weekly"].map((value) => <button key={value} onClick={() => setPeriod(value)} className={`rounded-md px-2 py-1 text-xs font-medium ${period === value ? "bg-indigo-100 text-indigo-700" : "text-slate-500"}`}>{value[0].toUpperCase() + value.slice(1)}</button>)}
          </div>
          <div className="inline-flex items-center rounded-lg border border-slate-200 bg-white p-0.5">
            <button onClick={() => setMonth(shiftMonth(month, -1))} aria-label="Previous month" className="rounded-md p-1.5 text-slate-500 hover:bg-slate-100"><ChevronLeft size={18} /></button>
            <span className="min-w-32 px-2 text-center text-sm font-medium">{monthLabel(month)}</span>
            <button onClick={() => setMonth(shiftMonth(month, 1))} disabled={isCurrent} aria-label="Next month" className="rounded-md p-1.5 text-slate-500 hover:bg-slate-100 disabled:opacity-30 disabled:hover:bg-transparent"><ChevronRight size={18} /></button>
          </div>
          <button onClick={() => openAdd()}
            className="flex items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700">
            <Plus size={16} /> Add budget
          </button>
        </div>
      </div>

      {error && <ErrorBar message={error} onRetry={load} />}
      {suggestionError && <ErrorBar message={suggestionError} onRetry={retrySuggestions} />}
      {suggestionsLoading && !suggestionData && !suggestionError && (
        <p className="mb-4 text-sm text-slate-600" role="status">Preparing suggestions from your income and recent spending…</p>
      )}
      {suggestionData && (
        <section className={`${card} mb-6 p-4 sm:p-5`} aria-labelledby="budget-suggestions-title">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="flex items-start gap-3">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-indigo-50 text-indigo-700">
                <Sparkles size={20} aria-hidden="true" />
              </span>
              <div>
                <h3 id="budget-suggestions-title" className="font-semibold text-slate-900">Suggested monthly budgets</h3>
                <p className="mt-1 text-sm text-slate-600">From regular income and your last 3 full months of spending.</p>
              </div>
            </div>
            {suggestionData.monthlyIncome > 0 && (
              <p className="text-sm text-slate-700">
                Monthly income <b className="tabular-nums text-green-700">{formatMoney(suggestionData.monthlyIncome)}</b>
              </p>
            )}
          </div>

          {suggestionData.monthlyIncome <= 0 ? (
            <p className="mt-4 text-sm text-slate-600">
              Add recurring income in{" "}
              <Link to="/bills" className="font-medium text-indigo-700 hover:underline">Upcoming</Link>
              {" "}for suggestions.
            </p>
          ) : suggestionData.recommendations.length === 0 ? (
            <p className="mt-4 text-sm text-slate-600">Add categorized expenses to get suggestions.</p>
          ) : (
            <>
              <p className="mt-4 text-sm text-slate-600">
                Average spend: {formatMoney(suggestionData.averageSpend)} / month.
                {suggestionData.averageSpend > suggestionData.monthlyIncome
                  ? " Limits are scaled to your income."
                  : " Adjust limits to fit your plans."}
              </p>
              <ul className="mt-3 divide-y divide-slate-100 border-y border-slate-100">
                {suggestionData.recommendations.map((item) => (
                  <li key={item.category} className="flex flex-wrap items-center justify-between gap-3 py-3">
                    <div className="min-w-0">
                      <p className="truncate font-medium text-slate-900">{item.category}</p>
                      <p className="text-xs text-slate-600">3-month average: {formatMoney(item.average)}</p>
                    </div>
                    <div className="flex items-center gap-3">
                      <p className="text-right text-sm font-semibold tabular-nums text-slate-900">{formatMoney(item.limit)}<span className="ml-1 font-normal text-slate-500">/ month</span></p>
                      <button type="button" onClick={() => applySuggestion(item)}
                        className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-50">
                        {item.current ? "Update budget" : "Set budget"}
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            </>
          )}
        </section>
      )}
      {!budgets && !error && <div className="grid gap-4 sm:grid-cols-3">{[0, 1, 2].map((i) => <Skeleton key={i} className="h-24" />)}</div>}

      {budgets && (
        <>
          <div className="mb-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <Stat label={`${period[0].toUpperCase() + period.slice(1)} budget`} value={formatMoney(totals.limit)} />
            <Stat label="Spent on budgeted" value={formatMoney(totals.spent)} color="text-slate-900" />
            <Stat label="Spending without a budget" value={formatMoney(unbudgeted.reduce((s, c) => s + c.total, 0))}
            color="text-amber-600" />
            <Stat label={totals.left < 0 ? "Over by" : "Remaining"} value={formatMoney(Math.abs(totals.left))}
              color={totals.left < 0 ? "text-red-600" : "text-green-600"} />
          </div>

          <TableCard>
            <table className="data-table">
              <thead>
                <tr><th>Category</th><th className="num">Limit</th><th className="num">Spent</th><th className="num">Left</th><th>Progress</th><th className="actions" /></tr>
              </thead>
              <tbody>
                {budgets.map((b) => {
                  const pct = Math.round((b.spent / b.limit) * 100);
                  const bar = pct >= 100 ? "bg-red-500" : pct >= 80 ? "bg-amber-500" : "bg-green-600";
                  const left = b.limit - b.spent;
                  return (
                    <tr key={b._id}>
                      <td className="font-medium">{b.category}</td>
                      <td className="num">{formatMoney(b.available ?? b.limit)}</td>
                      <td className="num">{formatMoney(b.spent)}</td>
                      <td className={`num font-medium ${left < 0 ? "text-red-600" : "text-slate-700"}`}>
                        {left < 0 ? `-${formatMoney(-left)}` : formatMoney(left)}
                      </td>
                      <td>
                        <div className="flex items-center gap-2">
                          <Progress pct={pct} color={bar} />
                          <span className={`w-24 text-xs ${pct >= 100 ? "text-red-600" : pct >= 80 ? "text-amber-600" : "text-slate-500"}`}>
                            {pct >= 100 ? "Over budget" : pct >= 80 ? "Getting close" : "On track"} · {pct}%
                          </span>
                        </div>
                      </td>
                      <td className="actions">
                        <IconButton icon={Pencil} label="Edit" onClick={() => openEdit(b)} />
                        <IconButton icon={Trash2} label="Delete" danger onClick={() => undoableDelete({
                        key: b._id,
                        message: `Budget for ${b.category} deleted.`,
                        hide: () => setBudgets((list) => list.filter((x) => x._id !== b._id)),
                        restore: load,
                        run: () => api.delete(`/budgets/${b._id}`, { quiet: true }),
                        done: load,
                      })} />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            {budgets.length === 0 && (
              <div className="p-6 text-center text-slate-500">
                No budgets yet. Set a monthly limit for a category like Food & Dining.{" "}
                <button onClick={() => openAdd()} className="font-medium text-indigo-600 hover:underline">Add one</button>
              </div>
            )}
          </TableCard>

          {unbudgeted.length > 0 && (
            <div className="mt-8">
              <h3 className="mb-2 text-lg font-semibold">Unbudgeted Spending</h3>
              <TableCard>
                <table className="data-table">
                  <thead><tr><th>Category</th><th className="num">Spent in {monthLabel(month)}</th><th className="actions" /></tr></thead>
                  <tbody>
                    {unbudgeted.map((c) => (
                      <tr key={c._id}>
                        <td className="font-medium">{c._id}</td>
                        <td className="num font-semibold text-red-600">{formatMoney(c.total)}</td>
                        <td className="actions">
                          <button onClick={() => openAdd(c._id)} className="rounded-md border border-slate-300 px-3 py-1 text-sm font-medium hover:bg-slate-50">Set budget</button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </TableCard>
            </div>
          )}
        </>
      )}

      <Modal open={open} onClose={() => setOpen(false)} title={editing ? "Edit budget" : "Add budget"} closeOnEsc={!catOpen}>
        <form onSubmit={save} className="space-y-3">
          {formError && <p className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-600">{formError}</p>}
          <label className="block text-sm font-medium text-slate-700">Category</label>
          <select value={form.category} onChange={handleCategory} required disabled={!!editing} className={field}>
            <option value="" disabled>Select category</option>
            {options.map((c) => <option key={c} value={c}>{c}</option>)}
            {!editing && <option value="__new__">+ Create category...</option>}
          </select>
          <label className="block text-sm font-medium text-slate-700">{period === "weekly" ? "Weekly limit" : "Monthly limit"}</label>
          <input type="number" min="1" step="0.01" placeholder="e.g. 5000" value={form.limit}
            onChange={(e) => setForm({ ...form, limit: e.target.value })} required className={field} />
          <label className="flex items-center gap-2 text-sm text-slate-700"><input type="checkbox" checked={form.rollover === true} onChange={(e) => setForm({ ...form, rollover: e.target.checked })} /> Carry unused funds into the next period</label>
          <button type="submit" disabled={saving} className="w-full rounded-lg bg-indigo-600 py-2.5 font-medium text-white hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-60">
            {saving ? "Saving..." : editing ? "Save Changes" : "Add budget"}
          </button>
        </form>
      </Modal>

      <CategoryModal
        open={catOpen}
        type="expense"
        existing={expense}
        onClose={() => setCatOpen(false)}
        onCreated={(name) => { setForm((f) => ({ ...f, category: name })); reload(); }}
      />

      <ConfirmModal
        open={!!toDelete}
        message={`Delete the ${toDelete?.category} budget? Your transactions aren't affected.`}
        onClose={() => setToDelete(null)}
        onConfirm={async () => { await api.delete(`/budgets/${toDelete._id}`); toast.success("Budget deleted."); load(); }}
      />
    </div>
  );
}