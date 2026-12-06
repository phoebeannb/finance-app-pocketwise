const rateCache = new Map();
const fallbackCacheDuration = 30 * 60 * 1000;

export async function getExchangeRate(from, to) {
  if (!/^[A-Z]{3}$/.test(from) || !/^[A-Z]{3}$/.test(to)) {
    throw new Error("Choose a valid receipt currency.");
  }
  if (from === to) return { rate: 1, rateDate: new Date().toISOString() };

  const cached = rateCache.get(from);
  let rates = cached?.expiresAt > Date.now() ? cached : null;
  if (!rates) {
    let response;
    try {
      response = await fetch(`https://open.er-api.com/v6/latest/${from}`);
    } catch {
      throw new Error("Couldn't load an exchange rate. Check your connection and try again.");
    }
    if (!response.ok) throw new Error("Couldn't load an exchange rate. Try again later.");

    const data = await response.json();
    const updatedAt = Number(data.time_last_update_unix) * 1000;
    const nextUpdate = Number(data.time_next_update_unix) * 1000;
    rates = {
      rates: data.result === "success" ? data.rates : null,
      rateDate: Number.isFinite(updatedAt) && updatedAt > 0 ? new Date(updatedAt).toISOString() : "",
      expiresAt: Number.isFinite(nextUpdate) && nextUpdate > Date.now()
        ? nextUpdate
        : Date.now() + fallbackCacheDuration,
    };
    if (!rates.rates) throw new Error("The exchange-rate service couldn't provide rates for that currency.");
    rateCache.set(from, rates);
  }

  const rate = Number(rates.rates[to]);
  if (!Number.isFinite(rate) || rate <= 0) {
    throw new Error(`No exchange rate is available for ${from} to ${to}.`);
  }
  if (!rates.rateDate) throw new Error("The exchange-rate service returned an invalid update date.");
  return { rate, rateDate: rates.rateDate };
}
