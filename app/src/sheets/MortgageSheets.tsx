// Home loans (crédito hipotecario / leasing habitacional): add or edit one, and see one in detail with what part of the
// home is yours, the next payment split into interest, loan and insurance, and what an extra payment would save.
import { payable } from '../lib/boxes';
import { useState } from 'react';
import { useApp, setData, closeSheet, openSheet, flash } from '../lib/store';
import { LINE, RED, TEXT, ink, tint, vivid } from '../lib/constants';
import { curInfo, curSymbol, fmt, isCOP, num, plainNum, rateUnit, roundAmt, uid, yearRate } from '../lib/derive';
import { addMonthsISO, fmtDay, monthKey, todayISO } from '../lib/dates';
import { INTEREST_CAP_UVT, SUBSIDY_MONTHS, UVT_2026, mortgageView, mortgagesOf, payShare, simulateExtra } from '../lib/mortgage';
import { countryFor } from '../lib/currency';
import { banksFor } from '../lib/setup';
import { baseIncome } from '../lib/salary';
import type { Data, Mortgage } from '../lib/types';
import { FieldLabel, GhostDanger, PrimaryBtn, Segmented, Toggle, textInput } from '../ui/bits';
import { MoneyInput } from '../ui/MoneyInput';
import { SheetFrame } from './Sheet';
import * as I from '../ui/icons';

const HOME_HUE = 30;
export const BANKS = ['Bancolombia', 'Davivienda', 'BBVA', 'Banco de Bogotá', 'Fondo Nacional del Ahorro', 'Caja Social', 'Scotiabank Colpatria', 'Banco de Occidente', 'Itaú', 'AV Villas', 'Banco Popular'];
const chip = (on: boolean) => ({ height: 34, padding: '0 12px', borderRadius: 999, border: 0, background: on ? TEXT : 'var(--surface)', color: on ? 'var(--on-text)' : TEXT, fontSize: 13, fontWeight: 700, cursor: 'pointer', whiteSpace: 'nowrap' as const, flex: 'none' as const, boxShadow: on ? 'none' : 'inset 0 0 0 1px var(--color-neutral-200)' });
const half = { display: 'grid', gridTemplateColumns: 'repeat(2,minmax(0,1fr))', gap: 8 } as const;
const note = (t: string) => <span style={{ margin: '6px 4px 0', fontSize: 12, lineHeight: 1.4, color: 'var(--color-neutral-700)' }}>{t}</span>;
const pct = (n: number) => plainNum(n, 2) + '%';
const monthYear = (iso: string) => fmtDay(iso, { month: 'short', year: 'numeric' });
const pnum = (s: string) => { const n = parseFloat(s.replace(',', '.')); return Number.isFinite(n) ? n : 0; };

function Money({ value, onChange, label }: { value: string; onChange: (v: string) => void; label: string }) {
  return (
    <div style={{ display: 'flex', alignItems: 'baseline', gap: 4, background: 'var(--surface)', borderRadius: 14, padding: '13px 16px' }}>
      <span style={{ fontSize: 17, fontWeight: 700, color: 'var(--color-neutral-600)' }}>{curSymbol()}</span>
      <MoneyInput value={value} onChange={onChange} ariaLabel={label} style={{ flex: 1, minWidth: 0, border: 0, background: 'transparent', fontSize: 17, fontWeight: 700, color: TEXT, padding: 0, outline: 'none' }} />
    </div>
  );
}
function Unit({ value, onChange, label, ph, unit }: { value: string; onChange: (v: string) => void; label: string; ph: string; unit: string }) {
  return (
    <div style={{ display: 'flex', alignItems: 'baseline', gap: 4, background: 'var(--surface)', borderRadius: 14, padding: '13px 16px' }}>
      <input type="text" inputMode="decimal" placeholder={ph} value={value} aria-label={label} onChange={e => onChange(e.target.value.replace(/[^\d.,]/g, ''))}
        style={{ flex: 1, minWidth: 0, border: 0, background: 'transparent', fontSize: 17, fontWeight: 700, color: TEXT, padding: 0, outline: 'none' }} />
      <span style={{ fontSize: 15, fontWeight: 700, color: 'var(--color-neutral-600)', whiteSpace: 'nowrap' }}>{unit}</span>
    </div>
  );
}

