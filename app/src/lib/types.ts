/** A currency code (COP, MXN, USD…); '$', '€' and '£' are how older saves stored dollars, euros and pounds. */
export type Currency = import('./currency').CurrencyCode | '$' | '€' | '£';
export type AcctType = 'bank' | 'savings' | 'cash' | 'card';

/** `days` are the weekdays the pocket is spent on (0 = Monday … 6 = Sunday); missing = every day. */
/**
 * `weeklyStr` is the budget for one period: a week (Monday–Sunday), or with `period: 'half'` a quincena (1st–15th, 16th–end), or with `period: 'month'` the whole calendar month.
 * `start`: a pocket created partway through a period gets `amt` for that first period only (`from` = that period's first day).
 *  With `until` (a weekly pocket entered per month, created mid-month): every week from `from` to `until` (the month's
 *  last week) gets `amt`, the month's weeks before `from` get nothing, and the full amount starts the next month.
 */
export interface Pocket { id: string; name: string; emoji?: string; photo?: string | null; weeklyStr: string; hue: number; days?: number[]; period?: 'week' | 'half' | 'month'; /** A quincena pocket: the two days of the month it fills up (paydays). Missing = the 1st and the 16th. */ payDays?: number[]; start?: { from: string; amt: number; until?: string }; /** Carry over: the first day of the period in which the switch was turned on. What's left (or overspent) in each period then moves into the next one. Missing = off. */ carry?: string; /** The amount was typed per month (the form reopens that way); `weeklyStr` is still the month split into its periods. */ perMonth?: boolean; /** The amount was typed per day (× its spending days); `weeklyStr` is still per period. The form reopens that way. */ perDay?: boolean; /** The amount was typed per week (a quincena or monthly pocket); `weeklyStr` is still per period. */ perWeek?: boolean; /** Turned off: left out of Home, safe to spend, the month plan and new income splits. Its history stays. */ off?: boolean }
/**
 * `rate` is an annual return (% E.A.) for bank/savings accounts, like Nu's Cajitas.
 * Interest is added daily (compound) up to `accruedTo`; `earned` is the total so far.
 */
export interface Account { /** Credit card: balances typed by hand and by how much each moved it, so the billing cycle knows on which side of the cutoff it falls (lib/cards.ts). */ fixes?: { date: string; amt: number; /** The same in the account's own currency. */ own?: number }[]; /** Credit card: the day of the month the billing cycle ends (cutoff, "fecha de corte"), and the day it must be paid by. (`minPay` was a typed minimum; it is no longer used: the minimum is worked out.) */ cutDay?: number; payDay?: number; minPay?: number; id: string; name: string; kind: string; type: AcctType; bal: number; limit?: number; /** Kept in its own currency: what it really holds there, and what `bal` was worked out with (lib/acctCur.ts). */ fx?: { cur: import('./currency').CurrencyCode; bal: number; limit?: number; rate: number; /** What each debt moved here, in this currency, by the debt's or payment's id (lib/acctCur.ts). */ own?: Record<string, number> }; due?: string; hue: number; photo?: string | null; rate?: number; accruedTo?: string; earned?: number; /** Credit card: a photo of the card's design, used as its background (card-shaped). */ cardImg?: string | null; /** Text on the card design: white or dark. */ cardText?: 'light' | 'dark'; /** Someone else's account or card: left out of net worth, and what's paid with it isn't your spending. */ notMine?: boolean; /** A savings box ("cajita") inside this account id: its own balance and % E.A., shown inside that account (lib/boxes.ts). */ box?: string; /** A box left out of its account's total in Accounts (swiped away with the eye). Net worth still counts it. */ offSum?: boolean; /** Credit card cashback: the % it gives back, on every purchase (`all`) or only on the ones marked when added. */ cashback?: { pct: number; all: boolean } }
/** `p` is '' for expenses that don't belong to a weekly pocket (e.g. a scheduled bill). */
/** `orig` keeps the amount in another currency and the rate used (a USD subscription, a purchase from a dollar account). */
export interface FxOrig { amt: number; cur: import('./currency').CurrencyCode; rate: number; official: boolean }
export interface Expense { /** Apple Pay: the Wallet card it was paid with, as the iPhone names it. */ card?: string; id: string; ts: number; p: string; a: string; amt: number; note: string; date: string; tags: string[]; cat: string; sub: string; ruleId?: string; ruleMonth?: string; orig?: FxOrig; /** In accounts with their own currency, how much it was there, by account id (lib/acctCur.ts). */ own?: Record<string, number>; /** One purchase split across categories: every part shares this id. */ split?: string; /** Apple Pay: the store name exactly as it arrived, so renaming the expense teaches Pockets that store's name. */ store?: string; /** Cashback on this purchase: already taken off `amt`, so the price paid is `amt + cb`. */ cb?: number }
/** Money received into an account (from a scheduled income). */
/** `inBase`: an extra income already counted in the typed monthly income, so it isn't added again. */
export interface Income { id: string; ts: number; a: string; amt: number; note: string; date: string; ruleId?: string; ruleMonth?: string; interest?: boolean; orig?: FxOrig; /** In accounts with their own currency, how much it was there, by account id (lib/acctCur.ts). */ own?: Record<string, number>; inBase?: boolean; /** Income category (Salary, Freelance…). */ cat?: string; /** A balance adjustment: the account held more than Pockets knew. Not the month's extra income unless it was shared into pockets. */ adj?: boolean }
/**
 * Money moved into or out of a pocket for one week (`week` = its Monday).
 * With `month`, it was income split for the whole month: it's spread evenly over `spread` weeks starting at `week`.
 */
