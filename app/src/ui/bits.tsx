import { Fit } from './Fit';
import type { CSSProperties, ReactNode } from 'react';
import { bankLook } from '../lib/banks';
import { glyph } from './PocketIcons';
import type { Account, Data, Expense } from '../lib/types';
import { expenseDebts, owedLine, paidByFriend } from '../lib/friendSplit';
import { LINE, TEXT, ink, tint, mid, vivid, glassOn } from '../lib/constants';
import { catName, curSymbol, symbolIn, fmt, fxText, initialOf, moneyScale, plainNum, pocketStats, type PocketStats } from '../lib/derive';
import { relDay, type Ctx } from '../lib/dates';
import { AmountField, padText } from './AmountPad';
import { MoneyInput } from './MoneyInput';
import { tr } from '../lib/i18n';
import { haptic } from './haptic';

export const s = (o: CSSProperties) => o;

export function SectionHead({ title, right, onRight, muted }: { title: string; right?: ReactNode; onRight?: () => void; muted?: boolean }) {
  return (
    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 10, padding: '10px 4px 0' }}>
      <span style={{ fontSize: 20, fontWeight: 700, letterSpacing: '-0.02em' }}>{title}</span>
      {right != null && (
        <span onClick={onRight} className={onRight && !muted ? 'sec-link' : undefined} style={onRight && !muted ? { fontSize: 13, color: 'var(--brand)', fontWeight: 600, cursor: 'pointer', whiteSpace: 'nowrap' } : { fontSize: 13, color: 'var(--color-neutral-700)', whiteSpace: 'nowrap' }}>{right}</span>
      )}
    </div>
  );
}

export const ListCard = ({ children, pad = '6px 16px', radius = 24, style }: { children: ReactNode; pad?: string; radius?: number; style?: CSSProperties }) => (
  <div style={{ background: 'var(--surface)', borderRadius: radius, padding: pad, ...style }}>{children}</div>
);

export const FieldLabel = ({ children, m = '16px 4px 8px' }: { children: ReactNode; m?: string }) => (
  <span style={{ margin: m, fontSize: 13, fontWeight: 600, color: 'var(--color-neutral-700)' }}>{children}</span>
);

export function Bar({ pct, h = 10, track = 'var(--surface)', fill, ease = '.5s' }: { pct: string; h?: number; track?: string; fill: string; ease?: string }) {
  return (
    <div style={{ height: h, borderRadius: 999, background: track, overflow: 'hidden' }}>
      <div className="bar-fill" style={{ height: h, borderRadius: 999, width: '100%', clipPath: `inset(0 calc(100% - ${pct}) 0 0 round 999px)`, background: fill, transition: `clip-path ${ease} var(--ease-out)` }} />
    </div>
  );
}

export function PrimaryBtn({ children, onClick, disabled, mt = 14, h = 56, fs = 16, bg = 'var(--action)', hover = 'hv-acc600', haptic }: { children: ReactNode; onClick: () => void; disabled?: boolean; mt?: number; h?: number; fs?: number; bg?: string; hover?: string; /** Your finger feels a tick on iPhone (see TapLabel). */ haptic?: boolean }) {
  const style: React.CSSProperties = { marginTop: mt, height: h, borderRadius: 999, border: 0, background: bg, color: bg === 'var(--action)' ? 'var(--action-ink)' : '#fff', fontSize: fs, fontWeight: 700, cursor: 'pointer', opacity: disabled ? 0.45 : 1, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8 };
  if (haptic) return <TapLabel onClick={onClick} disabled={disabled} className={hover} style={style}>{children}</TapLabel>;
  return (
    <button onClick={() => !disabled && onClick()} disabled={disabled} className={hover} style={style}>
      {children}
    </button>
  );
}

const HIDDEN: React.CSSProperties = { position: 'absolute', width: 1, height: 1, opacity: 0, pointerEvents: 'none', margin: 0 };
/**
 * A button you feel. iPhone web apps can't vibrate, but a real tap on a label that flips an
 * `<input type="checkbox" switch>` plays the system switch haptic (iOS 18+), so the button is that label.
 * Android gets navigator.vibrate.
 */
