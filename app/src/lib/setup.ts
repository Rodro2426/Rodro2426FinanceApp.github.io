// The first-time setup (screens/Setup.tsx): suggestions and the pieces of real data each step creates.
// Everything here is plain data in, data out, so it can be tested without the screen.
import type { Account, Bill, Data, Pocket } from './types';
import { ACCT_KIND, CATS, HUES } from './constants';
import { tr } from './i18n';
import { catOf, isCOP, moneyScale, roundAmt, uid } from './derive';
import { addDays, todayISO } from './dates';

/** The banks and money apps people use most in each country (lib/currency.ts COUNTRIES), as [name, website]. Their
 *  logos ship with the app in public/banks/<website>.png (no website: no logo yet, the tile shows initials). */
const BY_COUNTRY: Record<string, [string, string?][]> = {
  CO: [['Bancolombia', 'bancolombia.com'], ['Nequi', 'nequi.com.co'], ['Davivienda', 'davivienda.com'], ['Nu', 'nu.com.co'], ['BBVA', 'bbva.com.co'], ['Banco de Bogotá', 'bancodebogota.com'], ['Daviplata', 'daviplata.com'], ['Lulo Bank', 'lulobank.com']],
  AR: [['Mercado Pago', 'mercadopago.com.ar'], ['Banco Nación', 'bna.com.ar'], ['Galicia', 'bancogalicia.com'], ['Santander', 'santander.com.ar'], ['BBVA', 'bbva.com.ar'], ['Ualá', 'uala.com.ar'], ['Brubank', 'brubank.com'], ['Banco Provincia', 'bancoprovincia.com.ar']],
  BO: [['Banco Unión', 'bancounion.com.bo'], ['BancoSol', 'bancosol.com.bo'], ['BNB', 'bnb.com.bo'], ['Mercantil Santa Cruz', 'bmsc.com.bo'], ['BCP', 'bcp.com.bo'], ['Banco Ganadero', 'bg.com.bo'], ['Banco FIE', 'bancofie.com.bo'], ['Tigo Money', 'tigo.com.bo']],
  BR: [['Nubank', 'nubank.com.br'], ['Itaú', 'itau.com.br'], ['Banco do Brasil', 'bb.com.br'], ['Bradesco', 'bradesco.com.br'], ['Caixa', 'caixa.gov.br'], ['Inter', 'bancointer.com.br'], ['PicPay', 'picpay.com'], ['Mercado Pago', 'mercadopago.com.br']],
  CL: [['BancoEstado', 'bancoestado.cl'], ['Banco de Chile', 'bancochile.cl'], ['Santander', 'santander.cl'], ['BCI', 'bci.cl'], ['Scotiabank', 'scotiabankchile.cl'], ['Itaú', 'itau.cl'], ['MACH', 'somosmach.com'], ['Tenpo', 'tenpo.cl']],
  CR: [['BAC', 'baccredomatic.com'], ['Banco Nacional', 'bncr.fi.cr'], ['Banco de Costa Rica', 'bancobcr.com'], ['Banco Popular', 'bancopopular.fi.cr'], ['Davivienda', 'davivienda.cr'], ['Promerica', 'promerica.fi.cr']],
  CU: [['Transfermóvil'], ['EnZona'], ['Banco Metropolitano'], ['BANDEC'], ['BPA']],
  EC: [['Banco Pichincha', 'pichincha.com'], ['Banco Guayaquil', 'bancoguayaquil.com'], ['Produbanco', 'produbanco.com.ec'], ['Banco del Pacífico', 'bancodelpacifico.com'], ['Banco Internacional', 'bancointernacional.com.ec'], ['Banco Bolivariano'], ['Deuna', 'deuna.app'], ['JEP', 'coopjep.fin.ec']],
  SV: [['Banco Agrícola', 'bancoagricola.com'], ['Banco Cuscatlán', 'bancocuscatlan.com'], ['Davivienda', 'davivienda.com.sv'], ['BAC', 'baccredomatic.com'], ['Banco Hipotecario', 'hipotecario.com.sv'], ['Promerica', 'bancopromerica.com.sv'], ['Chivo', 'chivowallet.com']],
  GT: [['Banco Industrial', 'corporacionbi.com'], ['Banrural', 'banrural.com.gt'], ['BAM', 'bam.com.gt'], ['G&T Continental', 'gytcontinental.com.gt'], ['BAC', 'baccredomatic.com'], ['Promerica', 'bancopromerica.com.gt'], ['Tigo Money', 'tigo.com.gt']],
  HN: [['Banco Atlántida', 'bancatlan.hn'], ['Ficohsa', 'ficohsa.com'], ['BAC', 'baccredomatic.com'], ['Banpaís', 'banpais.hn'], ['Occidente', 'bancocci.hn'], ['Davivienda', 'davivienda.com.hn'], ['Banco Azteca', 'bancoazteca.com.hn'], ['Tigo Money', 'tigo.com.hn']],
  MX: [['BBVA', 'bbva.mx'], ['Banorte', 'banorte.com'], ['Santander', 'santander.com.mx'], ['Nu', 'nu.com.mx'], ['Mercado Pago', 'mercadopago.com.mx'], ['Banamex', 'banamex.com'], ['Banco Azteca', 'bancoazteca.com.mx'], ['Spin by OXXO', 'spinbyoxxo.com.mx']],
  NI: [['Banpro', 'banprogrupopromerica.com.ni'], ['BAC', 'baccredomatic.com'], ['LAFISE', 'lafise.com'], ['BDF', 'bdfnet.com'], ['Avanz', 'avanzbanc.com'], ['Ficohsa', 'ficohsa.com.ni']],
  PA: [['Banco General', 'bgeneral.com'], ['Yappy', 'yappy.com.pa'], ['Banistmo', 'banistmo.com'], ['BAC', 'baccredomatic.com'], ['Banco Nacional', 'banconal.com.pa'], ['Global Bank', 'globalbank.com.pa'], ['Caja de Ahorros', 'cajadeahorros.com.pa'], ['Nequi', 'nequi.com.pa']],
  PY: [['Itaú', 'itau.com.py'], ['Continental', 'bancontinental.com.py'], ['ueno bank', 'ueno.com.py'], ['Sudameris', 'sudameris.com.py'], ['Banco Basa', 'bancobasa.com.py'], ['Visión Banco', 'visionbanco.com'], ['BNF', 'bnf.gov.py'], ['Tigo Money', 'tigo.com.py']],
  PE: [['BCP', 'viabcp.com'], ['Yape', 'yape.com.pe'], ['Interbank', 'interbank.pe'], ['BBVA', 'bbva.pe'], ['Scotiabank', 'scotiabank.com.pe'], ['Plin', 'plin.pe'], ['BanBif', 'banbif.com.pe'], ['Banco de la Nación', 'bn.com.pe']],
  PR: [['Banco Popular', 'popular.com'], ['FirstBank', '1firstbank.com'], ['Oriental', 'orientalbank.com'], ['ATH Móvil', 'athmovil.com']],
  DO: [['Banreservas', 'banreservas.com'], ['Banco Popular', 'popularenlinea.com'], ['BHD', 'bhd.com.do'], ['Scotiabank', 'scotiabank.com.do'], ['Banco Santa Cruz', 'bsc.com.do'], ['APAP', 'apap.com.do'], ['Qik', 'qik.do']],
  UY: [['BROU', 'brou.com.uy'], ['Itaú', 'itau.com.uy'], ['Santander', 'santander.com.uy'], ['Scotiabank', 'scotiabank.com.uy'], ['BBVA', 'bbva.com.uy'], ['Prex', 'prex.com.uy'], ['Mercado Pago', 'mercadopago.com.uy'], ['OCA', 'oca.com.uy']],
  VE: [['Banco de Venezuela', 'bancodevenezuela.com'], ['Banesco', 'banesco.com'], ['Mercantil', 'mercantilbanco.com'], ['Provincial', 'provincial.com'], ['Bancamiga', 'bancamiga.com'], ['BNC', 'bncenlinea.com'], ['Banco del Tesoro', 'bt.gob.ve']],
  US: [['Chase', 'chase.com'], ['Bank of America', 'bankofamerica.com'], ['Wells Fargo', 'wellsfargo.com'], ['Capital One', 'capitalone.com'], ['Citi', 'citi.com'], ['Cash App', 'cash.app'], ['PayPal', 'paypal.com'], ['Chime', 'chime.com']],
  EU: [['Revolut', 'revolut.com'], ['N26', 'n26.com'], ['Wise', 'wise.com'], ['Santander', 'santander.com'], ['BBVA', 'bbva.es'], ['CaixaBank', 'caixabank.es'], ['ING', 'ing.com'], ['BNP Paribas', 'group.bnpparibas']],
  GB: [['Monzo', 'monzo.com'], ['Barclays', 'barclays.co.uk'], ['HSBC', 'hsbc.co.uk'], ['Lloyds', 'lloydsbank.com'], ['NatWest', 'natwest.com'], ['Santander', 'santander.co.uk'], ['Revolut', 'revolut.com'], ['Starling', 'starlingbank.com']]
};
export interface BankPick { name: string; site?: string; cash?: boolean }
/** Setup's bank choices for a country, then cash. */
export const banksFor = (country: string): BankPick[] => [...(BY_COUNTRY[country] ?? []).map(([name, site]) => ({ name, site })), { name: 'Cash', cash: true }];