export interface Move { id: string; week: string; /** The day it was made (pockets that reset every 15 days use it). */ day?: string; from: string; to: string; amt: number; month?: string; spread?: number; /** The income it was split from. */ income?: string; /** "Send to next week": `from` and `to` are both the pocket. It leaves the pocket in the period it was made and arrives in the pocket's following period. */ next?: boolean; /** "Cover from next week": the mirror of `next`. `from` and `to` are both the pocket; it arrives in the period it was made and leaves the pocket's following period. */ borrow?: boolean }
/** A transfer between accounts (card payments), or into/out of a CDT when `cdt` is set (then `from`/`to` is 'cdt:<id>'). */
export interface Payment { /** In accounts with their own currency, how much it was there, by account id (lib/acctCur.ts). */ own?: Record<string, number>; id: string; ts: number; from: string; to: string; amt: number; date: string; ruleId?: string; ruleMonth?: string; cdt?: string; /** Money into or out of an investment fund. */ fund?: string; /** Money put in a box for this goal, or taken out of it (lib/boxes.ts). */ goal?: string; /** It was already saved in the goal: only where it is changed. */ kept?: boolean; /** Taken out of the goal to pay this scheduled item; undoing the item's payment puts it back. */ billPaid?: { id: string; month: string } }
export type ScheduleKind = 'Income' | 'Bill' | 'Subscription' | 'CardPayment';
/**
 * Something that happens every month on `dueDay`: income, a bill or a subscription.
 * With `auto` and an account, it moves the money on the day; otherwise it is a reminder you tick off.
 * `paidMonths` are months already handled; `skipMonths` were undone and must not run again.
 */
