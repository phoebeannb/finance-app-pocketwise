import { useEffect, useId, useRef, useState } from "react";
import { Bell, CheckCircle2, X } from "lucide-react";
import { Link } from "react-router-dom";
import api from "../api/axios";
import { toast } from "../utils/toast";

const tone = {
  red: "bg-red-50 text-red-700",
  amber: "bg-amber-50 text-amber-700",
  indigo: "bg-indigo-50 text-indigo-700",
  green: "bg-green-50 text-green-700",
};

export default function NotificationCenter({ compact = false }) {
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState([]);
  const [error, setError] = useState("");
  const rootRef = useRef(null);
  const popoverId = useId();
  const unread = items.filter((item) => !item.readAt);

  const load = () => api.get("/notifications")
    .then(({ data }) => { setItems(data); setError(""); })
    .catch(() => setError("Notifications are temporarily unavailable."));

  useEffect(() => {
    void load();
    const timer = setInterval(() => { void load(); }, 5 * 60 * 1000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    if (!open) return undefined;
    const closeOnOutsideClick = (event) => {
      if (!rootRef.current?.contains(event.target)) setOpen(false);
    };
    const closeOnEscape = (event) => {
      if (event.key === "Escape") setOpen(false);
    };
    document.addEventListener("pointerdown", closeOnOutsideClick);
    document.addEventListener("keydown", closeOnEscape);
    return () => {
      document.removeEventListener("pointerdown", closeOnOutsideClick);
      document.removeEventListener("keydown", closeOnEscape);
    };
  }, [open]);

  const markRead = async (id) => {
    try {
      await api.post(`/notifications/${id}/read`, {}, { quiet: true });
      setItems((current) => current.map((item) => item._id === id
        ? { ...item, readAt: new Date().toISOString() }
        : item));
      setError("");
    } catch {
      const message = "Could not mark this notification as read.";
      setError(message);
      toast.error(message);
    }
  };

  const markAllRead = async () => {
    try {
      await api.post("/notifications/read-all", {}, { quiet: true });
      const readAt = new Date().toISOString();
      setItems((current) => current.map((item) => ({ ...item, readAt })));
      setError("");
    } catch {
      setError("Could not mark notifications as read. Please try again.");
    }
  };

  const toggleOpen = () => {
    if (open) {
      setOpen(false);
      return;
    }
    setOpen(true);
    void load();
  };

  return (
    <div ref={rootRef} className={compact ? "relative" : "fixed right-4 top-4 z-30 sm:right-6 sm:top-6 lg:right-8 lg:top-8"}>
      <button type="button" onClick={toggleOpen}
        aria-label={`Notifications${unread.length ? `, ${unread.length} unread` : ""}`}
        aria-expanded={open} aria-controls={popoverId} title="Notifications"
        className="relative flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-slate-200 bg-white text-slate-600 shadow-sm">
        <Bell size={18} aria-hidden="true" />
        {unread.length > 0 && (
          <span className="absolute -right-1 -top-1 flex h-5 min-w-5 items-center justify-center rounded-full bg-red-600 px-1 text-[10px] font-bold text-white">
            {unread.length > 9 ? "9+" : unread.length}
          </span>
        )}
      </button>

      {open && (
        <section id={popoverId} role="dialog" aria-modal="false" aria-label="Notifications"
          className="absolute right-0 top-full z-[70] mt-2 flex max-h-[75vh] w-96 max-w-[calc(100vw-1.5rem)] flex-col overflow-hidden rounded-xl border border-slate-200 bg-white text-slate-900 shadow-2xl">
          <div className="flex items-center justify-between gap-3 border-b border-slate-100 px-4 py-3">
            <h2 className="text-base font-semibold">Notifications</h2>
            <button type="button" onClick={() => setOpen(false)} aria-label="Close notifications"
              className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-800">
              <X size={18} aria-hidden="true" />
            </button>
          </div>

          {error && <p role="alert" className="mx-3 mt-3 rounded-lg bg-red-50 p-3 text-sm text-red-700">{error}</p>}

          {items.length === 0 && !error ? (
            <div className="flex flex-col items-center px-4 py-8 text-center">
              <CheckCircle2 className="mb-3 text-green-600" size={32} aria-hidden="true" />
              <p className="font-semibold">You’re all caught up</p>
            </div>
          ) : items.length > 0 ? (
            <ul className="max-h-[55vh] space-y-1 overflow-y-auto p-2">
              {items.map((item) => (
                <li key={item._id}>
                  <Link to={item.to} onClick={() => {
                    if (!item.readAt) void markRead(item._id);
                    setOpen(false);
                  }}
                    className={`flex items-start gap-3 rounded-xl p-3 transition-colors hover:bg-slate-50 ${item.readAt ? "opacity-60" : ""}`}>
                    <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${tone[item.tone] || tone.indigo}`}>
                      <Bell size={17} aria-hidden="true" />
                    </span>
                    <span className="min-w-0">
                      <span className="block text-sm font-semibold">{item.title}</span>
                      <span className="mt-0.5 block text-xs text-slate-600">{item.detail}</span>
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          ) : null}

          {unread.length > 0 && (
            <div className="border-t border-slate-100 p-3">
              <button type="button" onClick={markAllRead}
                className="w-full rounded-lg border border-slate-300 py-2 text-sm font-medium hover:bg-slate-50">
                Mark all as read
              </button>
            </div>
          )}
        </section>
      )}
    </div>
  );
}
