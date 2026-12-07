import { useCallback, useEffect, useMemo, useState } from "react";
import { Link, NavLink, Outlet, useLocation, useNavigate, useSearchParams } from "react-router-dom";
import {
  LayoutDashboard, Landmark, ArrowLeftRight, Gauge, CalendarClock, Target, BarChart3, Settings,
  LogOut, Plus, MoreHorizontal, Users, Search, Sun, Moon, ChevronLeft, ChevronRight,
  ChevronDown, ArrowRight, CircleHelp,
} from "lucide-react";
import api from "../api/axios";
import { useAuth } from "../context/AuthContext";
import { QuickAddContext } from "../context/QuickAddContext";
import TransactionModal from "./TransactionModal";
import QuickAdd from "./QuickAdd";
import ReceiptUploadModal from "./ReceiptUploadModal";
import BillQuickAdd from "./BillQuickAdd";
import Modal from "./Modal";
import Shortcuts from "./Shortcuts";
import ConfirmModal from "./ConfirmModal";
import NotificationCenter from "./NotificationCenter";
import GlobalSearchModal from "./GlobalSearchModal";
import { usePrefs } from "../context/PreferencesContext";

const OVERVIEW = { to: "/", label: "Overview", icon: LayoutDashboard, end: true };
const ACCOUNTS = { to: "/accounts", label: "Wallets", icon: Landmark };
const TRANSACTIONS = { to: "/transactions", label: "Transactions", icon: ArrowLeftRight };
const DEBTS = { to: "/debts", label: "Who Owes You", icon: Users };
const BUDGETS = { to: "/budgets", label: "Budgets", icon: Gauge, badge: "budgets" };
const UPCOMING = { to: "/bills", label: "Upcoming", icon: CalendarClock, badge: "bills" };
const GOALS = { to: "/goals", label: "Goals", icon: Target };
const REPORTS = { to: "/reports", label: "Insights", icon: BarChart3 };
const SETTINGS = { to: "/settings", label: "Settings", icon: Settings };
const HELP = { to: "/setup", label: "Help & Support", icon: CircleHelp };

const GROUPS = [
  { title: "", links: [OVERVIEW, ACCOUNTS, TRANSACTIONS, DEBTS, UPCOMING] },
  { title: "Planning", links: [BUDGETS, GOALS, REPORTS] },
  { title: "More", links: [SETTINGS, HELP] },
];
const MORE = [ACCOUNTS, TRANSACTIONS, DEBTS, UPCOMING, GOALS, REPORTS, SETTINGS, HELP];

const daysUntil = (iso) => {
  const d = new Date();
  const today = Date.UTC(d.getFullYear(), d.getMonth(), d.getDate());
  return Math.round((new Date(iso).getTime() - today) / 86400000);
};

// How many budgets are used up, and how many bills are due within 3 days
function useBadges(trigger) {
  const [badges, setBadges] = useState({ budgets: 0, bills: 0 });
  useEffect(() => {
    let alive = true;
    const load = () =>
      Promise.all([api.get("/budgets"), api.get("/recurring")])
        .then(([b, r]) => {
          if (!alive) return;
          setBadges({
            budgets: b.data.filter((x) => x.limit > 0 && x.spent >= x.limit).length,
            bills: r.data.filter((x) => x.active && x.type === "expense" && daysUntil(x.nextDate) <= 3).length,
          });
        })
        .catch(() => {});
    load();
    const t = setInterval(load, 5 * 60 * 1000);
    return () => { alive = false; clearInterval(t); };
  }, [trigger]);
  return badges;
}

const badgeText = (key, n) => (key === "budgets" ? `${n} over budget` : `${n} due soon`);
const badgeColor = (key) => (key === "budgets" ? "bg-red-600" : "bg-amber-600");

function Brand({ labels }) {
  return (
    <div className="flex items-center gap-2.5">
      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white/10 p-1 ring-1 ring-white/10">
        <img src="/pocketwise-mark.svg" alt="" className="h-8 w-8 object-contain" />
      </span>
      {labels && <span className="text-base font-semibold tracking-tight text-white">PocketWise</span>}
    </div>
  );
}

