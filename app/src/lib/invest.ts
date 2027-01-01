// Stock portfolio: holdings from trades, live prices from Finnhub (with the person's own key), USD→COP rate.
import type { Data, Investments, Quote, Trade } from './types';
import { getData, setData } from './store';
import { CURRENCY_LIST, codeOf } from './currency';

export interface Holding {
  ticker: string; name: string; currency: 'USD' | 'COP'; qty: number; avgCost: number; invested: number; realized: number;
  price: number; value: number; gain: number; gainPct: number; dayChange: number; dayChangePct: number; quote?: Quote; firstTs: number;
  /** Value and figures converted to the app currency. */
  valueLocal: number; investedLocal: number; gainLocal: number; dayChangeLocal: number;
}

/** Rough rates per US dollar, used only until the first live update arrives (they move; the live ones win). */
const FX_FALLBACK: Record<string, number> = { EUR: 0.92, GBP: 0.79, MXN: 18, ARS: 1000, CLP: 950, PEN: 3.7, UYU: 40, PYG: 7500, BOB: 6.9, BRL: 5.5, CRC: 510, GTQ: 7.7, HNL: 25, NIO: 36.7, DOP: 60, VES: 40, CUP: 120 };
/** How much of the app's currency one US dollar is worth. */
export function perUsd(inv: Investments, app: string) {
  const code = codeOf(app);
  if (code === 'COP') return inv.usdRate || 4000;
  if (code === 'USD') return 1;
  return inv.fxPerUsd?.[code] || FX_FALLBACK[code] || 1;
}
/** A dollar or peso amount in the app's currency `app` (dollars go straight; pesos go through dollars). */
export function convert(inv: Investments, amt: number, cur: 'USD' | 'COP', app: string) {
  if (cur === 'COP') return app === 'COP' ? amt : (amt / (inv.usdRate || 4000)) * perUsd(inv, app);
  return amt * perUsd(inv, app);
}
/** USD or COP amount → app currency. */
export const toLocal = (inv: Investments, amt: number, cur: 'USD' | 'COP') => convert(inv, amt, cur, getData().settings.currency);

/** Average-cost holdings, in the order each ticker was first bought (so colors stay put). */
export function holdings(d: Data): Holding[] {
  const inv = d.investments, by = new Map<string, Trade[]>();
  [...inv.trades].sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : a.ts - b.ts)).forEach(t => { by.set(t.ticker, [...(by.get(t.ticker) || []), t]); });
  const out: Holding[] = [];
  by.forEach((ts, ticker) => {
    let qty = 0, cost = 0, realized = 0;
    ts.forEach(t => {
      if (t.side === 'buy') { cost += t.qty * t.price + t.fee; qty += t.qty; }
      else { const avg = qty ? cost / qty : 0, q = Math.min(t.qty, qty); realized += q * (t.price - avg) - t.fee; cost -= avg * q; qty -= q; }
    });
    const q = inv.quotes[ticker], last = ts[ts.length - 1];
    const price = q?.price ?? last.price, value = qty * price, invested = cost;
    // "Today" only counts from a price of the last 4 days (a long weekend): without a key, the last one stays forever.
    const fresh = !!q && !q.manual && Date.now() - q.at < 4 * 864e5;
    const dayChange = q && fresh ? qty * q.change : 0;
    const cur = last.currency;
    out.push({
      ticker, name: q?.name || last.name || ticker, currency: cur, qty, avgCost: qty ? cost / qty : 0, invested, realized,
      price, value, gain: value - invested, gainPct: invested ? (value - invested) / invested : 0, dayChange, dayChangePct: q && fresh ? q.changePct / 100 : 0, quote: q,
      firstTs: ts[0].ts, valueLocal: toLocal(inv, value, cur), investedLocal: toLocal(inv, invested, cur), gainLocal: toLocal(inv, value - invested, cur), dayChangeLocal: toLocal(inv, dayChange, cur)
    });
  });
  return out.filter(h => h.qty > 1e-9);
}

const API = 'https://finnhub.io/api/v1';
async function fh<T>(path: string, key: string): Promise<T> {
  const r = await fetch(`${API}${path}${path.includes('?') ? '&' : '?'}token=${encodeURIComponent(key)}`);
  if (r.status === 401 || r.status === 403) throw new Error('key');
  if (r.status === 429) throw new Error('limit');
  if (!r.ok) throw new Error('http ' + r.status);
  return r.json();
}

/** Each person's own Finnhub key (Investments → Prices). None is built in: its free plan is for personal use only. */
export const finnhubKey = (d: { settings: { finnhubKey?: string } }) => d.settings.finnhubKey;

export interface SymbolMatch { symbol: string; description: string; type: string }
export async function searchSymbols(q: string): Promise<SymbolMatch[]> {
  const key = finnhubKey(getData());
  if (!key || q.trim().length < 1) return [];
  const r = await fh<{ result: SymbolMatch[] }>(`/search?q=${encodeURIComponent(q.trim())}`, key);
  return (r.result || []).filter(x => !x.symbol.includes('.') || x.symbol.endsWith('.CO')).slice(0, 8);
}