export interface Bill {
  id: string; name: string; kind: ScheduleKind; amt: number; dueDay: number; hue: number; paidMonths: string[];
  acct?: string; auto?: boolean; /** Made in simple mode: it can run without an account (only the expense is written down). */ simple?: boolean; /** Not automatic: on the day Pockets asks if it was paid (or arrived); a yes moves the amount, which can be changed. */ ask?: boolean; /** "Not yet": the day it asks again. */ askLater?: string; start?: string; pocket?: string; cat?: string; sub?: string; skipMonths?: string[]; photo?: string | null;
  /** The salary: its amount comes from the monthly income in Budget (lib/salary.ts). */
  salary?: boolean;
  /** 'USD' = amount is in dollars and is converted with that day's TRM. */
  currency?: 'USD' | 'COP';
  /** Card payments: the card to pay (`acct` is the account it's paid from) and how much. */
  toCard?: string;
  /** Card payment: the minimum payment (what was bought up to the cutoff; the whole balance if the card has no cutoff day) or a fixed amount. 'min' is an old value that means the same as 'full'. */
  payMode?: 'full' | 'min' | 'fixed';
  /** Someone else pays it (e.g. a shared plan): listed for reference, but never charged, reminded or counted. */
  notMine?: boolean;
  /** Lock-screen notifications for this event: a time ("HH:MM") the day before and on the day; null = off. Missing = 09:00 the day before and 08:00 on the day. */
  notify?: { before?: string | null; day?: string | null };
  /** Only in these months (1 = January … 12 = December). Missing = every month. */
  months?: number[];
  /** A different amount each month (index 0 = January); a month at 0 doesn't happen. `amt` keeps the monthly average. */
  amts?: number[];
  /** What a goal that no longer saves for it paid of each month, "YYYY-MM" (while it does, that's `Goal.used`). */
  goalPaid?: Record<string, number>;
}
export type NotifKind = 'bill' | 'income' | 'budget' | 'card' | 'backup' | 'trip' | 'dm' | 'reminder' | 'applepay' | 'applecard';
/** Your own reminder (lib/customReminders.ts). `time` is "HH:MM"; `days` are weekdays, 0 = Monday … 6 = Sunday. */
export interface CustomReminder { id: string; title: string; body: string; time: string; days: number[]; on: boolean }
/** `id` is a stable key, so the same event never notifies twice. */
export interface Notif { id: string; date: string; ts: number; kind: NotifKind; title: string; body: string; read: boolean; dismissed: boolean; bannered: boolean; /** Trip activity: tapping opens the trip or the expense. `chat` and `dm` (a friend's id) only come in notifications from before the chat was removed. */ link?: { trip?: string; chat?: boolean; item?: string; dm?: string; /** A friend request: opens Friends & trips. */ friends?: boolean }; /** An Apple Pay purchase to check: tapping opens that expense to edit it. */ txn?: string; /** A scheduled item that asks on its day: tapping asks if it was paid. */ bill?: string; /** A Wallet card Pockets doesn't know yet: tapping asks which account it is. */ card?: string }
export interface Goal { id: string; name: string; saved: number; target: number; months: number; hue: number;
  /** How much of `saved` sits in each box (box id → amount). Read it with goalBoxes (lib/boxes.ts). */ at?: Record<string, number>;
  /** Saving for a scheduled item ("Save for this"): each month `monthly` is set aside on its own (lib/setAside.ts), and paying the item uses what's saved. */
  /** What was put in (less what was taken out) in month `m`, the last one with changes; money moved from a pocket is in `moves` instead. */ put?: { m: string; amt: number; /** The part that already went out paying its item, noted when it stops saving for it. */ out?: number };
  bill?: string; monthly?: number; /** Months already set aside, "YYYY-MM". */ filled?: string[]; /** What each month's payment of the item took from the goal, so undoing it puts it back. */ used?: Record<string, number> }
/**
 * A category folder (Groceries) and the subcategories in it (Supermarket, Bakery). An expense has `cat` = the folder
 * and `sub` = one of its subcategories, or '' for the folder itself. Folders don't belong to pockets. `pocket` is left
 * from when they did (2026-12-18 to 2026-12-19) and is no longer read.
 */
export interface Category { name: string; subs: string[]; pocket?: string; /** The folder's color, when you picked one (else catHue's own). */ hue?: number; /** What the folder wears: one of our icons (`pk:<id>`) or an emoji. Missing = the first letter of its name. */ icon?: string; /** Subcategories kept at the top of the folder. */ pins?: string[]; /** Your choice of what counts as a need (true) or a want (false) in Insights' percentages: by subcategory, '' = the whole folder. Missing = the defaults in lib/shares.ts. */ need?: Record<string, boolean> }

