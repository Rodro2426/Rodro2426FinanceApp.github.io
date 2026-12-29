// Every currency Pockets can run in: how its amounts look (symbol, cents, separators) and who uses it.
// One table, read by fmt, the money inputs, splitting and the setup question. No store import (split.ts uses it).

export interface CurrencyInfo {
  /** Shown in the setup list and in Profile. */ country: string; flag: string; name: string;
  symbol: string; /** "S/ 25.00" instead of "S/25.00". */ space?: boolean;
  decimals: 0 | 2; group: '.' | ','; dec: ',' | '.';
  /** Quick amounts on Pay card and similar: typical round numbers in this currency. */ quick: [number, number, number];
}

const peso = (country: string, flag: string, name: string, decimals: 0 | 2, group: '.' | ',', quick: [number, number, number]): CurrencyInfo =>
  ({ country, flag, name, symbol: '$', decimals, group, dec: group === '.' ? ',' : '.', quick });

export const CURRENCIES = {
  COP: peso('Colombia', '🇨🇴', 'Colombian peso', 0, '.', [50000, 100000, 250000]),
  MXN: peso('Mexico', '🇲🇽', 'Mexican peso', 2, ',', [200, 500, 1000]),
  ARS: peso('Argentina', '🇦🇷', 'Argentine peso', 2, '.', [10000, 50000, 100000]),
  CLP: peso('Chile', '🇨🇱', 'Chilean peso', 0, '.', [10000, 25000, 50000]),
  PEN: { country: 'Peru', flag: '🇵🇪', name: 'Peruvian sol', symbol: 'S/', space: true, decimals: 2, group: ',', dec: '.', quick: [50, 100, 200] },
  UYU: peso('Uruguay', '🇺🇾', 'Uruguayan peso', 2, '.', [500, 1000, 2000]),
  PYG: { country: 'Paraguay', flag: '🇵🇾', name: 'Paraguayan guaraní', symbol: '₲', space: true, decimals: 0, group: '.', dec: ',', quick: [50000, 100000, 200000] },
  BOB: { country: 'Bolivia', flag: '🇧🇴', name: 'Bolivian boliviano', symbol: 'Bs', space: true, decimals: 2, group: '.', dec: ',', quick: [50, 100, 200] },
  BRL: { country: 'Brazil', flag: '🇧🇷', name: 'Brazilian real', symbol: 'R$', space: true, decimals: 2, group: '.', dec: ',', quick: [50, 100, 200] },
  CRC: { country: 'Costa Rica', flag: '🇨🇷', name: 'Costa Rican colón', symbol: '₡', decimals: 2, group: '.', dec: ',', quick: [5000, 10000, 25000] },
  GTQ: { country: 'Guatemala', flag: '🇬🇹', name: 'Guatemalan quetzal', symbol: 'Q', decimals: 2, group: ',', dec: '.', quick: [100, 200, 500] },
  HNL: { country: 'Honduras', flag: '🇭🇳', name: 'Honduran lempira', symbol: 'L', decimals: 2, group: ',', dec: '.', quick: [200, 500, 1000] },
  NIO: { country: 'Nicaragua', flag: '🇳🇮', name: 'Nicaraguan córdoba', symbol: 'C$', decimals: 2, group: ',', dec: '.', quick: [200, 500, 1000] },
  DOP: { country: 'Dominican Republic', flag: '🇩🇴', name: 'Dominican peso', symbol: 'RD$', decimals: 2, group: ',', dec: '.', quick: [500, 1000, 2000] },
  VES: { country: 'Venezuela', flag: '🇻🇪', name: 'Venezuelan bolívar', symbol: 'Bs.', space: true, decimals: 2, group: '.', dec: ',', quick: [500, 1000, 5000] },
  CUP: { country: 'Cuba', flag: '🇨🇺', name: 'Cuban peso', symbol: '$', decimals: 2, group: ',', dec: '.', quick: [500, 1000, 2000] },
  USD: { country: 'Ecuador, El Salvador, Panama, USA', flag: '🇺🇸', name: 'US dollar', symbol: '$', decimals: 2, group: ',', dec: '.', quick: [25, 50, 100] },
  EUR: { country: 'Europe', flag: '🇪🇺', name: 'Euro', symbol: '€', decimals: 2, group: '.', dec: ',', quick: [25, 50, 100] },
  GBP: { country: 'United Kingdom', flag: '🇬🇧', name: 'British pound', symbol: '£', decimals: 2, group: ',', dec: '.', quick: [25, 50, 100] }
} satisfies Record<string, CurrencyInfo>;