function NavItem({ item, labels, badges }) {
  const count = item.badge ? badges[item.badge] : 0;
  return (
    <NavLink to={item.to} end={item.end} title={labels ? undefined : item.label} aria-label={labels ? undefined : item.label}
      className={({ isActive }) =>
        `relative flex items-center rounded-xl text-sm font-medium transition-colors ${labels ? "gap-3 px-3 py-2.5" : "h-11 w-11 justify-center"} ${
          isActive ? "bg-gradient-to-r from-indigo-600 to-violet-600 text-white shadow-lg shadow-indigo-950/25" : "text-slate-300 hover:bg-white/10 hover:text-white"
        }`}>
      {({ isActive }) => (
        <>
          <item.icon className={`nav-icon ${isActive ? "text-white" : "text-indigo-200"}`} size={18} aria-hidden="true" />
          {labels && <span className="flex-1">{item.label}</span>}
          {count > 0 && (labels ? (
            <span className={`rounded-full px-2 py-0.5 text-xs font-semibold text-white ${badgeColor(item.badge)}`}>
              {count}<span className="sr-only"> {badgeText(item.badge, count)}</span>
            </span>
          ) : (
            <span className={`absolute right-1 top-1 h-2.5 w-2.5 rounded-full ${badgeColor(item.badge)}`}>
              <span className="sr-only">{badgeText(item.badge, count)}</span>
            </span>
          ))}
        </>
      )}
    </NavLink>
  );
}

function ProfileFooter({ user, labels, onLogout }) {
  const [open, setOpen] = useState(false);
  const initials = (user?.name || "PocketWise")
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0])
    .join("")
    .toUpperCase();

  return (
    <div className="relative shrink-0">
      <button type="button" onClick={() => setOpen((value) => !value)}
        aria-label="Open profile menu" aria-expanded={open} aria-haspopup="menu"
        title={labels ? undefined : user?.name || "Profile"}
        className={`flex min-h-11 w-full items-center gap-2.5 rounded-xl px-1.5 text-left text-sm text-slate-200 transition-colors hover:bg-white/10 ${labels ? "" : "justify-center px-0"}`}>
        <span className="flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-full bg-indigo-200 text-xs font-bold text-indigo-950">
          {user?.profilePhoto
            ? <img src={user.profilePhoto} alt="" className="h-full w-full object-cover" />
            : initials}
        </span>
        {labels && (
          <>
            <span className="min-w-0 flex-1 truncate">{user?.name || "Your profile"}</span>
            <ChevronDown size={16} className="shrink-0 text-indigo-200" aria-hidden="true" />
          </>
        )}
      </button>
      {open && (
        <div role="menu" aria-label="Profile menu"
          className={`absolute z-50 min-w-52 rounded-xl border border-slate-700 bg-slate-800 p-2 shadow-xl shadow-black/30 ${labels ? "bottom-full left-0 right-0 mb-2" : "bottom-0 left-full ml-3"}`}>
          <div className="border-b border-slate-700 px-3 py-2">
            <p className="truncate text-sm font-semibold text-white">{user?.name || "Your profile"}</p>
            {user?.email && <p className="truncate text-xs text-slate-300">{user.email}</p>}
          </div>
          <NavLink to="/settings?tab=profile" role="menuitem" onClick={() => setOpen(false)}
            className="mt-1 flex min-h-10 items-center gap-2 rounded-lg px-3 text-sm font-medium text-slate-200 hover:bg-white/10">
            <Settings size={16} aria-hidden="true" /> Settings
          </NavLink>
          <button type="button" role="menuitem" onClick={() => { setOpen(false); onLogout(); }}
            className="flex min-h-10 w-full items-center gap-2 rounded-lg px-3 text-left text-sm font-medium text-rose-300 hover:bg-white/10">
            <LogOut size={16} aria-hidden="true" /> Log out
          </button>
        </div>
      )}
    </div>
  );
}