/** Something you own (or owe) that isn't a bank account, valued by hand: an apartment, a car, a mortgage. */
export interface AssetItem { id: string; name: string; value: number; debt?: boolean; note?: string; updated: string }
/** A custom group in Accounts, like Real estate or Vehicles. */
export interface AssetGroup { id: string; name: string; emoji: string; hue: number; inNetWorth: boolean; items: AssetItem[] }

export interface Settings { /** POCKETS Plus: the bubble is turned off. */ plusOff?: boolean; /** Simple mode: only write down expenses and see where they went. Missing = the detailed app. */ simple?: boolean; /** Simple mode: how much to spend each month at most. */ limit?: number; /** The iPhone shortcut: questions taken out (lib/shortcut.ts). */ askOff?: ('amount' | 'name' | 'cat' | 'pocket' | 'friend' | 'payer' | 'acct' | 'date' | 'tags')[]; /** Apple Pay purchases on the iPhone: questions taken out. Missing = friend and tags. */ payOff?: ('cat' | 'pocket' | 'friend' | 'tags')[]; /** How the categories inside a folder are sorted. Missing = most spent first. */ catSort?: 'high' | 'low' | 'az'; /** An income that just arrived: ask once whether some of it goes to a goal. */ goalOffer?: string; /** Autofill (lib/autofill.ts): names pinned to one fill, and names it should never suggest. */ autofill?: { pinned?: Record<string, { p: string; a: string; cat: string; sub: string; tags: string[]; /** As typed when you made it yourself. */ name?: string }>; forgot?: string[] }; /** The month whose month change (new income, pockets for the month) was done or skipped, "YYYY-MM". */ monthChange?: string; /** Home: the page each swipeable card opens on (0 today, 1 week, 2 month). Missing = week. */ homeFaces?: { safe?: number; pockets?: number }; /** The first-time setup step to reopen if the app was closed in the middle of it. */ setupStep?: string; /** Apple Pay purchases from an iPhone Shortcut: the private inbox key, and which account each Wallet card is ("" = seen, not linked yet). `acct` is no longer used. */ quickAdd?: { key: string; acct?: string; cards?: Record<string, string>; /** Categories offered in the Shortcut's second list. */ pins?: string[]; /** false: don't add a notification to check each Apple Pay purchase (on by default). */ review?: boolean; /** Store names the person fixed: storeKey(name as it arrives) → their name. */ names?: Record<string, string> }; /** Count what people owe you in net worth (Friends & trips → Debts). */ owedInNetWorth?: boolean; /** Investments: show the Home loans section (off until switched on, or once a loan exists). */ homeLoans?: boolean; /** Account check-up: findings marked fine, so they aren't flagged again. */ checkupOk?: string[]; name: string; currency: Currency; /** Show and keep 2 decimals in a currency that usually has none (COP, CLP, PYG). store.ts normalize turns it on. */ cents?: boolean; /** The country picked in setup (lib/currency.ts COUNTRIES): which banks it suggests. */ country?: string; /** No longer used: each month counts its own weeks (Mondays). Kept so old data still loads. */ weeks?: 4 | 5; voiceLang: 'es-CO' | 'en-US'; profilePhoto: string | null; finnhubKey?: string; lastBackup?: string; backupDay?: number; backupReminder?: boolean; tourSeen?: boolean; /** First-visit "What's this for?" cards already closed (tab names, 'month'). */ tipsSeen?: string[]; /** Leave stocks and CDTs out of net worth. */ excludeInvestments?: boolean; /** Appearance: follow the iPhone, or always light/dark. */ theme?: 'system' | 'light' | 'dark'; /** Edit layout: block order and hidden blocks per page. */ layouts?: Record<string, { order: string[]; hidden: string[] }>; /** Folded section titles (e.g. on Accounts). */ folded?: string[]; /** Accounts: the credit card left at the front of the card stack. */ walletFront?: string; /** Background color chosen by the user, one for light and one for dark mode (hex). */ bg?: { light?: string; dark?: string }; /** No longer used: "Just the month" is now every pocket switched off (store.ts normalize turns it into that). */ noPockets?: boolean; /** Categories are folders again (lib/folders.ts nestCats ran). */ catFolders?: boolean; /** First-time setup: plan the whole year (bills that fall in some months, amounts that change) instead of month by month. */ planYear?: boolean; /** Home's P button switched off: the big number counts all your money instead of the pockets (pockets stay on everywhere else). */ homeAll?: boolean; /** Carrying over, one switch for all pockets (each pocket still keeps `carry`, the day it started carrying). */ carryAll?: boolean; /** Vacation: a budget for these days (both included). While it runs Home shows what's left of it and pockets rest. */ vacation?: { amt: number; from: string; to: string; /** A trip abroad: its currency, and what one unit of it cost in yours (`amt` stays in yours). */ cur?: string; rate?: number; /** Paused since this day: pockets are back until it's resumed. */ paused?: string; /** Days it was paused (both included): what you spent then isn't taken from the vacation. */ pauses?: [string, string][] }; /** "Just the month": the lines of the free-money summary switched off (`acct:<id>`, `cards`, `bills`, `iowe`, `owed`), see lib/free.ts. */ freeOff?: string[]; /** Lines that are off unless switched on (the next month's income, `next:<id>`). */ freeOn?: string[]; /** People you blocked (account ids): no requests, messages or notifications from them. */ blocked?: string[]; /** When and which version of the privacy policy you accepted. */ consent?: { at: number; version: string } }

