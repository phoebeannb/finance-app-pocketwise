import { createWorker } from "tesseract.js";

const moneyPattern = /(?:₱|PHP|USD|EUR|GBP|JPY|SGD|AUD|CAD|HKD|CNY|KRW|AED|SAR|NPR|INR|THB|MYR|IDR|US\$|AU\$|CA\$|C\$|SG\$|S\$|HK\$|€|£|¥|₹|₩|฿|\$|RM|Rp\.?|P)\s*([0-9][0-9,]*(?:\.[0-9]{1,2})?)|([0-9][0-9,]*\.[0-9]{1,2})/gi;
const datePattern = /\b(?:\d{1,2}[/-]\d{1,2}[/-]\d{2,4}|\d{4}[/-]\d{1,2}[/-]\d{1,2})\b/;
const currencyCodes = [
  "PHP", "USD", "EUR", "GBP", "JPY", "SGD", "AUD", "CAD", "HKD",
  "CNY", "KRW", "AED", "SAR", "NPR", "INR", "THB", "MYR", "IDR",
];

const numberValue = (value) => Number(String(value).replace(/,/g, ""));

function detectReceiptCurrency(text, fallbackCurrency) {
  const code = text.match(new RegExp(`\\b(${currencyCodes.join("|")})\\b`, "i"));
  if (code) return code[1].toUpperCase();
  if (/₱|(?:^|\W)P\s*[0-9]/i.test(text)) return "PHP";
  if (/€/.test(text)) return "EUR";
  if (/£/.test(text)) return "GBP";
  if (/₹/.test(text)) return "INR";
  if (/₩/.test(text)) return "KRW";
  if (/฿/.test(text)) return "THB";
  if (/\b(?:US\$|\$US)/i.test(text)) return "USD";
  if (/\b(?:AU\$|A\$)/i.test(text)) return "AUD";
  if (/\b(?:CA\$|C\$)/i.test(text)) return "CAD";
  if (/\b(?:SG\$|S\$)/i.test(text)) return "SGD";
  if (/\bHK\$/i.test(text)) return "HKD";
  if (/\bRM\s*[0-9]/i.test(text)) return "MYR";
  if (/\bRp\.?\s*[0-9]/i.test(text)) return "IDR";
  if (/\$/.test(text)) {
    if (/\b(?:USA|United States|American)\b/i.test(text)) return "USD";
    if (/\bCanada\b/i.test(text)) return "CAD";
    if (/\bAustralia\b/i.test(text)) return "AUD";
    if (/\bSingapore\b/i.test(text)) return "SGD";
    if (/\bHong Kong\b/i.test(text)) return "HKD";
    return ["USD", "CAD", "AUD", "SGD", "HKD"].includes(fallbackCurrency) ? fallbackCurrency : "USD";
  }
  if (/¥/.test(text)) {
    if (/\b(?:Japan|Japanese)\b/i.test(text)) return "JPY";
    if (/\b(?:China|Chinese)\b/i.test(text)) return "CNY";
    return ["JPY", "CNY"].includes(fallbackCurrency) ? fallbackCurrency : "JPY";
  }
  return currencyCodes.includes(fallbackCurrency) ? fallbackCurrency : "PHP";
}

export function parseReceiptText(text, fallbackCurrency = "PHP") {
  const lines = text.split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
  const amounts = [...text.matchAll(moneyPattern)]
    .map((match) => numberValue(match[1] || match[2]))
    .filter((value) => Number.isFinite(value) && value > 0);
  const totalLine =
    lines.find((line) => /grand total|amount due|balance due|total due/i.test(line)) ||
    lines.find((line) => /\btotal\b/i.test(line) && !/subtotal|tax/i.test(line));
  const totalMatch = totalLine?.match(/(?:₱|PHP|P|#|\$|£)?\s*([0-9][0-9,]*(?:\.[0-9]{1,2})?)/i);
  const expenseLines = lines.filter((line) => !/subtotal|grand total|amount due|balance|total|tax|vat|discount|cash|change|payment|tender/i.test(line));
  const expenseAmounts = expenseLines
    .map((line) => {
      const matches = [...line.matchAll(moneyPattern)];
      const match = matches.at(-1);
      return match ? numberValue(match[1] || match[2]) : 0;
    })
    .filter((value) => Number.isFinite(value) && value > 0);
  const amount = totalMatch
    ? numberValue(totalMatch[1])
    : expenseAmounts.reduce((sum, value) => sum + value, 0) || Math.max(...amounts, 0);
  const description = lines.find((line) => /[A-Za-z]{3,}/.test(line) && !/receipt|invoice|total|date|cashier|thank/i.test(line)) || "";
  const date = text.match(datePattern)?.[0] || "";
  return { description: description.slice(0, 200), amount: amount || "", currency: detectReceiptCurrency(text, fallbackCurrency), date, text };
}

export async function scanReceipt(image, onProgress, fallbackCurrency = "PHP") {
  const worker = await createWorker("eng", 1, {
    logger: (message) => onProgress?.(message.progress || 0),
  });
  try {
    const { data } = await worker.recognize(image);
    return parseReceiptText(data.text, fallbackCurrency);
  } finally {
    await worker.terminate();
  }
}