export function TapLabel({ children, onClick, disabled, className, style }: { children: ReactNode; onClick: () => void; disabled?: boolean; className?: string; style?: React.CSSProperties }) {
  return (
    <label role="button" tabIndex={disabled ? -1 : 0} aria-disabled={disabled || undefined} className={className} style={{ position: 'relative', userSelect: 'none', WebkitUserSelect: 'none', ...style, cursor: disabled ? 'default' : 'pointer' }}
      onClick={e => {
        // The label's click also clicks its input; only the first one counts.
        if ((e.target as HTMLElement).tagName === 'INPUT') return;
        if (disabled) { e.preventDefault(); return; }
        try { navigator.vibrate?.(12); } catch { /* not supported */ }
        onClick();
      }}
      onKeyDown={e => { if ((e.key === 'Enter' || e.key === ' ') && !disabled) { e.preventDefault(); onClick(); } }}>
      <input type="checkbox" {...{ switch: '' }} tabIndex={-1} aria-hidden="true" style={HIDDEN} />
      {children}
    </label>
  );
}

/** A date box (today by default); an emptied box goes back to today. */
export function DateField({ value, onChange, today }: { value: string; onChange: (v: string) => void; today: string }) {
  return (
    <>
      <FieldLabel m="14px 4px 6px">Date</FieldLabel>
      <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
        <input type="date" aria-label="Date" value={value} onChange={e => onChange(e.target.value || today)} style={{ ...textInput, flex: 1, minWidth: 0, fontWeight: 600, minHeight: 52, WebkitAppearance: 'none', appearance: 'none' }} />
        {value !== today && <button type="button" onClick={() => onChange(today)} className="hv-n200" style={{ height: 44, padding: '0 14px', borderRadius: 999, border: 0, background: 'var(--surface)', color: 'var(--brand)', fontSize: 15, fontWeight: 700, cursor: 'pointer', whiteSpace: 'nowrap' }}>Today</button>}
      </div>
    </>
  );
}

export function GhostDanger({ children, onClick }: { children: ReactNode; onClick: () => void }) {
  return <button onClick={onClick} className="hv-acc100" style={{ marginTop: 8, height: 48, borderRadius: 999, border: 0, background: 'transparent', color: 'var(--brand)', fontSize: 15, fontWeight: 700, cursor: 'pointer' }}>{children}</button>;
}

/** The big "$ 0" amount field used by add, move, pay and goal sheets. */
// Tapping it opens the amount keypad (ui/AmountPad.tsx): the old number stays struck through until Done.
export function BigAmount({ value, onChange, autoFocus, mt = 12, title = 'Amount', sub, code, lead, symbol = curSymbol() }: { lead?: ReactNode; value: string; onChange: (v: string) => void; autoFocus?: boolean; mt?: number; title?: string; sub?: string; code?: string; symbol?: string }) {
  return (
    <AmountField value={value} onChange={onChange} title={title} sub={sub} code={code} symbol={symbol} lead={lead} ariaLabel={title} autoOpen={autoFocus}
      style={{ width: '100%', display: 'flex', alignItems: 'baseline', gap: 4, marginTop: mt, background: 'var(--surface)', borderRadius: 24, padding: '16px 20px', textAlign: 'left' }}>
      <span style={{ fontSize: 44, fontWeight: 700, color: 'var(--color-neutral-400)' }}>{symbol}</span>
      <span style={{ flex: 1, minWidth: 0, fontSize: 44, fontWeight: 700, letterSpacing: '-0.03em', color: value ? TEXT : 'var(--color-neutral-400)' }}><Fit t={padText(value, code)} /></span>
    </AmountField>
  );
}

export function SmallAmount({ value, onChange, code }: { value: string; onChange: (v: string) => void; code?: string }) {
  return (
    <div style={{ display: 'flex', alignItems: 'baseline', gap: 4, background: 'var(--surface)', borderRadius: 14, padding: '13px 18px' }}>
      <span style={{ fontSize: 17, fontWeight: 700, color: 'var(--color-neutral-600)' }}>{code ? symbolIn(code) : curSymbol()}</span>
      <MoneyInput code={code} value={value} onChange={onChange}
        style={{ flex: 1, minWidth: 0, border: 0, background: 'transparent', fontSize: 17, fontWeight: 700, color: TEXT, padding: 0, outline: 'none' }} />
    </div>
  );
}

export const textInput: CSSProperties = { border: 0, borderRadius: 14, background: 'var(--surface)', fontSize: 17, color: TEXT, padding: '15px 18px', outline: 'none', minWidth: 0 };