/** One buy or sell of a stock/ETF. Prices are in the stock's own currency. */
export interface Trade { id: string; ts: number; ticker: string; name: string; currency: 'USD' | 'COP'; side: 'buy' | 'sell'; qty: number; price: number; fee: number; date: string }
/** Last known price per ticker (from Finnhub, or typed in when `manual`). */
export interface Quote { price: number; change: number; changePct: number; at: number; manual?: boolean; name?: string; logo?: string }
/**
 * A CDT (term deposit). `rate` is % E.A.; interest is paid at maturity or every `payout` days.
 * `acct` is where the money came from and where interest/maturity money goes.
 * `paid` counts periodic interest payments already made; `closed` is set once cashed out or renewed.
 */
export type CdtPayout = 'end' | 'monthly' | 'quarterly' | 'semiannual';
export interface Cdt { id: string; ts: number; bank: string; amount: number; rate: number; days: number; start: string; payout: CdtPayout; withholding: boolean; acct?: string; hue: number; paid?: number; closed?: { date: string; how: 'cashout' | 'renew'; amt: number }; renewedFrom?: string }
/** Kind of investment fund (in Colombia, a "fondo de inversión colectiva", voluntary pension or severance fund). */
export type FundKind = 'vista' | 'fixed' | 'stocks' | 'balanced' | 'realestate' | 'pension' | 'severance' | 'other';
export type FundRisk = 'low' | 'medium' | 'high';
/** Money in or out of a fund, or a balance read from the fund's statement ('value'). */
export interface FundMove { id: string; date: string; kind: 'in' | 'out' | 'value'; amt: number; acct?: string; note?: string }
export interface Fund {
  id: string; ts: number; name: string; manager: string; kind: FundKind; risk: FundRisk; currency: 'COP' | 'USD'; hue: number;
  /** Recent yearly return, % effective annual, after the fund's fee (what statements and fact sheets show). Used to estimate growth between statements. */
  rate?: number;
  /** Yearly management fee (comisión de administración), %. Informational: the reported return already has it taken out. */
  fee?: number;
  /** 'vista' = withdraw any day; 'lock' = minimum stay (pacto de permanencia) of lockDays. */
  liquidity: 'vista' | 'lock'; lockDays?: number;
  /** Business days until a withdrawal reaches your account. */
  settleDays?: number;
  minAmount?: number; units?: number; notes?: string;
  start: string; moves: FundMove[]; closed?: string;
}
/** A home loan: crédito hipotecario or leasing habitacional (lib/mortgage.ts). */
export interface Mortgage {
  id: string; ts: number; name: string; bank: string; hue: number;
  /** Leasing habitacional: the bank owns the home until the last payment (and the purchase option). */
  leasing?: boolean;
  /** In pesos (fixed rate) or in UVR (grows with inflation). */
  mode: 'pesos' | 'uvr';
  /** "fixed": cuota fija (same payment). "capital": abono constante a capital (payment goes down). */
  system: 'fixed' | 'capital';
  /** What the bank lent, the rate (% E.A.; in UVR, the rate over UVR), the term in months and the first payment's date. */
  amount: number; rate: number; months: number; start: string;
  /** What the home is worth today (to count what part of it is yours) and when you last updated it. */
  homeValue: number; homeUpdated?: string;
  /** Monthly insurance in the payment: life (vida deudores) and fire and earthquake (incendio y terremoto). */
  lifeIns?: number; homeIns?: number;
  /** FRECH / Mi Casa Ya: rate points the government pays for the first 84 payments. */
  subsidy?: number;
  /** UVR only: the yearly inflation you expect (5 if not set). */
  inflation?: number;
  /** Extra payments: fewer months ("term") or a smaller payment ("payment"). */
  extras: { id: string; date: string; amt: number; keep: 'payment' | 'term'; acct?: string }[];
  /** The balance on a bank statement: the loan follows it from that day. */
  statement?: { date: string; amt: number };
  /** Count the home and the loan in net worth. */
  inNetWorth: boolean;
  /** The scheduled payment made for it in Scheduled, if any. */
  billId?: string;
}