/** The bank's logo (a file in the app), looked up in that country first, or null for a bank typed by hand or cash. */
export function bankLogo(name: string, country = 'CO') {
  const hit = [BY_COUNTRY[country] ?? [], ...Object.values(BY_COUNTRY)].flat().find(b => b[0] === name);
  return hit?.[1] ? `./banks/${hit[1]}.png` : null;
}

export interface PocketPick { key: string; name: string; emoji: string; share: number; on: boolean; /** What the person spends on it a month. */ monthly: number }

/** Suggested pockets with the share of the monthly income each usually takes; the first four start selected. */
const POCKETS: [string, string, number][] = [
  ['Groceries', 'pk:cart', 0.22], ['Transport', 'pk:bus', 0.1], ['Eating out', 'pk:plate', 0.08], ['Fun', 'pk:ticket', 0.06],
  ['Personal care', 'pk:bottle', 0.04], ['Coffee', 'pk:coffee', 0.02], ['Pets', 'pk:paw', 0.04], ['Clothes', 'pk:shirt', 0.04], ['Gym', 'pk:gym', 0.03]
];

/** An amount rounded so the suggestions read like amounts a person would choose: to $5.000 in pesos,
 *  otherwise to two leading digits (660 stays 660, 3.317 becomes 3.300), so a dollar or euro budget never rounds to 0. */