/** The house badge for a loan: its bank's first letter on its colour. */
export function HomeBadge({ hue, size = 40 }: { hue: number; size?: number }) {
  return <span style={{ width: size, height: size, borderRadius: size * 0.3, background: tint(hue), color: ink(hue), display: 'flex', alignItems: 'center', justifyContent: 'center', flex: 'none' }}><I.Home size={size * 0.48} /></span>;
}

const save = (d: Data, list: Mortgage[]): Partial<Data> => ({ investments: { ...d.investments, mortgages: list } });

/* ---------------- Add or edit ---------------- */
export function MortgageSheet({ id }: { id: string | null }) {
  const { data: d } = useApp();
  const old = id ? mortgagesOf(d).find(m => m.id === id) : undefined;
  const [name, setName] = useState(old?.name ?? '');
  const [bank, setBank] = useState(old?.bank ?? '');
  const [leasing, setLeasing] = useState(!!old?.leasing);
  const [mode, setMode] = useState<Mortgage['mode']>(old?.mode ?? 'pesos');
  const [system, setSystem] = useState<Mortgage['system']>(old?.system ?? 'fixed');
  const [amount, setAmount] = useState(old ? String(old.amount) : '');
  const [rate, setRate] = useState(old ? String(old.rate) : '');
  const [years, setYears] = useState(old ? String(Math.round(old.months / 12 * 10) / 10) : '20');
  const [start, setStart] = useState(old?.start ?? todayISO());
  const [homeValue, setHomeValue] = useState(old ? String(old.homeValue) : '');
  const [lifeIns, setLifeIns] = useState(old?.lifeIns ? String(old.lifeIns) : '');
  const [homeIns, setHomeIns] = useState(old?.homeIns ? String(old.homeIns) : '');
  const [subsidy, setSubsidy] = useState(old?.subsidy ? String(old.subsidy) : '');
  const [inflation, setInflation] = useState(old?.inflation != null ? String(old.inflation) : '5');
  const [stmt, setStmt] = useState(old?.statement ? String(old.statement.amt) : '');
  const [inNetWorth, setInNetWorth] = useState(old?.inNetWorth ?? true);
  const [confirmDel, setConfirmDel] = useState(false);
  const months = Math.round(pnum(years) * 12);
  const cant = !(num(amount) > 0) || !(pnum(rate) > 0) || !(months > 0) || !start;

  const preview = !cant ? mortgageView({ id: '_', ts: 0, name, bank, hue: HOME_HUE, mode, system, amount: num(amount), rate: pnum(rate), months, start, homeValue: num(homeValue), lifeIns: num(lifeIns) || undefined, homeIns: num(homeIns) || undefined, subsidy: pnum(subsidy) || undefined, inflation: mode === 'uvr' ? pnum(inflation) : undefined, extras: [], inNetWorth }) : null;
  const first = preview?.rows[0];

  const submit = () => {
    if (cant) return;
    const info: Mortgage = JSON.parse(JSON.stringify({
      id: old?.id ?? uid('hl'), ts: old?.ts ?? Date.now(), name: name.trim() || (leasing ? 'Leasing habitacional' : 'Home loan'), bank: bank.trim(), hue: old?.hue ?? HOME_HUE, leasing: leasing || undefined,
      mode, system, amount: num(amount), rate: pnum(rate), months, start, homeValue: num(homeValue), homeUpdated: old && num(homeValue) === old.homeValue ? old.homeUpdated : todayISO(),
      lifeIns: num(lifeIns) || undefined, homeIns: num(homeIns) || undefined, subsidy: pnum(subsidy) || undefined, inflation: mode === 'uvr' ? pnum(inflation) : undefined,
      extras: old?.extras ?? [], statement: num(stmt) > 0 ? { date: old?.statement && num(stmt) === old.statement.amt ? old.statement.date : todayISO(), amt: num(stmt) } : undefined,
      inNetWorth, billId: old?.billId
    }));
    setData(x => save(x, old ? mortgagesOf(x).map(m => (m.id === old.id ? info : m)) : [...mortgagesOf(x), info]));
    openSheet({ name: 'mortgageInfo', id: info.id });
    flash(old ? 'Home loan updated' : `${info.name} added`);
  };

  return (
    <SheetFrame title={old ? 'Edit home loan' : 'New home loan'} action={{ label: old ? 'Save' : 'Add', onClick: submit, disabled: cant }}>
      <div style={{ display: 'flex', flexDirection: 'column' }}>
        <FieldLabel m="4px 4px 6px">Name</FieldLabel>
        <input value={name} onChange={e => setName(e.target.value)} placeholder={isCOP() ? 'Apartment in Chapinero' : 'My apartment'} aria-label="Name" style={textInput} />
        <FieldLabel m="14px 4px 6px">Bank</FieldLabel>
        <input value={bank} onChange={e => setBank(e.target.value)} placeholder={isCOP() ? 'Bancolombia' : banksFor(countryFor(d.settings.country, d.settings.currency).id)[0].name} aria-label="Bank" style={textInput} />
        <div className="noscroll" style={{ display: 'flex', gap: 6, overflowX: 'auto', margin: '8px -20px 0', padding: '0 20px' }}>
          {(isCOP() ? BANKS : banksFor(countryFor(d.settings.country, d.settings.currency).id).filter(b => !b.cash).map(b => b.name)).map(b => <button key={b} onClick={() => setBank(b)} style={chip(bank === b)}>{b}</button>)}
        </div>
        {(isCOP() || leasing) && <Segmented items={[['loan', 'Mortgage'], ['leasing', 'Housing leasing']]} value={leasing ? 'leasing' : 'loan'} onPick={k => setLeasing(k === 'leasing')} mt={14} />}
        {leasing && note('With leasing the bank owns the home until your last payment and the purchase option. It works the same for your monthly payment.')}

        <FieldLabel m="16px 4px 6px">{isCOP() || mode === 'uvr' ? 'How is it counted?' : 'How do you pay it?'}</FieldLabel>
        {/* UVR only exists in Colombia. */}
        {(isCOP() || mode === 'uvr') && <Segmented items={[['pesos', 'In pesos'], ['uvr', 'In UVR']]} value={mode} onPick={setMode} mt={0} />}
        {(isCOP() || mode === 'uvr') && note(mode === 'pesos' ? 'The rate is fixed. Your extract says "pesos" or "tasa fija".' : 'The loan grows with inflation: the rate is lower, but the balance and the payment in pesos go up every month.')}
        <Segmented items={[['fixed', 'Same payment'], ['capital', 'Payment goes down']]} value={system} onPick={setSystem} mt={10} />
        {note(!isCOP() ? (system === 'fixed' ? 'You pay the same every month. Most loans are like this.' : 'The same part of the loan every month, so the payment starts higher and goes down.') : system === 'fixed' ? 'Cuota fija: you pay the same every month. Most loans are like this.' : 'Abono constante a capital: the same part of the loan every month, so the payment starts higher and goes down.')}

        <FieldLabel m="16px 4px 6px">What the bank lent you</FieldLabel>
        <Money value={amount} onChange={setAmount} label="Loan amount" />
        <div style={{ ...half, marginTop: 10 }}>
          <div style={{ display: 'flex', flexDirection: 'column' }}><FieldLabel m="0 4px 6px">{mode === 'uvr' ? 'Rate over UVR' : 'Rate'}</FieldLabel><Unit value={rate} onChange={setRate} label="Rate" ph={mode === 'uvr' ? '7' : `12${curInfo().dec}5`} unit={rateUnit()} /></div>
          <div style={{ display: 'flex', flexDirection: 'column' }}><FieldLabel m="0 4px 6px">Term</FieldLabel><Unit value={years} onChange={setYears} label="Term in years" ph="20" unit="years" /></div>
        </div>
        <FieldLabel m="14px 4px 6px">First payment</FieldLabel>
        <input type="date" value={start} onChange={e => setStart(e.target.value || todayISO())} aria-label="First payment" style={{ ...textInput, fontWeight: 600 }} />
        {mode === 'uvr' && <>
          <FieldLabel m="14px 4px 6px">Inflation you expect each year</FieldLabel>
          <Unit value={inflation} onChange={setInflation} label="Expected inflation" ph="5" unit="% a year" />
          {note('Only to estimate how the UVR grows. Update it when inflation changes.')}
        </>}

        <FieldLabel m="16px 4px 6px">What the home is worth today</FieldLabel>
        <Money value={homeValue} onChange={setHomeValue} label="Home value" />
        {note('What you paid, or a recent appraisal (avalúo). It shows what part of the home is already yours.')}

        <FieldLabel m="16px 4px 6px">Monthly insurance in the payment</FieldLabel>
        <div style={half}>
          <div style={{ display: 'flex', flexDirection: 'column' }}><span style={{ margin: '0 4px 6px', fontSize: 12, color: 'var(--color-neutral-700)' }}>Life</span><Money value={lifeIns} onChange={setLifeIns} label="Life insurance" /></div>
          <div style={{ display: 'flex', flexDirection: 'column' }}><span style={{ margin: '0 4px 6px', fontSize: 12, color: 'var(--color-neutral-700)' }}>Fire and earthquake</span><Money value={homeIns} onChange={setHomeIns} label="Fire and earthquake insurance" /></div>
        </div>
        {isCOP() && note('The bank requires both. They come in your statement (seguro de vida deudores, incendio y terremoto).')}

        {(isCOP() || pnum(subsidy) > 0) && <>
        <FieldLabel m="16px 4px 6px">Rate subsidy (FRECH / Mi Casa Ya)</FieldLabel>
        <Unit value={subsidy} onChange={setSubsidy} label="Rate subsidy points" ph="0" unit="points" />
        {note(`If the government covers part of your rate, type the points (usually 4 or 5). It lasts the first ${SUBSIDY_MONTHS / 12} years.`)}
        </>}

        {old && <>
          <FieldLabel m="16px 4px 6px">Balance on your latest statement (optional)</FieldLabel>
          <Money value={stmt} onChange={setStmt} label="Statement balance" />
          {note('If the bank\'s balance is different, type it and Pockets follows it from today.')}
        </>}

        <div style={{ marginTop: 16, background: 'var(--surface)', borderRadius: 18, padding: '12px 14px', display: 'flex', alignItems: 'center', gap: 12 }}>
          <span style={{ flex: 1, fontSize: 15, fontWeight: 600 }}>Count it in net worth</span>
          <Toggle on={inNetWorth} onChange={setInNetWorth} label="Count it in net worth" />
        </div>
        {note('The home counts as yours and the loan as a debt, so only the part you\'ve paid adds to your net worth.')}

        {first && <div className="glow" style={{ marginTop: 16, backgroundColor: vivid(HOME_HUE), color: ink(HOME_HUE), borderRadius: 20, padding: 16, display: 'flex', flexDirection: 'column', gap: 4 }}>
          <span style={{ fontSize: 13, fontWeight: 600 }}>{mode === 'uvr' ? 'First payment (it goes up with inflation)' : system === 'capital' ? 'First payment (it goes down every month)' : 'Your monthly payment'}</span>
          <span style={{ fontSize: 28, fontWeight: 800, letterSpacing: '-0.03em' }}>{fmt(roundAmt(first.pay))}</span>
          <span style={{ fontSize: 13 }}>{`Interest in total: ${fmt(roundAmt(preview!.totalInterest))} · ends ${monthYear(preview!.end)}`}</span>
        </div>}

        {old && (confirmDel
          ? <div style={{ marginTop: 18, display: 'flex', flexDirection: 'column', gap: 8 }}>
              <span style={{ fontSize: 14, textAlign: 'center' }}>Delete this home loan? Its scheduled payment stays in Scheduled.</span>
              <PrimaryBtn bg={RED} onClick={() => { setData(x => save(x, mortgagesOf(x).filter(m => m.id !== old.id))); closeSheet(); flash('Home loan deleted'); }}>Delete</PrimaryBtn>
              <button onClick={() => setConfirmDel(false)} style={{ border: 0, background: 'transparent', color: TEXT, fontSize: 15, fontWeight: 700, padding: 10, cursor: 'pointer' }}>Keep it</button>
            </div>
          : <div style={{ marginTop: 10 }}><GhostDanger onClick={() => setConfirmDel(true)}>Delete home loan</GhostDanger></div>)}
      </div>
    </SheetFrame>
  );
}