export interface Investments { /** Left out of the Investments donut (swiped away with the eye): tickers, `cdt:<id>`, `fund:<id>`, `acct:<id>`. */ hidden?: string[]; /** Colours picked for the Investments donut: by ticker, or `_cdt`, `_fund`, `_acct` for those groups. */ colors?: Record<string, string>; funds?: Fund[]; cdts?: Cdt[]; /** Home loans (lib/mortgage.ts). */ mortgages?: Mortgage[]; trades: Trade[]; quotes: Record<string, Quote>; usdRate: number; usdRateAt: number; /** Units of each currency per US dollar (euros, Mexican pesos…), for apps not in pesos or dollars. */ fxPerUsd?: Record<string, number>; usdManual?: boolean; sim?: { amt: string; rate: string; months: string; deposit: string; /** Time typed and shown in years (`months` is still kept in months). */ years?: boolean; /** What the amount was ticked from (`a:` account, `s:` stock, `c:` CDT, `f:` fund ids). */ from?: string[] } }

/** A payment back on a debt: money into your account (they paid you) or out of it (you paid them). */
export interface DebtPay { id: string; ts: number; amt: number; date: string; acct?: string; /** Nobody paid this: you took it on, as this expense of yours (its id, which stays on your phone: the shared copy only says `off`). */ lost?: string; /** Nobody paid this: the friend you owed took it on, so you don't owe it. */ off?: boolean }
/**
 * Money between you and one person. `owed`: they owe you (you lent it, or paid for them). `owe`: you owe them.
 * `acct` is the account the money left (owed) or arrived in (owe); none = no account changes.
 * `due` is when it should be paid back. `friend` links a friend with a Pockets account (their uid).
 */
export interface Debt {
  id: string; ts: number; dir: 'owed' | 'owe'; name: string; friend?: string; amt: number; date: string; due?: string; acct?: string; note?: string; pays: DebtPay[];
  /** Made by splitting this expense with people (you paid it all): the expense row shows the full price and who owes you. */
  exp?: string;
  /** Shared with `friend` (lib/debtShare.ts): waiting for them, accepted, declined, or no longer shared (they deleted it). */
  share?: 'pending' | 'accepted' | 'declined' | 'gone';
  /** When this phone last matched the shared copy (its updatedAt). */
  sync?: number;
}