/** Refreshes prices (and names/logos the first time) for every held ticker without a manual price. */
export async function refreshQuotes(): Promise<{ ok: number; failed: string[]; error?: string }> {
  const d = getData(), key = finnhubKey(d);
  const tickers = holdings(d).filter(h => !d.investments.quotes[h.ticker]?.manual).map(h => h.ticker);
  if (!key) return { ok: 0, failed: tickers, error: 'nokey' };
  const quotes: Record<string, Quote> = {}, failed: string[] = [];
  let error: string | undefined;
  await Promise.all(tickers.map(async t => {
    try {
      const q = await fh<{ c: number; d: number | null; dp: number | null }>(`/quote?symbol=${encodeURIComponent(t)}`, key);
      if (!q || !q.c) { failed.push(t); return; }
      const prev = d.investments.quotes[t];
      let name = prev?.name, logo = prev?.logo;
      if (!name) { try { const p = await fh<{ name?: string; logo?: string }>(`/stock/profile2?symbol=${encodeURIComponent(t)}`, key); name = p.name || undefined; logo = p.logo || undefined; } catch { /* optional */ } }
      quotes[t] = { price: q.c, change: q.d ?? 0, changePct: q.dp ?? 0, at: Date.now(), name, logo };
    } catch (e) { failed.push(t); error = (e as Error).message; }
  }));
  setData(x => ({ investments: { ...x.investments, quotes: { ...x.investments.quotes, ...quotes } } }));
  return { ok: Object.keys(quotes).length, failed, error };
}

/** Updates the USD→COP rate (free service, no key) at most every 6 hours, unless typed in. */
export async function refreshUsdRate(force = false, also?: string) {
  const inv = getData().investments, code = codeOf(getData().settings.currency);
  // A currency picked just now (the app's, or `also`, a trip's) has no live rate yet: fetch it right away instead of
  // waiting out the 6 hours.
  const known = (k: string) => k === 'COP' || k === 'USD' || !!inv.fxPerUsd?.[k];
  // Accounts with their own currency need theirs too, and need it kept up to date.
  const theirs = getData().accounts.flatMap(a => (a.fx ? [a.fx.cur] : [])), market = theirs.some(k => k !== 'COP' && k !== 'USD');
  const have = known(code) && (!also || known(also)) && theirs.every(known);
  if (!force && have && Date.now() - inv.usdRateAt < 6 * 3600e3) return;
  if (inv.usdManual && code === 'COP' && !market && (!also || known(also))) return;
  // Prefer Colombia's official TRM for today (unless you typed your own rate); fall back to a market rate.
  const { fetchTrm } = await import('./trm');
  const { todayISO } = await import('./dates');
  const trm = inv.usdManual ? null : await fetchTrm(todayISO());
  if (trm) setData(x => ({ investments: { ...x.investments, usdRate: trm, usdRateAt: Date.now() }, fx: { ...x.fx, trm: { ...x.fx.trm, [todayISO()]: trm } } }));
  // The market service is only needed without a TRM, or when the app isn't in pesos or dollars.
  const app = codeOf(getData().settings.currency);
  if (trm && (app === 'COP' || app === 'USD') && !market && (!also || known(also))) return;
  try {
    const r = await fetch('https://open.er-api.com/v6/latest/USD');
    const j = await r.json();
    const rates = (j?.rates ?? {}) as Record<string, number>, cop = rates.COP;
    // Keep only the currencies Pockets offers, and only real positive numbers.
    const fx = Object.fromEntries(CURRENCY_LIST.filter(k => k !== 'COP' && k !== 'USD' && rates[k] > 0).map(k => [k, rates[k]]));
    setData(x => ({ investments: { ...x.investments, ...(!trm && !(inv.usdManual && code === 'COP') && cop > 0 ? { usdRate: cop } : {}), ...(Object.keys(fx).length ? { fxPerUsd: { ...x.investments.fxPerUsd, ...fx } } : {}), usdRateAt: Date.now() } }));
  } catch { /* keep the last rate */ }
}

/** Categorical slots (validated reference palette), assigned by first-buy order. */
export const SERIES = ['#2a78d6', '#eb6834', '#1baf7a', '#eda100', '#e87ba4', '#008300', '#6250d6', '#e34948'];
export const OTHER = '#9b9797';
/** The recommended colours for a slice of the Investments donut (one row; the system palette after them gives any other). */
export const PICKABLE: [string, string][] = [[SERIES[0], 'Blue'], [SERIES[1], 'Orange'], [SERIES[2], 'Green'], [SERIES[3], 'Yellow'], [SERIES[4], 'Pink'], [SERIES[6], 'Purple'], ['#178a7a', 'Teal']];
/** A stock's colour: the one picked for it, else by first-buy order (after the first seven, grey "Other"). */
export function colorOf(all: Holding[], ticker: string) {
  const picked = getData().investments.colors?.[ticker];
  if (picked) return picked;
  const order = [...all].sort((a, b) => a.firstTs - b.firstTs).map(h => h.ticker);
  const i = order.indexOf(ticker);
  return i >= 0 && i < SERIES.length - 1 ? SERIES[i] : OTHER;
}
