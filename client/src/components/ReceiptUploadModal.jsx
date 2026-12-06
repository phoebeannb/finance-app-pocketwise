import { useEffect, useRef, useState } from "react";
import { CheckCircle2, ReceiptText, ScanLine, Upload } from "lucide-react";
import api from "../api/axios";
import { usePrefs } from "../context/PreferencesContext";
import { fmtDateTime, nowLocalInput, toStored } from "../utils/datetime";
import { getExchangeRate } from "../utils/exchangeRates";
import { resizeToDataUrl } from "../utils/imageResize";
import { scanReceipt } from "../utils/receiptOcr";
import { toast } from "../utils/toast";
import { formatMoneyIn } from "../utils/format";
import Modal from "./Modal";

const button =
  "inline-flex items-center justify-center gap-2 rounded-lg bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-60";

export default function ReceiptUploadModal({ open, onClose, onSaved }) {
  const inputRef = useRef(null);
  const { prefs } = usePrefs();
  const [status, setStatus] = useState("idle");
  const [error, setError] = useState("");
  const [added, setAdded] = useState(null);

  useEffect(() => {
    if (open) {
      setStatus("idle");
      setError("");
      setAdded(null);
    }
  }, [open]);

  const saveReceipt = async (file) => {
    setError("");
    setStatus("preparing");
    try {
      const image = await resizeToDataUrl(file);
      setStatus("scanning");
      const scanned = await scanReceipt(file, undefined, prefs.currency);
      const sourceAmount = Number(scanned.amount);
      if (!(sourceAmount > 0)) {
        setError("We couldn't find the total on that receipt. Try a clearer photo.");
        setStatus("idle");
        return;
      }

      const receiptCurrency = scanned.currency || prefs.currency;
      const targetCurrency = prefs.currency;
      setStatus("converting");
      let conversion;
      try {
        conversion = await getExchangeRate(receiptCurrency, targetCurrency);
      } catch (err) {
        setError(err.message || "Couldn't load an exchange rate. Try again.");
        setStatus("idle");
        return;
      }
      const { rate, rateDate } = conversion;
      const digits = new Intl.NumberFormat("en", { style: "currency", currency: targetCurrency })
        .resolvedOptions().maximumFractionDigits;
      const factor = 10 ** digits;
      const amount = Math.round((sourceAmount * rate + Number.EPSILON) * factor) / factor;
      let category = "";
      if (scanned.description) {
        try {
          const { data } = await api.get("/transactions/suggest", {
            params: { description: scanned.description, type: "expense" },
          });
          category = data.category || "";
        } catch {
          // Saving the receipt as an uncategorized expense keeps the upload usable.
        }
      }

      setStatus("saving");
      const { data: transaction } = await api.post("/transactions", {
        type: "expense",
        amount,
        receiptConversion: {
          sourceAmount,
          sourceCurrency: receiptCurrency,
          targetCurrency,
          rate,
          rateDate,
        },
        category,
        description: scanned.description || "Receipt expense",
        notes: "",
        tags: [],
        mood: "",
        account: null,
        toAccount: null,
        fee: 0,
        splits: [],
        date: toStored(nowLocalInput()),
      });

      let receiptAttached = true;
      try {
        await api.put(`/transactions/${transaction._id}/receipt`, { image }, { quiet: true });
      } catch {
        receiptAttached = false;
        toast.error("The expense was added, but the receipt photo could not be attached.");
      }

      toast.success(category ? "Receipt converted and expense categorized." : "Receipt converted and expense added.");
      onSaved();
      setAdded({
        amount,
        sourceAmount,
        sourceCurrency: receiptCurrency,
        targetCurrency,
        rate,
        rateDate,
        description: transaction.description,
        category: transaction.category || "Uncategorized",
        date: transaction.date,
        receiptAttached,
      });
      setStatus("done");
    } catch (err) {
      setError(err.response?.data?.message || "We couldn't scan that receipt. Try a clearer JPG or PNG photo.");
      setStatus("idle");
    }
  };

  const pick = (event) => {
    const file = event.target.files[0];
    event.target.value = "";
    if (file) saveReceipt(file);
  };

  const busy = ["preparing", "scanning", "converting", "saving"].includes(status);
  const message = {
    preparing: "Preparing receipt...",
    scanning: "Scanning receipt...",
    converting: "Detecting currency and converting...",
    saving: "Adding expense...",
  }[status];

  return (
    <Modal open={open} onClose={busy ? () => {} : onClose} title={status === "done" ? "Expense added" : "Scan Receipt"}>
      <div className="space-y-4">
        {status === "done" && added ? (
          <>
            <div className="flex flex-col items-center rounded-xl border border-green-200 bg-green-50 p-5 text-center">
              <CheckCircle2 size={42} className="text-green-600" aria-hidden="true" />
              <h4 className="mt-2 text-lg font-semibold text-green-900">Receipt scanned and added</h4>
              <p className="mt-1 text-sm text-green-800">This expense was converted and saved to your transactions.</p>
            </div>
            <div className="divide-y divide-slate-100 rounded-xl border border-slate-200">
              <div className="flex items-center gap-3 p-3">
                <ReceiptText size={20} className="text-slate-500" aria-hidden="true" />
                <span className="text-sm text-slate-600">Description</span>
                <strong className="ml-auto max-w-[60%] truncate text-right text-sm text-slate-900">{added.description}</strong>
              </div>
              <div className="flex items-center gap-3 p-3">
                <span className="text-sm text-slate-600">Amount</span>
                <strong className="ml-auto text-sm text-rose-700">
                  {formatMoneyIn(added.targetCurrency, added.amount)}
                </strong>
              </div>
              <div className="flex items-center gap-3 p-3">
                <span className="text-sm text-slate-600">Receipt total</span>
                <strong className="ml-auto text-sm text-slate-900">
                  {formatMoneyIn(added.sourceCurrency, added.sourceAmount)}
                </strong>
              </div>
              {added.sourceCurrency !== added.targetCurrency && (
                <>
                  <div className="flex items-center gap-3 p-3">
                    <span className="text-sm text-slate-600">Exchange rate</span>
                    <strong className="ml-auto text-right text-sm text-slate-900">
                      1 {added.sourceCurrency} = {formatMoneyIn(added.targetCurrency, added.rate)}
                    </strong>
                  </div>
                  <div className="px-3 py-2 text-right text-xs text-slate-500">
                    Rate updated {fmtDateTime(added.rateDate)} ·{" "}
                    <a href="https://www.exchangerate-api.com" target="_blank" rel="noreferrer" className="underline">
                      ExchangeRate-API
                    </a>
                  </div>
                </>
              )}
              <div className="flex items-center gap-3 p-3">
                <span className="text-sm text-slate-600">Category</span>
                <strong className="ml-auto text-right text-sm text-slate-900">{added.category}</strong>
              </div>
              <div className="flex items-center gap-3 p-3">
                <span className="text-sm text-slate-600">Added</span>
                <strong className="ml-auto text-right text-sm text-slate-900">{fmtDateTime(added.date)}</strong>
              </div>
              <div className="flex items-center gap-3 p-3">
                <span className="text-sm text-slate-600">Receipt</span>
                <strong className={`ml-auto text-sm ${added.receiptAttached ? "text-green-700" : "text-amber-700"}`}>
                  {added.receiptAttached ? "Attached" : "Not attached"}
                </strong>
              </div>
            </div>
            <button type="button" onClick={onClose} className={`${button} w-full`}>Done</button>
          </>
        ) : (
          <>
        <p className="text-sm leading-6 text-slate-600">
          Upload a receipt to detect its currency and automatically record the converted expense.
        </p>
        <input ref={inputRef} type="file" accept="image/*" capture="environment" onChange={pick} className="hidden" />
        {error && <p role="alert" className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">{error}</p>}
        <button type="button" onClick={() => inputRef.current?.click()} disabled={busy} className={`${button} w-full`}>
          {busy ? <ScanLine size={17} className="animate-pulse" aria-hidden="true" /> : <Upload size={17} aria-hidden="true" />}
          {busy ? message : "Upload receipt"}
        </button>
        {error && <p className="text-center text-xs text-slate-500">You can upload another photo to try again.</p>}
          </>
        )}
      </div>
    </Modal>
  );
}