export interface Data {
  /** A month whose income came in different from the usual: what arrived, from which day, and how each pocket changes that month (signed). */
  monthIncome?: Record<string, { amt: number; from: string; adj: Record<string, number> }>;
  version: 1;
  settings: Settings;
  incomeStr: string;
  pockets: Pocket[];
  accounts: Account[];
  expenses: Expense[];
  incomes: Income[];
  notifications: Notif[];
  investments: Investments;
  /** Custom groups of assets and debts. */
  groups?: AssetGroup[];
  /** Money between you and one person (Friends & trips → Debts). */
  debts?: Debt[];
  /** Your own reminders (Calendar → Reminders). */
  reminders?: CustomReminder[];
  /** Trip expenses already added to your budget ("tripId:itemId"). */
  tripLogged?: string[];
  /** TRM per date (COP per USD), and dates whose lookup failed. */
  fx: { trm: Record<string, number>; tried: Record<string, number> };
  moves: Move[];
  payments: Payment[];
  bills: Bill[];
  goals: Goal[];
  cats: Category[];
  /** Income categories you can pick (edited in the Categories hub). Missing = the built-in list, INCOME_CATS. */
  incCats?: string[];
  tags: string[];
  /** Days marked "I spent nothing today" (they keep the streak going). */
  zeroDays?: string[];
  /** Missed days brought back into the streak (up to RESTORES_PER_MONTH per month, counted by the day's month). */
  restoredDays?: string[];
  /** Achievements earned: id → the day it was first earned (lib/achievements.ts). */
  trophies?: Record<string, string>;
  /** The last day the streak stamp was shown, so it shows once a day on every device. */
  stampDay?: string;
}

export type PocketView = 'day' | 'week' | 'month';
export type Tab = 'home' | 'accounts' | 'budget' | 'insights' | 'calendar' | 'social';