// The side menu, used full-width on desktop and as an icon rail on tablets
function SideNav({ labels, onToggle, badges, user, onLogout }) {
  return (
    <div className="flex h-full flex-col p-3">
      <div className={`mb-6 flex items-center ${labels ? "justify-between px-1" : "flex-col gap-3"}`}>
        <Brand labels={labels} />
        {onToggle && (
          <button type="button" onClick={onToggle} aria-label={labels ? "Collapse the menu" : "Show menu labels"}
            title={labels ? "Collapse the menu" : "Show menu labels"}
            className="rounded-xl p-2 text-slate-400 hover:bg-white/10 hover:text-white">
            {labels ? <ChevronLeft size={18} aria-hidden="true" /> : <ChevronRight size={18} aria-hidden="true" />}
          </button>
        )}
      </div>

      <nav aria-label="Main" className="flex-1 space-y-1 overflow-y-auto">
        {GROUPS.map((g) => (
          <div key={g.title}>
            {labels && g.title && <div className="px-3 pb-1 pt-4 text-[10px] font-semibold uppercase tracking-[0.18em] text-slate-400">{g.title}</div>}
            <div className="grid gap-1">
              {g.links.map((l) => <NavItem key={l.to} item={l} labels={labels} badges={badges} />)}
            </div>
          </div>
        ))}
      </nav>
      {labels ? (
        <Link to="/goals" className="mt-4 mb-3 flex shrink-0 flex-col items-center rounded-2xl bg-gradient-to-br from-violet-700 via-indigo-700 to-violet-800 px-3 py-4 text-center text-white shadow-lg shadow-indigo-950/30">
          <Target size={23} className="mb-2 text-indigo-100" aria-hidden="true" />
          <span className="text-sm font-bold">Set a savings goal!</span>
          <span className="mt-1 text-xs text-indigo-100">Turn your dreams into plans.</span>
          <span className="mt-3 inline-flex items-center gap-1 rounded-full bg-white px-3 py-1.5 text-xs font-semibold text-indigo-800">
            Create Goal <ArrowRight size={14} aria-hidden="true" />
          </span>
        </Link>
      ) : (
        <Link to="/goals" title="Create a savings goal" aria-label="Create a savings goal"
          className="my-3 flex h-11 w-11 shrink-0 items-center justify-center self-center rounded-xl bg-gradient-to-br from-violet-700 to-indigo-700 text-white shadow-md">
          <Target size={19} aria-hidden="true" />
        </Link>
      )}
      <div className="shrink-0 border-t border-white/10 pt-2">
        <ProfileFooter user={user} labels={labels} onLogout={onLogout} />
      </div>
    </div>
  );
}

function TabLink({ item, badges }) {
  const count = item.badge ? badges[item.badge] : 0;
  return (
    <NavLink to={item.to} end={item.end}
      className={({ isActive }) =>
        `relative flex min-h-14 flex-1 flex-col items-center justify-center gap-0.5 text-[11px] font-medium ${isActive ? "text-indigo-700" : "text-slate-600"}`}>
      <item.icon className="nav-icon" size={22} aria-hidden="true" />
      {item.label}
      {count > 0 && (
        <span className={`absolute right-[22%] top-2 h-2.5 w-2.5 rounded-full ${badgeColor(item.badge)}`}>
          <span className="sr-only">{badgeText(item.badge, count)}</span>
        </span>
      )}
    </NavLink>
  );
}