export function roundBudget(n: number) {
  const step = isCOP() ? 5000 : Math.max(1, 10 ** (Math.floor(Math.log10(Math.max(1, n))) - 1));
  return Math.max(0, Math.round(n / step) * step);
}

/** The suggestions with a monthly amount worked out from the monthly income (0 when there's no income yet). */
export function suggestPockets(income: number): PocketPick[] {
  return POCKETS.map(([name, emoji, share], i) => ({ key: name, name: tr(name), emoji, share, on: i < 4, monthly: roundBudget(income * share) }));
}

export interface BillPick { key: string; name: string; kind: Bill['kind']; cat: string; sub: string; on: boolean; amt: number; day: number }
/** Setup's fixed-bill ideas, shown in groups: home, services, subscriptions and others. */
export type BillGroup = 'home' | 'services' | 'subs' | 'other';
export const BILLS: (Omit<BillPick, 'on' | 'amt' | 'day'> & { group: BillGroup; icon: string })[] = [
  { key: 'Rent', icon: 'pk:home', name: 'Rent', kind: 'Bill', cat: 'Home', sub: 'Rent', group: 'home' },
  { key: 'Electricity', icon: 'pk:receipt', name: 'Electricity', kind: 'Bill', cat: 'Home', sub: 'Utilities', group: 'services' },
  { key: 'Water', icon: 'pk:receipt', name: 'Water', kind: 'Bill', cat: 'Home', sub: 'Utilities', group: 'services' },
  { key: 'Natural gas', icon: 'pk:fuel', name: 'Natural gas', kind: 'Bill', cat: 'Home', sub: 'Utilities', group: 'services' },
  { key: 'Internet', icon: 'pk:phone', name: 'Internet', kind: 'Bill', cat: 'Home', sub: 'Internet', group: 'services' },
  { key: 'Phone plan', icon: 'pk:phone', name: 'Phone plan', kind: 'Bill', cat: 'Home', sub: 'Utilities', group: 'services' },
  { key: 'Building fee', icon: 'pk:home', name: 'Building fee', kind: 'Bill', cat: 'Home', sub: 'Rent', group: 'home' },
  { key: 'Netflix', icon: 'pk:film', name: 'Netflix', kind: 'Subscription', cat: 'Entertainment', sub: 'Movies', group: 'subs' },
  { key: 'Spotify', icon: 'pk:music', name: 'Spotify', kind: 'Subscription', cat: 'Entertainment', sub: 'Events', group: 'subs' },
  { key: 'Disney+', icon: 'pk:film', name: 'Disney+', kind: 'Subscription', cat: 'Entertainment', sub: 'Movies', group: 'subs' },
  { key: 'YouTube Premium', icon: 'pk:film', name: 'YouTube Premium', kind: 'Subscription', cat: 'Entertainment', sub: 'Movies', group: 'subs' },
  { key: 'Amazon Prime', icon: 'pk:cart', name: 'Amazon Prime', kind: 'Subscription', cat: 'Entertainment', sub: 'Movies', group: 'subs' },
  { key: 'iCloud', icon: 'pk:card', name: 'iCloud', kind: 'Subscription', cat: 'Shopping', sub: 'Tech', group: 'subs' },
  { key: 'Gym', icon: 'pk:gym', name: 'Gym', kind: 'Subscription', cat: 'Health', sub: 'Gym', group: 'other' },
  { key: 'Health plan', icon: 'pk:pill', name: 'Health plan', kind: 'Bill', cat: 'Health', sub: 'Medical', group: 'other' },
  { key: 'Insurance', icon: 'pk:pill', name: 'Insurance', kind: 'Bill', cat: 'Health', sub: 'Insurance', group: 'other' },
  { key: 'School or university', icon: 'pk:book', name: 'School or university', kind: 'Bill', cat: 'Education', sub: 'Courses', group: 'other' }
];