export type Sheet =
  | { name: 'search'; tag?: string | null; cat?: string | null; /** Only spending between these days (from Insights' pie). */ from?: string; to?: string }
  | { name: 'tags' }
  | { name: 'limit' }
  | { name: 'say' }
  | { name: 'scan' }
  | { name: 'sort' }
  | { name: 'deleteCat'; folder: string; sub?: string }
  | { name: 'editCat'; folder: string }
  | { name: 'splitBuy'; id: string }
  | { name: 'billAsk'; id: string; /** The month it's about; missing = the latest one whose day has come. */ month?: string }
  | { name: 'add'; pocket?: string; mode?: 'expense' | 'income'; /** Starts on this day instead of today. */ date?: string; /** An expense that starts filled in. */ start?: { amt: number; acct?: string; note: string } }
  | { name: 'pocket'; id: string; view?: PocketView }
  | { name: 'saved'; id: string }
  | { name: 'move'; id: string; to?: string; /** How much to start with (the Insights tip: what the pocket saved so far). */ amt?: number }
  | { name: 'cover' }
  | { name: 'moneyCheck' }
  | { name: 'refill'; id: string }
  | { name: 'fund'; id: string | null }
  | { name: 'fundInfo'; id: string }
  | { name: 'fundMove'; id: string; kind: 'in' | 'out' | 'value' }
  | { name: 'editPocket'; id: string | null; /** Started from a suggestion (setup). */ seed?: { name: string; emoji: string; monthly?: number } }
  | { name: 'export'; acct: string }
  | { name: 'acct'; id: string }
  | { name: 'editAcct'; id: string }
  | { name: 'addAcct'; name0?: string; type0?: AcctType; linkCard?: string }
  | { name: 'cardLink'; card: string }
  | { name: 'debt'; id: string | null; /** Straight to changing it; saving closes. */ edit?: boolean; dir?: 'owed' | 'owe'; friend?: { uid: string; name: string }; person?: string }
  | { name: 'friendNew' }
  | { name: 'friendAdd' }
  | { name: 'debtPay'; id: string }
  /** "Won't pay me back": what's left becomes your expense. */
  | { name: 'debtLost'; id: string }
  | { name: 'pay'; id: string }
  | { name: 'transfer'; from?: string; to?: string; id?: string }
  | { name: 'newBox'; acct: string }
  | { name: 'setupHelp'; step: string }
  | { name: 'acctActions'; id: string }
  | { name: 'adjust'; id: string }
  | { name: 'goal'; id: string }
  /** Put money in a box for a goal. `income`: the one that just arrived; `place`: money the goal already has. */
  | { name: 'setAside'; goal?: string; income?: string; place?: boolean; /** How much to start with. */ amt?: number }
  /** Insights' percentages: what's in one group in a month, and choosing what counts as a need. */
  | { name: 'share'; part: 'need' | 'want' | 'save'; month: string }
  | { name: 'needs' }
  | { name: 'newGoal' }
  | { name: 'vacation' }
  | { name: 'reminder'; id: string | null }
  | { name: 'quickAdd' }
  | { name: 'wallet' }
  | { name: 'shortcut' }
  | { name: 'shortcutAdd' }
  | { name: 'privacy' }
  | { name: 'incomeMonth' }
  | { name: 'schedule'; id: string | null; day?: number; kind?: ScheduleKind; /** Started from a suggestion (setup). */ seed?: { name: string; cat?: string; sub?: string; when?: 'some' }; /** The card a new card payment is for. */ card?: string }
  | { name: 'notifications' }
  | { name: 'trade'; ticker?: string; side?: 'buy' | 'sell' }
  | { name: 'holding'; ticker: string }
  | { name: 'cdt'; id?: string | null }
  | { name: 'cdtInfo'; id: string }
  | { name: 'mortgage'; id: string | null }
  | { name: 'mortgageInfo'; id: string }
  | { name: 'reconcile' }
  | { name: 'cloud' }
  | { name: 'tripNew' }
  | { name: 'tripPeople'; trip: string }
  | { name: 'tripItem'; trip: string; id: string | null; payment?: { from: string; to: string; amount: number } }
  | { name: 'group'; id: string | null }
  | { name: 'groupItem'; group: string; id: string | null }
  | { name: 'priceSettings' }
  | { name: 'txn'; kind: 'expense' | 'income'; id: string; back?: Sheet };

export interface UI {
  tab: Tab;
  sheet: Sheet | null;
  toast: string | null;
  /** What the toast's Undo button does; none without it. */
  undo?: () => void;
  lastAdd: { pocket: string; acct: string };
  /** A full-screen page shown over the tabs. */
  page?: 'settings' | `settings:${string}` | 'plus' | 'investments' | `blocks:${string}` | 'categories' | /** One category's folder, over some dates: folder:month:Groceries, or folder:month@2026-11-30:Groceries for a past period. */ `folder:${'week' | 'month' | 'year' | 'all'}${'' | `@${string}`}:${string}` | 'tags' | 'reports' | 'fixed' | 'trophies' | 'streak' | 'checkup' | `pockets:${string}` | `report:${string}` | `trip:${string}` | `tripstats:${string}` | `person:${string}` | null;
  /** The assistant's chat is open; with a text, that's asked right away ('mic' = listening). */
  ask?: string;
  /** First open on this device: choose sample data, a fresh start or a backup. */
  welcome?: boolean;
  /** Home-screen install guide: shown in iPhone Safari, or opened from Profile. */
  install?: false | 'auto' | 'profile';
  /** The first-time setup (accounts, income, pockets…) right after creating an account or starting from scratch. */
  setup?: boolean;
  /** The look-only tour over the real screen (Profile → App tutorial). */
  guide?: boolean;
  /** The screen whose blocks are being moved and hidden in place (from the block store). */
  editLayout?: string;
  /** The streak stamp on screen right now (days in a row), or nothing. */
  stamp?: number | null;
  /** The month change on screen: opened on its own at the start of a month ('auto', with the calendar) or from Budget ('manual'). */
  monthChange?: 'auto' | 'manual' | null;
}
