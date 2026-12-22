// Behind Insights' percentages (lib/shares.ts): what makes up one group in a month, and choosing which categories are needs.
import { useState } from 'react';
import { LINE, TEXT } from '../lib/constants';
import { ctxOf, fmt, plural } from '../lib/derive';
import { PART_NAME, isNeed, setNeed, sharesOf, type Part, type ShareItem } from '../lib/shares';
import { openSheet, setData, useApp } from '../lib/store';
import { tr } from '../lib/i18n';
import { partColor, softColor } from '../ui/Percents';
import * as I from '../ui/icons';
import { SheetFrame } from './Sheet';

const note = { margin: '0 4px', fontSize: 14, lineHeight: 1.45, color: 'var(--color-neutral-700)' } as const;
const card = { background: 'var(--surface)', borderRadius: 24, padding: '3px 16px' } as const;

export function ShareSheet({ part, month }: { part: Part; month: string }) {
  const { data: d } = useApp();
  const s = sharesOf(d, ctxOf(d), month);
  if (!s) return null;
  const x = s[part], mine = s.items.filter(i => i.part === part).sort((a, b) => b.amt - a.amt);
  const group = (title: string, kind: ShareItem['kind']) => {
    const xs = mine.filter(i => i.kind === kind);
    return xs.length > 0 && <div>
      <div style={{ display: 'flex', alignItems: 'center', gap: 9, fontSize: 14, fontWeight: 700, padding: '18px 6px 8px' }}>
        <span style={{ width: 12, height: 12, borderRadius: 4, background: kind === 'left' ? softColor(part) : partColor(part) }} />
        <span style={{ flex: 1 }}>{title}</span><span>{fmt(xs.reduce((a, i) => a + i.amt, 0))}</span>
      </div>
      <div style={card}>
        {xs.map((i, k) => <div key={k} style={{ display: 'flex', alignItems: 'center', gap: 10, minHeight: 50, padding: '6px 0', fontSize: 15, borderBottom: k < xs.length - 1 ? `1px solid ${LINE}` : 0 }}>
          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={{ fontWeight: 600, overflow: 'hidden', textOverflow: 'ellipsis' }}>{i.name}</div>
            {(i.note || i.n) && <div style={{ fontSize: 12, color: 'var(--color-neutral-700)' }}>{i.note ?? plural(i.n!, 'expense')}</div>}
          </div>
          <span style={{ fontWeight: 700, whiteSpace: 'nowrap' }}>{fmt(i.amt)}</span>
        </div>)}
      </div>
    </div>;
  };
  return (
    <SheetFrame title={PART_NAME[part]}>
      <div style={{ display: 'flex', flexDirection: 'column' }}>
        <span style={note}>{x.left > 0 ? `${x.pct}% by the end of the month: ${fmt(x.now)} so far and ${fmt(x.left)} to go.` : `${x.pct}% of your income: ${fmt(x.now)}.`}</span>
        {part === 'save' ? group(s.closed ? 'What you kept' : 'Put away this month', 'var') : <>
          {group('Fixed, already paid', 'fixed')}
          {group('Variable, already spent', 'var')}
          {group('Still to spend', 'left')}
        </>}
        {!mine.length && <span style={{ ...note, marginTop: 14 }}>{part === 'save' ? 'Money you put in goals, boxes, CDTs, funds or stocks shows here.' : 'Nothing here this month.'}</span>}
        {part !== 'save' && <button onClick={() => openSheet({ name: 'needs' })} style={{ alignSelf: 'center', minHeight: 48, marginTop: 8, padding: '0 16px', border: 0, background: 'transparent', color: 'var(--brand)', fontSize: 15, fontWeight: 700, cursor: 'pointer' }}>Change what's a need</button>}
      </div>
    </SheetFrame>
  );
}

function Seg({ need, name, onChange }: { need: boolean; name: string; onChange: (v: boolean) => void }) {
  return (
    <div role="group" aria-label={name} style={{ display: 'flex', flex: 'none', background: 'var(--color-neutral-200)', borderRadius: 999, padding: 3 }}>
      {([[true, 'Need'], [false, 'Want']] as const).map(([v, t]) => (
        <button key={t} aria-pressed={need === v} onClick={() => onChange(v)} style={{ minHeight: 38, padding: '0 11px', borderRadius: 999, border: 0, background: need === v ? 'var(--action)' : 'transparent', color: need === v ? 'var(--action-ink)' : 'var(--color-neutral-700)', fontSize: 12.5, fontWeight: 700, cursor: 'pointer' }}>{t}</button>
      ))}
    </div>
  );
}

export function NeedsSheet() {
  const { data: d } = useApp();
  const [open, setOpen] = useState<string | null>(null);
  return (
    <SheetFrame title="What's a need for you?">
      <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
        <span style={note}>What you couldn't stop paying, even if the amount changes every month. Tap a folder to choose inside it.</span>
        <div style={card}>
          {d.cats.map((k, i) => {
            const need = isNeed(d, k.name), odd = k.subs.filter(s => isNeed(d, k.name, s) !== need), on = open === k.name;
            return <div key={k.name} style={{ borderBottom: i < d.cats.length - 1 ? `1px solid ${LINE}` : 0, padding: '8px 0' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <button disabled={!k.subs.length} aria-expanded={k.subs.length ? on : undefined} onClick={() => setOpen(on ? null : k.name)} style={{ flex: 1, minWidth: 0, minHeight: 44, display: 'flex', alignItems: 'center', gap: 8, padding: 0, border: 0, background: 'transparent', color: TEXT, font: 'inherit', textAlign: 'left', cursor: k.subs.length ? 'pointer' : 'default' }}>
                  <span style={{ minWidth: 0 }}>
                    <span style={{ display: 'block', fontSize: 15, fontWeight: 600 }}>{k.name}</span>
                    {odd.length > 0 && <span style={{ display: 'block', fontSize: 12, color: 'var(--color-neutral-700)' }}>{`Except ${odd.map(s => tr(s)).join(', ')}`}</span>}
                  </span>
                  {k.subs.length > 0 && <span style={{ display: 'flex', transform: on ? 'rotate(90deg)' : 'none' }}><I.Chevron size={13} color="var(--color-neutral-500)" /></span>}
                </button>
                <Seg need={need} name={k.name} onChange={v => setData(x => setNeed(x, k.name, '', v))} />
              </div>
              {on && k.subs.map(s => <div key={s} style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '6px 0 0 14px' }}>
                <span style={{ flex: 1, minWidth: 0, fontSize: 14 }}>{s}</span>
                <Seg need={isNeed(d, k.name, s)} name={s} onChange={v => setData(x => setNeed(x, k.name, s, v))} />
              </div>)}
            </div>;
          })}
        </div>
        <span style={note}>Your scheduled bills always count as needs. Subscriptions go by their category.</span>
      </div>
    </SheetFrame>
  );
}