/** Circle with a pocket's emoji/initial, or its photo. */
/** A photo filling its round or rounded box. It's a real <img> (not a CSS background) so a new photo shows right away
 *  at the right size; React can drop a background image when the box's color changes at the same time. */
export function Fill({ src }: { src?: string | null }) {
  const url = src?.startsWith('url(') ? src.slice(4, -1).replace(/^["']|["']$/g, '') : src;
  if (!url || url === 'none') return null;
  return <img src={url} alt="" draggable={false} style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover', borderRadius: 'inherit', pointerEvents: 'none' }} />;
}

export function PocketDot({ st, size, fs, bg, color, radius = 999 }: { st: { initial: string; photoBg: string }; size: number; fs: number; bg: string; color: string; radius?: number }) {
  return (
    <span style={{ width: size, height: size, borderRadius: radius, backgroundColor: bg, position: 'relative', overflow: 'hidden', color, display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 700, fontSize: fs, flex: 'none' }}>{glyph(st.initial)}<Fill src={st.photoBg} /></span>
  );
}

/** Rounded pill used to pick a pocket or goal. */
export function PickChip({ st, on, hue, onClick, icon }: { st: { name: string; initial?: string; photoBg?: string }; on: boolean; hue: number; onClick: () => void; icon?: ReactNode }) {
  return (
    <button onClick={onClick} className={on ? 'glow' : undefined} style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '8px 14px 8px 8px', borderRadius: 999, border: '2px solid transparent', backgroundColor: on ? vivid(hue) : 'var(--surface)', color: on ? ink(hue) : TEXT, cursor: 'pointer', transition: 'background-color .15s ease, color .15s ease, border-color .15s ease, box-shadow .15s ease' }}>
      <span style={{ width: 24, height: 24, borderRadius: 999, backgroundColor: on ? glassOn(hue) : tint(hue), position: 'relative', overflow: 'hidden', color: ink(hue), display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 12, fontWeight: 700 }}>{icon ?? glyph(st.initial)}<Fill src={st.photoBg} /></span>
      <span style={{ fontSize: 15, fontWeight: 600 }}>{st.name}</span>
    </button>
  );
}

export function Segmented<K extends string>({ items, value, onPick, h = 38, mt = 14 }: { items: [K, string][]; value: K; onPick: (k: K) => void; h?: number; mt?: number }) {
  return (
    <div style={{ display: 'flex', gap: 2, marginTop: mt, background: 'var(--color-neutral-200)', borderRadius: 999, padding: 4 }}>
      {items.map(([k, label]) => (
        <button key={k} onClick={() => onPick(k)} style={{ flex: 1, minWidth: 'min-content', padding: '0 6px', height: h, borderRadius: 999, border: 0, background: value === k ? 'var(--surface)' : 'transparent', color: TEXT, fontSize: 'clamp(12px, 3.4vw, 13px)', fontWeight: 700, cursor: 'pointer', boxShadow: value === k ? 'var(--shadow-sm)' : 'none', transition: 'background-color .15s ease, color .15s ease, border-color .15s ease, box-shadow .15s ease' }}>{label}</button>
      ))}
    </div>
  );
}

export interface ExpView { key: string; initial: string; photoBg: string; tint: string; ink: string; note: string; meta: string; amtFmt: string; tagLine: string; amtColor?: string; /** Cashback taken off the price, shown under it. */ cbFmt?: string; /** Split with people: who owes you (or who you owe, `iOwe`), shown under the price. */ owedFmt?: string; iOwe?: boolean }
/** `noDay`: leave the date out of the row (the list already shows it above, as Home's Recent does). */
export function expView(d: Data, e: Expense, c: Ctx, stats?: Map<string, PocketStats>, noDay?: boolean): ExpView {
  const p = stats?.get(e.p) || pocketStats(d, e.p, c), a = d.accounts.find(x => x.id === e.a);
  const lentTo = expenseDebts(d, e.id).filter(x => x.acct === e.a), lent = lentTo.reduce((s, x) => s + x.amt, 0), owe = paidByFriend(d, e.id);
  return {
    key: e.id, initial: p ? p.initial : initialOf(e.note), photoBg: p ? p.photoBg : 'none', tint: tint(p ? p.hue : 0), ink: ink(p ? p.hue : 0), note: e.note,
    meta: [e.split ? `${catName(e)} (split)` : catName(e), p ? (tr(p.name) === tr(catName(e)) ? '' : p.name) : e.ruleId ? 'Scheduled' : 'No pocket', a && a.name, noDay ? '' : relDay(e.date, c.today), fxText(e.orig) || ''].filter(Boolean).join(' · '), amtFmt: '−' + fmt(e.amt + (e.cb || 0) + lent), cbFmt: e.cb ? '+ ' + fmt(e.cb) : undefined, owedFmt: owedLine(owe ? [owe] : lentTo) ?? undefined, iOwe: !!owe,
    tagLine: (e.tags || []).map(t => '#' + t).join('  ')
  };
}