/* ---------------- One loan ---------------- */
export function MortgageInfoSheet({ id }: { id: string }) {
  const { data: d } = useApp();
  const m = mortgagesOf(d).find(x => x.id === id);
  const [extra, setExtra] = useState('');
  const [keep, setKeep] = useState<'term' | 'payment'>('term');
  const [acct, setAcct] = useState('');
  const [editHome, setEditHome] = useState(false);
  const [homeV, setHomeV] = useState('');
  if (!m) return <SheetFrame title="Home loan"><span style={{ padding: 16 }}>This loan was deleted.</span></SheetFrame>;
  const v = mortgageView(m), today = todayISO();
  const next = v.next, k = ink(m.hue);
  const income = baseIncome(d, monthKey(today)), share = next ? payShare(next.pay, income) : 0;
  const sim = num(extra) > 0 ? simulateExtra(m, num(extra), keep) : null;
  const banks = payable(d).filter(a => a.type !== 'card' && !a.notMine);
  const update = (patch: Partial<Mortgage>) => setData(x => save(x, mortgagesOf(x).map(y => (y.id === m.id ? { ...y, ...patch } : y))));

  const registerExtra = () => {
    const amt = num(extra);
    if (!(amt > 0)) return;
    setData(x => ({
      ...save(x, mortgagesOf(x).map(y => (y.id === m.id ? { ...y, extras: [...(y.extras ?? []), { id: uid('ab'), date: today, amt, keep, acct: acct || undefined }] } : y))),
      ...(acct ? { accounts: x.accounts.map(a => (a.id === acct ? { ...a, bal: a.bal - amt } : a)) } : {})
    }));
    setExtra(''); flash(`Extra payment of ${fmt(amt)} saved`);
  };
  const addBill = () => {
    if (!next) return;
    const billId = uid('b');
    setData(x => ({
      bills: [...x.bills, { id: billId, name: `${m.leasing ? 'Leasing' : 'Mortgage'} · ${m.name}`, kind: 'Bill', amt: roundAmt(next.pay), dueDay: Number(m.start.slice(8)), hue: m.hue, paidMonths: [], cat: 'Home', sub: '' }],
      ...save(x, mortgagesOf(x).map(y => (y.id === m.id ? { ...y, billId } : y)))
    }));
    flash('Added to Scheduled: it reminds you before each payment');
  };
  const hasBill = !!m.billId && d.bills.some(b => b.id === m.billId);

  // The next payment, in its parts.
  const parts = next ? [['Interest', next.interest - next.relief, 'oklch(0.62 0.15 30)'], ['Your loan', next.capital, 'oklch(0.55 0.13 150)'], ['Insurance', next.insurance, 'var(--color-neutral-400)']] as [string, number, string][] : [];
  const row = (l: string, val: string, strong = false) => (
    <div key={l} style={{ display: 'flex', justifyContent: 'space-between', gap: 10, padding: '9px 0', borderTop: `1px solid ${LINE}`, fontSize: 15 }}>
      <span style={{ color: 'var(--color-neutral-700)' }}>{l}</span><span style={{ fontWeight: strong ? 800 : 600, textAlign: 'right' }}>{val}</span>
    </div>
  );

  return (
    <SheetFrame title={m.name} tool={<button onClick={() => openSheet({ name: 'mortgage', id: m.id })} className="hv-n200" style={{ height: 36, padding: '0 14px', borderRadius: 999, border: 0, background: 'var(--surface)', color: TEXT, fontSize: 13, fontWeight: 700, cursor: 'pointer' }}>Edit</button>}>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        {/* What part of the home is yours. */}
        <div className="glow" style={{ backgroundColor: vivid(m.hue), color: k, borderRadius: 24, padding: 18, display: 'flex', flexDirection: 'column', gap: 6 }}>
          <span style={{ fontSize: 13, fontWeight: 600 }}>{m.homeValue > 0 ? 'Yours already' : 'You still owe'}</span>
          <span style={{ fontSize: 34, fontWeight: 800, letterSpacing: '-0.03em' }}>{fmt(roundAmt(m.homeValue > 0 ? v.equity : v.balance))}</span>
          {m.homeValue > 0 && <>
            <div style={{ height: 12, borderRadius: 99, background: 'color-mix(in srgb, currentColor 18%, transparent)', overflow: 'hidden' }}>
              <div style={{ width: `${Math.round(v.owned * 100)}%`, height: '100%', background: 'currentColor', borderRadius: 99 }} />
            </div>
            <span style={{ fontSize: 13 }}>{`${Math.round(v.owned * 100)}% of ${fmt(m.homeValue)} · the bank: ${fmt(roundAmt(v.balance))}`}</span>
          </>}
          <span style={{ fontSize: 12, opacity: 0.85 }}>{`${m.bank ? m.bank + ' · ' : ''}${m.mode === 'uvr' ? 'UVR · ' : isCOP() ? 'Pesos · ' : ''}${yearRate(m.rate)}${m.subsidy ? ` · FRECH ${pct(m.subsidy)}` : ''}`}</span>
        </div>

        {next && <div style={{ background: 'var(--surface)', borderRadius: 24, padding: 16, display: 'flex', flexDirection: 'column', gap: 10 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 10 }}>
            <span style={{ fontSize: 15, fontWeight: 700 }}>{`Next payment · ${fmtDay(next.date, { month: 'short', day: 'numeric' })}`}</span>
            <span style={{ fontSize: 20, fontWeight: 800 }}>{fmt(roundAmt(next.pay))}</span>
          </div>
          <div style={{ display: 'flex', height: 12, borderRadius: 99, overflow: 'hidden', gap: 2 }}>
            {parts.filter(([, x]) => x > 0).map(([l, x, c]) => <div key={l} style={{ flex: x, background: c }} />)}
          </div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '4px 14px', fontSize: 12, color: 'var(--color-neutral-700)' }}>
            {parts.filter(([, x]) => x > 0).map(([l, x, c]) => <span key={l} style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}><span style={{ width: 8, height: 8, borderRadius: 99, background: c }} />{`${l} ${fmt(roundAmt(x))}`}</span>)}
          </div>
          {next.relief > 0 && note(`The FRECH subsidy pays ${fmt(roundAmt(next.relief))} of this payment's interest.`)}
          {note(next.interest > next.capital ? 'Early on, most of each payment is interest. Extra payments now save the most.' : 'Most of each payment now lowers your loan.')}
          {income > 0 && share > 0 && <span style={{ fontSize: 12, lineHeight: 1.4, color: share > 0.3 ? RED : 'var(--color-neutral-700)' }}>{share > 0.3 ? `It takes ${Math.round(share * 100)}% of your monthly income: more than the 30% banks recommend.` : `It takes ${Math.round(share * 100)}% of your monthly income.`}</span>}
        </div>}

        <div style={{ background: 'var(--surface)', borderRadius: 24, padding: '6px 16px' }}>
          {row('Still to pay', `${v.monthsLeft} payments · until ${monthYear(v.end)}`)}
          {row('Interest still to pay', fmt(roundAmt(v.interestLeft)))}
          {row(`Interest paid in ${today.slice(0, 4)}`, fmt(roundAmt(v.interestYear)))}
          {m.mode === 'uvr' && row('Inflation used', `${pct(m.inflation ?? 5)} a year`)}
          {m.homeUpdated && row('Home value updated', fmtDay(m.homeUpdated, { month: 'short', day: 'numeric', year: 'numeric' }))}
        </div>
        {isCOP() && v.interestYear > 0 && note(`Home-loan interest can lower your income tax, up to ${plainNum(INTEREST_CAP_UVT)} UVT a year (${fmt(INTEREST_CAP_UVT * UVT_2026)} in 2026). Ask ${m.bank || 'your bank'} for the interest certificate (certificado de intereses) when you file.`)}

        {/* What an extra payment does. */}
        <div style={{ background: 'var(--surface)', borderRadius: 24, padding: 16, display: 'flex', flexDirection: 'column', gap: 10 }}>
          <span style={{ fontSize: 17, fontWeight: 700 }}>Pay extra (abono a capital)</span>
          <Money value={extra} onChange={setExtra} label="Extra payment" />
          <Segmented items={[['term', 'Fewer months'], ['payment', 'Smaller payment']]} value={keep} onPick={setKeep} mt={0} />
          {sim ? <span style={{ fontSize: 15, lineHeight: 1.4 }}>{keep === 'term'
            ? `You'd save ${fmt(roundAmt(sim.saved))} in interest and finish ${sim.monthsFewer} months sooner (${monthYear(sim.end)}).`
            : `Your payment would go from ${fmt(roundAmt(sim.oldPay))} to ${fmt(roundAmt(sim.newPay))}, and you'd save ${fmt(roundAmt(sim.saved))} in interest.`}</span>
            : note('Banks take extra payments without a penalty. Tell them whether you want fewer months or a smaller payment: fewer months saves more interest.')}
          {sim && <>
            {banks.length > 0 && <div className="noscroll" style={{ display: 'flex', gap: 6, overflowX: 'auto', margin: '0 -16px', padding: '0 16px' }}>
              <button onClick={() => setAcct('')} style={chip(!acct)}>Don't touch my accounts</button>
              {banks.map(a => <button key={a.id} onClick={() => setAcct(a.id)} style={chip(acct === a.id)}>{`From ${a.name}`}</button>)}
            </div>}
            <PrimaryBtn mt={0} onClick={registerExtra}>I made this payment</PrimaryBtn>
          </>}
          {(m.extras ?? []).length > 0 && <div style={{ display: 'flex', flexDirection: 'column' }}>
            {[...m.extras].reverse().map(x => (
              <div key={x.id} style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '8px 0', borderTop: `1px solid ${LINE}`, fontSize: 14 }}>
                <span style={{ flex: 1 }}>{`${fmtDay(x.date, { month: 'short', day: 'numeric', year: 'numeric' })} · ${x.keep === 'term' ? 'fewer months' : 'smaller payment'}`}</span>
                <b>{fmt(x.amt)}</b>
                <button aria-label="Remove extra payment" onClick={() => update({ extras: m.extras.filter(y => y.id !== x.id) })} style={{ border: 0, background: 'transparent', color: 'var(--color-neutral-500)', cursor: 'pointer', padding: 4 }}><I.X size={14} /></button>
              </div>
            ))}
          </div>}
        </div>

        <div style={{ background: 'var(--surface)', borderRadius: 24, padding: 16, display: 'flex', flexDirection: 'column', gap: 10 }}>
          <span style={{ fontSize: 17, fontWeight: 700 }}>Keep it up to date</span>
          {editHome ? <>
            <Money value={homeV} onChange={setHomeV} label="Home value" />
            <PrimaryBtn mt={0} disabled={!(num(homeV) > 0)} onClick={() => { update({ homeValue: num(homeV), homeUpdated: today }); setEditHome(false); flash('Home value updated'); }}>Save home value</PrimaryBtn>
          </> : <button onClick={() => { setHomeV(String(m.homeValue || '')); setEditHome(true); }} className="hv-n200" style={{ height: 44, borderRadius: 999, border: 0, background: 'var(--color-neutral-100)', color: TEXT, fontSize: 15, fontWeight: 700, cursor: 'pointer' }}>Update what the home is worth</button>}
          <button onClick={() => openSheet({ name: 'mortgage', id: m.id })} className="hv-n200" style={{ height: 44, borderRadius: 999, border: 0, background: 'var(--color-neutral-100)', color: TEXT, fontSize: 15, fontWeight: 700, cursor: 'pointer' }}>Type the balance from a statement</button>
          {!hasBill && next && <button onClick={addBill} className="hv-n200" style={{ height: 44, borderRadius: 999, border: 0, background: 'var(--color-neutral-100)', color: TEXT, fontSize: 15, fontWeight: 700, cursor: 'pointer' }}>Add the payment to Scheduled</button>}
          {hasBill && note(m.mode === 'uvr' ? 'The payment is in Scheduled. In UVR it changes every month: update its amount now and then.' : 'The payment is in Scheduled, with its reminders.')}
        </div>
      </div>
    </SheetFrame>
  );
}

/** For the list in Investments: the loan's line under its name. */
export function mortgageLine(m: Mortgage, today = todayISO()) {
  const v = mortgageView(m, today);
  return { v, sub: v.next ? `${fmt(roundAmt(v.next.pay))} on ${fmtDay(v.next.date, { month: 'short', day: 'numeric' })} · ${v.monthsLeft} left` : v.monthsLeft === 0 && v.rows.length ? 'Paid off 🎉' : `Starts ${monthYear(addMonthsISO(m.start, 0))}` };
}