export default function Layout() {
  const { user, logout } = useAuth();
  const { prefs, save } = usePrefs();
  const location = useLocation();
  const navigate = useNavigate();
  const [search, setSearch] = useState("");
  const [searchOpen, setSearchOpen] = useState(false);
  const [wide, setWide] = useState(false); // tablet rail: show labels or not
  const [desktopWide, setDesktopWide] = useState(true);
  const [quickOpen, setQuickOpen] = useState(false);
  const [billQuickOpen, setBillQuickOpen] = useState(false);
  const [quickInitial, setQuickInitial] = useState(null);
  const [fullOpen, setFullOpen] = useState(false);
  const [fullInitial, setFullInitial] = useState(null);
  const [receiptOpen, setReceiptOpen] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);
  const [logoutOpen, setLogoutOpen] = useState(false);
  const [refresh, setRefresh] = useState(0);
  const [params, setParams] = useSearchParams();
  const badges = useBadges(`${location.pathname}-${refresh}`);

  const saved = useCallback(() => setRefresh((k) => k + 1), []);
  const ctx = useMemo(() => ({
    open: (initial) => { setQuickInitial(initial || null); setQuickOpen(true); },
    openBill: () => setBillQuickOpen(true),
    openReceipt: () => setReceiptOpen(true),
    refresh: saved,
  }), [saved]);
  const openFull = (initial) => { setFullInitial(initial || null); setQuickOpen(false); setFullOpen(true); };
  const requestLogout = () => {
    setMoreOpen(false);
    setLogoutOpen(true);
  };
  const submitSearch = (e) => {
    e.preventDefault();
    const query = search.trim();
    if (query) setSearchOpen(true);
  };

  // Opened from the installed app's shortcut (/?add=1)
  useEffect(() => {
    if (params.get("add")) {
      setQuickOpen(true);
      setParams({}, { replace: true });
    }
  }, [params, setParams]);

  useEffect(() => { setMoreOpen(false); }, [location.pathname]);

  return (
    <QuickAddContext.Provider value={ctx}>
      <div className="app-shell min-h-screen w-full bg-[#f7f8fc] text-slate-900 sm:flex">
        <a href="#main-content" className="sr-only fixed left-3 top-3 z-[100] rounded-lg bg-white px-4 py-3 font-medium text-indigo-700 shadow-lg focus:not-sr-only">
          Skip to main content
        </a>
        {/* Desktop: full side menu */}
        <aside className={`sticky top-0 hidden h-screen shrink-0 border-r border-slate-800 bg-gradient-to-b from-slate-900 via-slate-900 to-indigo-950 text-white shadow-xl shadow-slate-900/10 lg:block ${desktopWide ? "w-64" : "w-[72px]"}`}>
          <SideNav labels={desktopWide} onToggle={() => setDesktopWide((value) => !value)} badges={badges} user={user} onLogout={requestLogout} />
        </aside>

        {/* Tablet: icon rail (tap the arrow to show names) */}
        <aside className={`sticky top-0 hidden h-screen shrink-0 border-r border-slate-800 bg-gradient-to-b from-slate-900 via-slate-900 to-indigo-950 text-white shadow-xl shadow-slate-900/10 sm:block lg:hidden ${wide ? "w-56" : "w-[72px]"}`}>
          <SideNav labels={wide} onToggle={() => setWide((w) => !w)} badges={badges} user={user} onLogout={requestLogout} />
        </aside>

        <main id="main-content" tabIndex={-1} className="app-main min-w-0 flex-1 p-4 pb-28 outline-none sm:p-6 sm:pb-8 lg:p-8">
          <header className="app-surface relative z-50 -mx-4 -mt-4 mb-6 flex flex-wrap items-center gap-3 border-b border-slate-200/80 bg-white/95 px-4 py-3 shadow-[0_8px_24px_rgb(15_23_42_/_0.04)] backdrop-blur-xl sm:-mx-6 sm:-mt-6 sm:px-6 lg:-mx-8 lg:-mt-8 lg:px-8">
            <form onSubmit={submitSearch} className="relative min-w-[min(100%,18rem)] flex-1 sm:max-w-xl">
              <Search size={17} aria-hidden="true" className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-600" />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search transactions, bills…"
                aria-label="Search transactions, bills, accounts and more"
                className="h-11 w-full rounded-lg border border-slate-300 bg-white py-2 pl-9 pr-3 text-sm text-slate-800 shadow-sm outline-none placeholder:text-slate-600 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100"
              />
              <kbd className="pointer-events-none absolute right-3 top-1/2 hidden -translate-y-1/2 rounded border border-slate-200 bg-slate-50 px-1.5 py-0.5 text-[10px] font-medium text-slate-500 sm:block">Ctrl K</kbd>
            </form>
            <div className="relative ml-auto flex items-center gap-2">
              <button type="button" onClick={() => save({ theme: prefs.theme === "dark" ? "light" : "dark" })}
                aria-label={`Switch to ${prefs.theme === "dark" ? "light" : "dark"} mode`} title="Toggle light/dark mode"
                className="flex h-10 w-10 items-center justify-center rounded-full text-slate-500 hover:bg-slate-100 hover:text-slate-900">
                {prefs.theme === "dark" ? <Sun size={18} aria-hidden="true" /> : <Moon size={18} aria-hidden="true" />}
              </button>
              <NotificationCenter compact />
            </div>
          </header>
          {/* Changing the key reloads the page you're on, so new data shows up after saving */}
          <div key={refresh}>
            <Outlet />
          </div>
        </main>

        {/* Phone: bottom tab bar */}
        <nav aria-label="Main" className="app-surface pb-safe fixed inset-x-0 bottom-0 z-40 border-t border-slate-200/80 bg-white/95 shadow-[0_-4px_18px_rgb(15_23_42_/_0.08)] backdrop-blur sm:hidden">
          <div className="mx-auto flex max-w-md items-end justify-around px-2">
            <TabLink item={OVERVIEW} badges={badges} />
            <TabLink item={TRANSACTIONS} badges={badges} />
            <div className="flex flex-1 justify-center">
              <button type="button" onClick={() => setQuickOpen(true)} aria-label="Add transaction"
                className="-mt-5 flex h-14 w-14 items-center justify-center rounded-full bg-indigo-600 text-white shadow-md ring-4 ring-white hover:bg-indigo-700">
                <Plus size={28} aria-hidden="true" />
              </button>
            </div>
            <TabLink item={BUDGETS} badges={badges} />
            <button type="button" onClick={() => setMoreOpen(true)} aria-expanded={moreOpen} aria-haspopup="dialog"
              className="relative flex min-h-14 flex-1 flex-col items-center justify-center gap-0.5 text-[11px] font-medium text-slate-600">
              <MoreHorizontal size={22} aria-hidden="true" />
              More
              {badges.bills > 0 && (
                <span className="absolute right-[22%] top-2 h-2.5 w-2.5 rounded-full bg-amber-600">
                  <span className="sr-only">{badgeText("bills", badges.bills)}</span>
                </span>
              )}
            </button>
          </div>
        </nav>

        <Shortcuts onAdd={() => setQuickOpen(true)} onLogout={requestLogout} />
        <GlobalSearchModal open={searchOpen} query={search.trim()} onClose={() => setSearchOpen(false)} onNavigate={(path) => { setSearchOpen(false); navigate(path); }} />
        <QuickAdd open={quickOpen} initial={quickInitial} onClose={() => setQuickOpen(false)} onSaved={saved} onMore={openFull} />
        <ReceiptUploadModal open={receiptOpen} onClose={() => setReceiptOpen(false)} onSaved={saved} />
        <BillQuickAdd open={billQuickOpen} onClose={() => setBillQuickOpen(false)} onSaved={saved} />
        <TransactionModal open={fullOpen} initial={fullInitial} onClose={() => setFullOpen(false)} onSaved={saved} />

        <Modal open={moreOpen} onClose={() => setMoreOpen(false)} title="More">
          <ul className="divide-y divide-slate-100">
            {MORE.map((l) => (
              <li key={l.to}>
                <NavLink to={l.to} onClick={() => setMoreOpen(false)}
                  className="flex min-h-12 items-center gap-3 py-2 text-base font-medium text-slate-800">
                  <l.icon size={20} className="text-slate-500" aria-hidden="true" />
                  <span className="flex-1">{l.label}</span>
                  {l.badge && badges[l.badge] > 0 && (
                    <span className={`rounded-full px-2 py-0.5 text-xs font-semibold text-white ${badgeColor(l.badge)}`}>
                      {badges[l.badge]}<span className="sr-only"> {badgeText(l.badge, badges[l.badge])}</span>
                    </span>
                  )}
                </NavLink>
              </li>
            ))}
            <li>
              <button type="button" onClick={requestLogout} className="flex min-h-12 w-full items-center gap-3 py-2 text-base font-medium text-red-600">
                <LogOut size={20} aria-hidden="true" /> Log out
              </button>
            </li>
          </ul>
        </Modal>
        <ConfirmModal
          open={logoutOpen}
          title="Log out?"
          message="Are you sure you want to log out of PocketWise?"
          confirmLabel="Log out"
          onClose={() => setLogoutOpen(false)}
          onConfirm={logout}
        />
      </div>
    </QuickAddContext.Provider>
  );
}