export function ExpRow({ v, last, size = 40, onClick }: { v: ExpView; last: boolean; size?: number; onClick?: () => void }) {
  return (
    <div onClick={onClick} style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '12px 0', borderBottom: `1px solid ${last ? 'transparent' : LINE}`, cursor: onClick ? 'pointer' : 'default' }}>
      <PocketDot st={v} size={size} fs={size > 38 ? 15 : 14} bg={v.tint} color={v.ink} />
      <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column' }}>
        <span translate="no" style={{ fontSize: 15, fontWeight: 600 }}>{v.note}</span>
        <span style={{ fontSize: 12, color: 'var(--color-neutral-700)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{v.meta}</span>
        {v.tagLine && <span className="tagline" style={{ fontSize: 12, fontWeight: 600, color: 'var(--color-accent-700)' }}>{v.tagLine}</span>}
      </div>
      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', minWidth: 0, maxWidth: '60%' }}>
        <span style={{ fontSize: 15, fontWeight: 600, whiteSpace: 'nowrap', color: v.amtColor }}>{v.amtFmt}</span>
        {/* A long name can't push the price off the row: it ends in … (the expense names everyone). */}
        {v.owedFmt && <span style={{ fontSize: 12, fontWeight: 600, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', maxWidth: '100%', color: v.iOwe ? 'var(--color-accent-700)' : 'var(--money-in)' }}>{v.owedFmt}</span>}
        {v.cbFmt && <span aria-label={`Cashback ${v.cbFmt}`} style={{ fontSize: 12, fontWeight: 600, whiteSpace: 'nowrap', color: 'var(--money-in)' }}>{v.cbFmt}</span>}
      </div>
    </div>
  );
}

/** Square-ish tile with an account's photo or initial. */
export function AcctBadge({ photo, initial, size, radius, bg, color, fs, bank }: { photo?: string | null; initial: string; size: number; radius: number; bg: string; color: string; fs: number; /** Account name: a known bank's badge wears its colours. */ bank?: string }) {
  const look = bank && !photo ? bankLook(bank) : null;
  if (look) { bg = look.bg; color = look.fg; }
  return (
    <span style={{ width: size, height: size, borderRadius: radius, background: bg, color, display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 700, fontSize: fs, flex: 'none', overflow: 'hidden', position: 'relative' }}>
      {photo ? <Fill src={photo} /> : <span>{initial}</span>}
    </span>
  );
}

/**
 * Slider for one row's share of `total`, in whole percents. `max` caps the amount (what the other rows left free),
 * so the rows can never add up to more than the total. Calls `onChange` with the amount, not the percent.
 */
export function PctSlider({ amount, total, max = total, hue, label, onChange }: { amount: number; total: number; max?: number; hue: number; label: string; onChange: (amt: number) => void }) {
  const pct = total > 0 ? Math.round((amount / total) * 100) : 0;
  const pick = (v: number) => {
    const raw = v >= 100 ? total : (total * v) / 100;
    const amt = Math.max(0, Math.min(max, raw));
    onChange(Math.floor(amt * moneyScale()) / moneyScale());
  };
  return (
    <div style={{ flexBasis: '100%', display: 'flex', alignItems: 'center', gap: 10, padding: '0 0 2px 42px' }}>
      <input type="range" className="pct-range" min={0} max={100} step={1} value={pct} disabled={!(total > 0)} aria-label={label} aria-valuetext={`${pct}%`}
        onChange={e => pick(Number(e.target.value))} style={{ flex: 1, minWidth: 0, height: 28, margin: 0, cursor: 'pointer', ['--c' as string]: mid(hue), ['--p' as string]: `${pct}%` }} />
      <span style={{ width: 42, textAlign: 'right', fontSize: 13, fontWeight: 700, color: ink(hue), fontVariantNumeric: 'tabular-nums' }}>{pct}%</span>
    </div>
  );
}

/** iOS-style on/off switch. */
export function Toggle({ on, onChange, label }: { on: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <button role="switch" className="hit" aria-checked={on} aria-label={label} onClick={() => { haptic(); onChange(!on); }} style={{ width: 52, height: 32, borderRadius: 999, border: 0, padding: 3, background: on ? 'oklch(0.62 0.12 160)' : 'var(--color-neutral-300)', cursor: 'pointer', flex: 'none', transition: 'background .2s' }}>
      <span style={{ display: 'block', width: 26, height: 26, borderRadius: 999, background: 'var(--knob, var(--surface-solid))', boxShadow: 'var(--shadow-sm)', transform: on ? 'translateX(20px)' : 'none', transition: 'transform .2s' }} />
    </button>
  );
}

/** Logo (uploaded image) or first letter for a scheduled income, bill or subscription. */
export function BillBadge({ b, size = 40, radius = 14 }: { b: { name: string; hue: number; kind: string; photo?: string | null }; size?: number; radius?: number }) {
  const hue = b.kind === 'Income' ? 150 : b.hue;
  return (
    <div style={{ width: size, height: size, borderRadius: radius, backgroundColor: b.photo ? '#fff' : tint(hue), position: 'relative', overflow: 'hidden', boxShadow: b.photo ? 'inset 0 0 0 1px var(--color-neutral-200)' : 'none', color: ink(hue), display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 700, fontSize: size * 0.38, flex: 'none' }}>
      {b.photo ? <Fill src={b.photo} /> : initialOf(b.name)}
    </div>
  );
}

/** Grey rows with a soft light passing over them, in the shape of a list that is still on its way. */
export function Skeleton({ rows = 3 }: { rows?: number }) {
  return (
    <div role="status" aria-label="Loading" style={{ background: 'var(--surface)', borderRadius: 24, padding: 16, display: 'flex', flexDirection: 'column', gap: 14 }}>
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <span className="skel" style={{ width: 40, height: 40, borderRadius: 999, flex: 'none' }} />
          <span style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 7 }}>
            <span className="skel" style={{ width: `${70 - i * 12}%`, height: 12 }} />
            <span className="skel" style={{ width: `${45 - i * 6}%`, height: 10 }} />
          </span>
          <span className="skel" style={{ width: 64, height: 14 }} />
        </div>
      ))}
    </div>
  );
}