/** What's left of the monthly income after the pockets and the bills: shown live while choosing. Negative = over. */
export function leftFree(income: number, pockets: { on: boolean; monthly: number }[], bills: { on: boolean; amt: number }[] = []) {
  const planned = pockets.filter(p => p.on).reduce((a, p) => a + p.monthly, 0);
  const fixed = bills.filter(b => b.on).reduce((a, b) => a + b.amt, 0);
  return income - planned - fixed;
}

const hueAt = (i: number) => HUES[i % HUES.length];
const clean = (s: string) => s.trim().replace(/\s+/g, ' ');

/** A bank, savings or cash account, with its logo when it's a known bank (or the photo or website logo the person chose). */
export function makeAccount(d: Data, name: string, bal: number, photo?: string | null, country?: string): Account {
  const cash = name === 'Cash';
  const type = cash ? 'cash' : 'bank';
  return { id: uid('x'), name: tr(clean(name)), kind: ACCT_KIND[type], type, bal: Math.max(0, Math.round(bal)), hue: hueAt(d.accounts.length), photo: photo ?? bankLogo(name, country) };
}

/** A credit card: what's owed now, the limit, and the cutoff and pay-by days. */
export function makeCard(d: Data, name: string, owed: number, limit: number, cutDay?: number, payDay?: number): Account {
  const day = (n?: number) => (n && n >= 1 && n <= 31 ? Math.round(n) : undefined);
  return { id: uid('x'), name: clean(name), kind: ACCT_KIND.card, type: 'card', bal: Math.max(0, Math.round(owed)), limit: Math.max(0, Math.round(limit)), cutDay: day(cutDay), payDay: day(payDay), hue: hueAt(d.accounts.length) };
}

/**
 * The monthly income and when it arrives: one payday, or a quincena (half on the 15th, half on the 30th).
 * The income lands in `acct` on its own on those days, starting tomorrow: on payday the balance typed in setup
 * usually already has that pay in it, so it must not be added again.
 */
export function makeIncome(total: number, pay: 'month' | 'half', day: number, acct: string, today = todayISO()): Pick<Data, 'incomeStr'> & { bills: Bill[] } {
  const amt = Math.max(0, roundAmt(total)), u = moneyScale(), half = Math.floor((amt * u) / 2) / u;
  const base = { kind: 'Income' as const, hue: 150, paidMonths: [], acct, auto: true, salary: true, start: addDays(today, 1) };
  const bills: Bill[] = !amt ? [] : pay === 'half'
    ? [{ ...base, id: uid('i'), name: tr('Salary') + ' · 1', amt: half, dueDay: 15 }, { ...base, id: uid('i'), name: tr('Salary') + ' · 2', amt: roundAmt(amt - half), dueDay: 30 }]
    : [{ ...base, id: uid('i'), name: tr('Salary'), amt, dueDay: Math.min(31, Math.max(1, Math.round(day) || 1)) }];
  return { incomeStr: String(amt), bills };
}

/** The chosen pockets, in the person's language, each with its own colour. Own pockets typed by hand keep their name.
 *  The monthly amount is split evenly into the month's weeks (and the pocket's form opens on "A month"). */
