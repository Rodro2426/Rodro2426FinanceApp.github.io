import { PocketSquares, TagWords } from '../ui/PickSquares';
import { isInnerBox } from '../lib/boxes';
import { UNCAT } from '../lib/folders';
import { useState } from 'react';
import { haptic } from '../ui/haptic';
import { learnStoreName, renameStorePurchases, storeKey } from '../lib/quickadd';
import { CategoryPicker, IncomeCategoryPicker } from '../ui/CategoryPicker';
import { useApp, setData, setUI, flash, getState, openSheet } from '../lib/store';
import { RED, TEXT, ink, tint } from '../lib/constants';
import { ctxAt } from '../lib/dates';
import { tr } from '../lib/i18n';
import { fmtUsd } from '../lib/trm';
import { ownCur } from '../lib/acctCur';
import { catOf, chargeAccount, fmt, fmtAcct, fmtIn, symbolIn, incomeMoves, num, roundAmt } from '../lib/derive';
import type { Sheet } from '../lib/types';
import { BigAmount, CashbackBox, FieldLabel, GhostDanger, textInput } from '../ui/bits';
import { SheetFrame } from './Sheet';
import { deleteIncome, editIncomeAmount } from '../lib/plan';
import { incCatOf } from '../lib/reports';
import { deleteDebt, lostDebt, lostRoom, reopenLost } from '../lib/debts';
import { expenseDebts, followPart, paidByFriend } from '../lib/friendSplit';
import { unshareDebt } from '../lib/social';
import { cashbackOn, cashbackPct } from '../lib/cards';

/**
 * Deletes an expense or income and gives the account back what it moved; an income also takes back what it
 * put into pockets. Used by the edit sheet and by swiping a row. Interest can't be deleted (it's calculated).
 * Returns false when there was nothing to delete.
 */
export function deleteTxn(kind: 'expense' | 'income', id: string): boolean {
  const d = getState().data;
  const e = kind === 'expense' ? d.expenses.find(x => x.id === id) : undefined;
  const inc = kind === 'income' ? d.incomes.find(x => x.id === id) : undefined;
  const t = e || inc;
  if (!t || inc?.interest) return false;
  haptic();
  const splitTotal = inc ? incomeMoves(d.moves, inc).reduce((a, m) => a + m.amt, 0) : 0;
  // A purchase split with people takes its debts with it (and stops sharing them with friends).
  const lent = e ? expenseDebts(d, e.id) : [];
  // The part of a debt you took on: without the expense, they owe it to you again.
  const back = e && lostDebt(d, e.id);
  if (e) {
    setData(x => { const y = lent.reduce((y, z) => ({ ...y, ...deleteDebt(y, z.id) }), { ...x, accounts: chargeAccount(x.accounts, e.a, -e.amt), expenses: x.expenses.filter(y => y.id !== e.id) }); return { ...y, ...reopenLost(y, e.id) }; });
    lent.forEach(z => { if (z.friend && z.share && z.share !== 'gone') unshareDebt(z.id); });
  } else if (inc) setData(x => deleteIncome(x, inc.id));
  flash(back ? `${back.name} owes you again` : splitTotal > 0 ? `${t.note} deleted · ${fmt(splitTotal)} taken back out of your pockets` : `${t.note} deleted`);
  return true;
}

const acctBtn = (on: boolean, hue: number) => ({ flex: 'none', display: 'flex', flexDirection: 'column', alignItems: 'flex-start', gap: 1, padding: '10px 14px', borderRadius: 14, border: `2px solid ${on ? ink(hue) : 'var(--surface)'}`, background: on ? tint(hue) : 'var(--surface)', cursor: 'pointer', textAlign: 'left', color: on ? ink(hue) : TEXT }) as const;