/** Text with a light passing through it, for "Saving…" and other short waits. Works on any text colour. */
export const Wait = ({ children }: { children: ReactNode }) => <span className="shimmer-text">{children}</span>;

/**
 * Cashback on an expense paid with a card that has it. `ask`: show the yes/no switch (cards with cashback on some
 * purchases, and every edit); without it the cashback just applies and the box only says how much.
 */
export function CashbackBox({ card, ask, on, onChange, price, cb }: { card: Account; ask: boolean; on: boolean; onChange: (v: boolean) => void; price: number; cb: number }) {
  const pct = plainNum(card.cashback?.pct ?? 0, 2);
  const result = on && cb > 0 && <span style={{ borderRadius: 14, padding: '10px 12px', background: 'color-mix(in srgb, var(--money-in) 14%, transparent)', fontSize: 13, lineHeight: 1.4 }}>{`You get ${fmt(cb)} back, so it counts as ${fmt(price - cb)}.`}</span>;
  return (
    <div style={{ marginTop: 10, background: 'var(--surface)', borderRadius: 20, padding: '12px 14px', display: 'flex', flexDirection: 'column', gap: 10 }}>
      {ask ? (
        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: 2 }}>
            <span style={{ fontSize: 15, fontWeight: 700 }}>Does this purchase have cashback?</span>
            <span style={{ fontSize: 12, color: 'var(--color-neutral-700)' }}>{card.cashback?.all ? `${card.name} gives ${pct}% back on every purchase` : `${card.name} gives ${pct}% back on some purchases`}</span>
          </div>
          <Toggle on={on} onChange={onChange} label="Does this purchase have cashback?" />
        </div>
      ) : <span style={{ fontSize: 15, fontWeight: 700 }}>{`Cashback ${pct}%`}</span>}
      {result}
    </div>
  );
}