export function makePockets(picks: PocketPick[], weeks: number, onlyMonth = false): Pocket[] {
  return picks.filter(p => p.on && clean(p.name)).map((p, i) => ({
    id: uid('p'), name: clean(p.name), emoji: p.emoji, hue: hueAt(i),
    // "Just the month": the pocket starts over on the 1st and its budget is the whole month.
    ...(onlyMonth ? { weeklyStr: String(Math.max(0, roundAmt(p.monthly))), period: 'month' as const } : { weeklyStr: String(weeklyOf(p.monthly, weeks)), perMonth: true })
  }));
}
/** A monthly amount as the budget of each week. */
export const weeklyOf = (monthly: number, weeks: number) => Math.max(0, roundAmt(monthly / Math.max(1, weeks)));

/** The chosen bills as monthly reminders that are ticked off by hand (paid from `acct`). */
export function makeBills(picks: BillPick[], acct: string, today = todayISO()): Bill[] {
  return picks.filter(b => b.on && clean(b.name) && b.amt > 0).map((b, i) => ({
    id: uid('b'), name: tr(clean(b.name)), kind: b.kind, amt: roundAmt(b.amt), dueDay: Math.min(31, Math.max(1, Math.round(b.day) || 1)),
    hue: hueAt(i + 2), paidMonths: [], acct: acct || undefined, auto: false, start: today, cat: b.cat, sub: b.sub
  }));
}

/* ---------- Categories and hashtags step ---------- */
/** Category ideas with our icons: the built-in list plus a few more people often want. */
export const CAT_IDEAS: { name: string; icon: string; subs: string[] }[] = [
  ...CATS.map(c => ({ ...c, icon: ({ Groceries: 'pk:cart', 'Food & dining': 'pk:plate', Transport: 'pk:bus', Entertainment: 'pk:ticket', 'Personal care': 'pk:bottle', Health: 'pk:pill', Home: 'pk:home', Shopping: 'pk:shirt', Education: 'pk:book', Financial: 'pk:bank', Other: 'pk:folder' } as Record<string, string>)[c.name] ?? 'pk:folder' })),
  { name: 'Pets', icon: 'pk:paw', subs: ['Pet food', 'Vet'] },
  { name: 'Travel', icon: 'pk:plane', subs: ['Flights', 'Hotels'] }
];
/** Hashtag ideas (English here; saved in the app's language). */
export const TAG_IDEAS = ['#friends', '#partner', '#trip', '#work', '#home', '#gifts', '#treat'];

const billCatOf = (b: Bill) => b.cat || (b.kind === 'Bill' ? 'Home' : 'Entertainment');
const spends = (b: Bill) => b.kind !== 'Income' && b.kind !== 'CardPayment';
/** A category something already uses (an expense or a fixed bill), or Other, which the app falls back to: it can't be removed here. */
export const catInUse = (d: Pick<Data, 'expenses' | 'bills'>, name: string) =>
  name === 'Other' || d.expenses.some(e => catOf(e)[0] === name) || d.bills.some(b => spends(b) && billCatOf(b) === name);
export const subInUse = (d: Pick<Data, 'expenses' | 'bills'>, cat: string, sub: string) =>
  d.expenses.some(e => { const [c, s] = catOf(e); return c === cat && s === sub; }) || d.bills.some(b => spends(b) && billCatOf(b) === cat && (b.sub ?? '') === sub);

/** Turns a category on (with its idea's subcategories) or off (unless it's in use). */
export function toggleCat(d: Pick<Data, 'cats' | 'expenses' | 'bills'>, name: string): Pick<Data, 'cats'> {
  if (d.cats.some(k => k.name === name)) return { cats: catInUse(d, name) ? d.cats : d.cats.filter(k => k.name !== name) };
  const idea = CAT_IDEAS.find(c => c.name === name);
  return { cats: [...d.cats, { name, subs: idea ? [...idea.subs] : ['General'] }] };
}
/** Turns a subcategory on or off inside a category (one in use, or the last one, stays). */
export function toggleSub(d: Pick<Data, 'cats' | 'expenses' | 'bills'>, cat: string, sub: string): Pick<Data, 'cats'> {
  return { cats: d.cats.map(k => {
    if (k.name !== cat) return k;
    if (!k.subs.includes(sub)) return { ...k, subs: [...k.subs, sub] };
    return k.subs.length > 1 && !subInUse(d, cat, sub) ? { ...k, subs: k.subs.filter(s => s !== sub) } : k;
  }) };
}