/** Edit or delete an expense or income after it was added; balances follow the changes. */
export function EditTxnSheet({ kind, id, back }: { kind: 'expense' | 'income'; id: string; back?: Sheet }) {
  const { data: d } = useApp();
  const done = () => setUI({ sheet: back ?? null });
  const e = kind === 'expense' ? d.expenses.find(x => x.id === id) : undefined;
  const inc = kind === 'income' ? d.incomes.find(x => x.id === id) : undefined;
  const t = e || inc;

  // Paid from an account with its own currency, in that currency: it's edited there, at the rate it was saved with.
  const [oc] = useState(() => (e?.orig && ownCur(d, d.accounts.find(a => a.id === e.a)) === e.orig.cur ? e.orig : undefined));
  const [amt, setAmt] = useState(oc ? String(oc.amt) : t ? String(roundAmt(t.amt + (e?.cb || 0))) : '');
  const [note, setNote] = useState(t?.note ?? '');
  const [date, setDate] = useState(t?.date ?? '');
  const [acct, setAcct] = useState(t?.a ?? '');
  const [pocket, setPocket] = useState(e?.p ?? '');
  const [[cat, sub], setCat] = useState<[string, string]>(e ? (catOf(e)[0] === UNCAT ? ['', ''] : catOf(e)) : ['Other', '']);
  // An uncategorized expense opens with the search ready, so picking one is the next tap.
  const [tags, setTags] = useState<string[]>(e?.tags ?? []);
  const [confirmDel, setConfirmDel] = useState(false);
  const [incCat, setIncCat] = useState(inc ? incCatOf(d, inc) : '');
  const [cbOn, setCbOn] = useState(!!e?.cb);

  if (!t) return <SheetFrame title="Transaction"><span style={{ fontSize: 15, color: 'var(--color-neutral-700)' }}>This transaction no longer exists.</span></SheetFrame>;
  if (inc?.interest) {
    return (
      <SheetFrame title="Interest">
        <span style={{ fontSize: 15, lineHeight: 1.45, color: 'var(--color-neutral-700)' }}>
          This is the interest {d.accounts.find(a => a.id === inc.a)?.name || 'the account'} earned this month ({fmt(inc.amt)}). It's calculated automatically from the account's % E.A., so it can't be edited. To change it, edit the account's annual return.
        </span>
      </SheetFrame>
    );
  }

  const accounts = (kind === 'income' ? d.accounts.filter(a => a.type !== 'card' || a.id === t.a) : d.accounts).filter(a => !isInnerBox(d, a) || a.id === t.a);
  const linked = inc ? incomeMoves(d.moves, inc) : [];
  const splitTotal = linked.reduce((a, m) => a + m.amt, 0);
  const splitNames = linked.map(m => d.pockets.find(p => p.id === m.to)?.name).filter(Boolean).join(', ');
  const v = !oc || !e ? num(amt) : num(amt) === oc.amt ? roundAmt(e.amt + (e.cb || 0)) : roundAmt(num(amt) * oc.rate);
  // Cashback: the card's % on the price (an expense marked before keeps its amount while the price and card stay the same).
  const payA = d.accounts.find(a => a.id === acct), cbPct = cashbackPct(payA);
  const cb = !e || !cbOn ? 0 : e.cb && acct === e.a && roundAmt(v) === roundAmt(e.amt + e.cb) ? e.cb : cashbackOn(v, cbPct);
  // Like adding one: a folder chosen with nothing inside it goes to Uncategorized. An old expense left in a folder alone
  // stays as it was while you don't touch its category.
  const orig = e ? catOf(e) : ['', ''];
  const halfCat = !!e && !!cat && !sub && !(cat === orig[0] && !orig[1]);
  // A purchase you paid all of for friends keeps $0 as your part, so it can still be saved at 0.
  // A friend paid it: it's on none of your accounts, and what you owe them follows your part.
  const payer = e && paidByFriend(d, e.id);
  // A debt you took on: that money left when you lent it, so it's on no account either.
  const tookOn = e && lostDebt(d, e.id), noAcct = !!payer || !!tookOn, most = tookOn ? lostRoom(tookOn, e.id) : Infinity;
  const lent = !!e && !payer && expenseDebts(d, e.id).length > 0;
  const cant = !(v > 0 || (lent && v === 0 && amt.trim() !== '')) || !date || (!noAcct && !d.accounts.some(a => a.id === acct)) || v > most + 0.004;

  const save = () => {
    if (cant) return;
    const val = roundAmt(v);
    if (e) {
      setData(x => {
        // Undo the old charge, then apply the new one (handles account changes too).
        const accounts = chargeAccount(chargeAccount(x.accounts, e.a, -e.amt), acct, val - cb);
        // An Apple Pay purchase renamed by hand: remember the name for that store's next purchases.
        // The store's earlier purchases that still have the automatic name get the new name too.
        const settings = learnStoreName(x, e, note);
        const edited = x.expenses.map(y => (y.id === e.id ? { ...y, amt: val - cb, cb: cb || undefined, note: note.trim() || y.note, date, a: acct, p: pocket, cat: halfCat ? UNCAT : cat || UNCAT, sub, tags, orig: val === roundAmt(y.amt + (y.cb || 0)) ? y.orig : oc ? { ...oc, amt: num(amt) } : undefined, own: !oc || d.accounts.find(a => a.id === acct)?.fx?.cur !== oc.cur ? y.own : { [acct]: num(amt) * (val ? (val - cb) / val : 1) } } : y));
        const before = e.store ? x.settings.quickAdd?.names?.[storeKey(e.store)] : undefined;
        return followPart({ ...x, accounts, expenses: settings ? renameStorePurchases(edited, e, note, before) : edited, ...(settings ? { settings } : {}) }, e);
      });
    } else if (inc) {
      // Same rules as everywhere else: the account follows the difference, and the split shrinks to fit if needed.
      setData(x => editIncomeAmount(x, inc.id, val, acct, { note: note.trim() || inc.note, date, cat: incCat }));
    }
    flash('Transaction updated'); done();
  };
  const remove = () => {
    if (!confirmDel) return setConfirmDel(true);
    deleteTxn(kind, id); done();
  };

  return (
    <SheetFrame title={kind === 'income' ? 'Edit income' : 'Edit expense'} action={{ label: 'Save', onClick: save, disabled: cant }}>
      <div style={{ display: 'flex', flexDirection: 'column' }}>
        <BigAmount value={amt} onChange={setAmt} mt={6} {...(oc ? { code: oc.cur, symbol: symbolIn(oc.cur) } : {})} title={kind === 'income' ? 'Income' : 'Expense'} />
        {v > most + 0.004 && <span style={{ margin: '6px 4px 0', fontSize: 12, color: RED }}>{`It can't be more than the ${fmt(most)} they owed you.`}</span>}
        {oc && <span style={{ margin: '6px 4px 0', fontSize: 12, color: 'var(--color-neutral-700)' }}>{`≈ ${fmt(v)} · 1 ${oc.cur} = ${fmt(oc.rate)}`}</span>}
        {t.orig && !oc && <span style={{ margin: '6px 4px 0', fontSize: 12, color: 'var(--color-neutral-700)' }}>{`Converted from ${t.orig.cur === 'USD' ? fmtUsd(t.orig.amt) : fmtIn(t.orig.amt, t.orig.cur, true)} at ${fmt(t.orig.rate)}. Changing the amount drops the dollar note.`}</span>}
        <FieldLabel m="14px 4px 6px">Name of the transaction</FieldLabel>
        <input value={note} onChange={x => setNote(x.target.value)} aria-label="Name of the transaction" style={textInput} />
        <FieldLabel m="14px 4px 6px">Date</FieldLabel>
        <input type="date" aria-label="Date" value={date} onChange={x => setDate(x.target.value)} style={{ ...textInput, fontWeight: 600, minHeight: 52, WebkitAppearance: 'none', appearance: 'none' }} />

        {inc && <>
          <FieldLabel>Category</FieldLabel>
          <IncomeCategoryPicker value={incCat} onChange={setIncCat} />
        </>}
        {e && <>
          <FieldLabel>Category</FieldLabel>
          <CategoryPicker needSub value={[cat, sub]} onChange={setCat} />
          {halfCat && <span style={{ margin: '6px 4px 0', fontSize: 12.5, lineHeight: 1.4, color: 'var(--color-neutral-700)' }}>{`Choose what it was inside ${tr(cat)}, or it goes to Uncategorized.`}</span>}
          {payer && <span style={{ margin: '6px 4px 0', fontSize: 12, lineHeight: 1.4, color: 'var(--color-neutral-700)' }}>{`${payer.name} paid it: the amount here is your part, and what you owe them in Debts changes with it. Deleting this expense deletes that debt too.`}</span>}
          {tookOn && <span style={{ margin: '6px 4px 0', fontSize: 12, lineHeight: 1.4, color: 'var(--color-neutral-700)' }}>{`${tookOn.name} owed you this and you took it on. If you lower the amount, they owe you the rest again. Deleting this expense opens the debt again.`}</span>}
          {lent && <span style={{ margin: '6px 4px 0', fontSize: 12, lineHeight: 1.4, color: 'var(--color-neutral-700)' }}>{`Split with ${expenseDebts(d, e.id).map(x => x.name).join(', ')}: the amount here is your part. What they owe you is in Debts. Deleting this expense deletes those debts too.`}</span>}
          {e.split && <span style={{ margin: '6px 4px 0', fontSize: 12, lineHeight: 1.4, color: 'var(--color-neutral-700)' }}>Part of a purchase split across {d.expenses.filter(x => x.split === e.split).length} categories. Changes here only affect this part.</span>}
          {e.split && <button onClick={() => openSheet({ name: 'splitBuy', id: e.split! })} style={{ alignSelf: 'flex-start', margin: '6px 4px 0', padding: 0, border: 0, background: 'transparent', color: 'var(--brand)', fontSize: 13, fontWeight: 700, cursor: 'pointer' }}>See the whole purchase</button>}
        </>}

        {e && <>
          <FieldLabel>Comes out of</FieldLabel>
          <PocketSquares d={d} at={ctxAt(e.date)} value={pocket} onChange={setPocket} />
        </>}

        {!noAcct && <FieldLabel>{kind === 'income' ? 'Went into' : 'Paid with'}</FieldLabel>}
        {!noAcct && <div className="noscroll" style={{ display: 'flex', gap: 8, overflowX: 'auto', margin: '0 -20px', padding: '0 20px' }}>
          {accounts.map(a => (
            <button key={a.id} onClick={() => setAcct(a.id)} style={acctBtn(a.id === acct, a.hue)}>
              <span style={{ fontSize: 15, fontWeight: 600, whiteSpace: 'nowrap' }}>{a.name}</span>
              <span style={{ fontSize: 12, color: 'inherit', opacity: 0.75, whiteSpace: 'nowrap' }}>{a.type === 'card' ? `${fmtAcct(a)} owed` : fmtAcct(a)}</span>
            </button>
          ))}
        </div>}
        {e && payA && (cbPct > 0 || !!e.cb) && <CashbackBox card={payA} ask on={cbOn} onChange={setCbOn} price={v} cb={cb} />}

        {e && <>
          <FieldLabel>Tags</FieldLabel>
          <TagWords tags={d.tags} value={tags} onChange={setTags} />
        </>}

        {(e?.ruleId || inc?.ruleId) && <span style={{ margin: '12px 4px 0', fontSize: 12, color: 'var(--color-neutral-600)' }}>This came from a scheduled item. Editing it only changes this one; deleting it won't charge it again.</span>}
        {splitTotal > 0 && (
          <div style={{ marginTop: 14, background: 'oklch(0.95 0.045 155)', borderRadius: 14, padding: '10px 12px', fontSize: 13, lineHeight: 1.4, color: 'oklch(0.36 0.08 155)' }}>
            {fmt(splitTotal)} of this income was split into {splitNames || 'your pockets'}. Deleting it takes that money back out of those pockets{num(amt) > 0 && num(amt) < splitTotal ? `. With ${fmt(num(amt))}, each pocket's share is reduced to match` : ''}.
          </div>
        )}
        <GhostDanger onClick={remove}>{confirmDel ? (splitTotal > 0 ? `Tap again to delete (and remove ${fmt(splitTotal)} from pockets)` : 'Tap again to delete') : `Delete ${kind}`}</GhostDanger>
      </div>
    </SheetFrame>
  );
}