export type CurrencyCode = keyof typeof CURRENCIES;
/** Older saves stored a symbol instead of a code. */
const LEGACY: Record<string, CurrencyCode> = { '$': 'USD', '€': 'EUR', '£': 'GBP' };
/** The code for a saved setting, old or new; unknown values fall back to COP. */
export const codeOf = (c: string | undefined): CurrencyCode => (c && c in CURRENCIES ? (c as CurrencyCode) : (c && LEGACY[c]) || 'COP');
// Older "€" saves wrote euros the English way (€1,234.50); keep that so their numbers look the same.
export const infoOf = (c: string | undefined): CurrencyInfo => (c === '€' ? { ...CURRENCIES.EUR, group: ',', dec: '.' } : CURRENCIES[codeOf(c)]);
/** The currencies offered in setup and Profile, Latin America first. */
export const CURRENCY_LIST = Object.keys(CURRENCIES) as CurrencyCode[];

/** `1234567.5` → "1.234.567,50" in the currency's own way (no symbol). */
export function formatNumber(n: number, info: CurrencyInfo, decimals: number = info.decimals) {
  const [int, frac] = Math.abs(n).toFixed(decimals).split('.');
  const grouped = int.replace(/\B(?=(\d{3})+(?!\d))/g, info.group);
  return frac ? grouped + info.dec + frac : grouped;
}
/** A country people pick in setup: its flag, name and currency. Several countries share the dollar or the euro; the
 *  country also says which banks setup suggests (lib/setup.ts BANKS). */
export interface Country { id: string; flag: string; name: string; cur: CurrencyCode }
const c = (id: string, flag: string, name: string, cur: CurrencyCode): Country => ({ id, flag, name, cur });
/** Latin America A–Z (by its Spanish name, as most people read it), then the rest. */
export const COUNTRIES: Country[] = [
  c('CO', '🇨🇴', 'Colombia', 'COP'), c('US', '🇺🇸', 'United States', 'USD'), c('EU', '🇪🇺', 'Europe', 'EUR'),
  c('AR', '🇦🇷', 'Argentina', 'ARS'), c('BO', '🇧🇴', 'Bolivia', 'BOB'), c('BR', '🇧🇷', 'Brazil', 'BRL'), c('CL', '🇨🇱', 'Chile', 'CLP'),
  c('CR', '🇨🇷', 'Costa Rica', 'CRC'), c('CU', '🇨🇺', 'Cuba', 'CUP'), c('EC', '🇪🇨', 'Ecuador', 'USD'), c('SV', '🇸🇻', 'El Salvador', 'USD'),
  c('GT', '🇬🇹', 'Guatemala', 'GTQ'), c('HN', '🇭🇳', 'Honduras', 'HNL'), c('MX', '🇲🇽', 'Mexico', 'MXN'), c('NI', '🇳🇮', 'Nicaragua', 'NIO'),
  c('PA', '🇵🇦', 'Panama', 'USD'), c('PY', '🇵🇾', 'Paraguay', 'PYG'), c('PE', '🇵🇪', 'Peru', 'PEN'), c('PR', '🇵🇷', 'Puerto Rico', 'USD'),
  c('DO', '🇩🇴', 'Dominican Republic', 'DOP'), c('UY', '🇺🇾', 'Uruguay', 'UYU'), c('VE', '🇻🇪', 'Venezuela', 'VES'),
  c('GB', '🇬🇧', 'United Kingdom', 'GBP')
];
/** Shown first in setup: the peso, the dollar and the euro. */
export const TOP_COUNTRIES = ['CO', 'US', 'EU'];
export const countryOf = (id: string | undefined) => COUNTRIES.find(x => x.id === id);
/** The country saved in setup, or the one a currency belongs to (dollars: the United States). */
export const countryFor = (id: string | undefined, cur: string | undefined) => countryOf(id) ?? COUNTRIES.find(x => x.cur === codeOf(cur)) ?? COUNTRIES[0];

/** How *your* amounts look: the currency's own way, plus cents in a peso without them (COP, CLP, PYG) while Settings → Cents is on. */
export type MoneyLook = { currency: string; cents?: boolean };
export const infoFor = (s: MoneyLook): CurrencyInfo => { const i = infoOf(s.currency); return s.cents && !i.decimals ? { ...i, decimals: 2 } : i; };

/** Units per currency unit for splitting money: 1 for currencies without cents, 100 with them. */
export const unitsOf = (c: string | undefined) => (infoOf(c).decimals === 0 ? 1 : 100);
