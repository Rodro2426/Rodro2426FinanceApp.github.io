// Profile → Settings → "Add expense" shortcut: the questions as a chat with POCKETS. Tapping one takes it out or puts
// it back, and the button goes on to ShortcutAddSheet: where it is in Apple's app, in pictures (ios/Pockets/AddExpense.swift asks).
import { openSheet, setData, useApp } from '../lib/store';
import { fmtRound, initialOf } from '../lib/derive';
import { infoOf } from '../lib/currency';
import { phone, phoneFacts } from '../lib/native';
import { allSteps, isAsked, toggleQuestion, type Choice, type Question, type Step } from '../lib/shortcut';
import { getLang, tr } from '../lib/i18n';
import { askPeople, sendShortcut } from '../ui/shortcutFeed';
import { catIconOf } from '../ui/CategoryPicker';
import { glyph } from '../ui/PocketIcons';
import { FieldLabel, Fill, PrimaryBtn } from '../ui/bits';
import { useSocial } from '../ui/Friend';
import { haptic } from '../ui/haptic';
import * as I from '../ui/icons';
import type { Data } from '../lib/types';
import { SheetFrame } from './Sheet';

/** What it does when it doesn't ask. A name you've used before brings its own category, pocket and account. */
const WITHOUT: Record<Question, string> = {
  amount: '', name: "It takes the category's name", cat: 'It stays without a category', pocket: "It doesn't touch a pocket", friend: "It's all yours", payer: 'You paid it',
  acct: 'It uses the last one you paid with', date: "It's from today", tags: 'It goes without tags'
};

function Mark({ d, of: [kind, id] }: { d: Data; of: NonNullable<Choice['of']> }) {
  const p = kind === 'pocket' ? d.pockets.find(x => x.id === id) : undefined, a = kind === 'acct' ? d.accounts.find(x => x.id === id) : undefined;
  return <span className="mk">{p?.photo ? <Fill src={p.photo} /> : a ? initialOf(a.name) : glyph(p ? p.emoji || initialOf(p.name) : catIconOf(id))}</span>;
}

/** An answer to show in the chat: the first real one, past "none". A new name: a known one asks almost nothing more. */
const sample = (step: Step): Choice | undefined => { const o = step.options ?? []; return step.id === 'name' ? { id: '', name: tr('Something new') } : o[step.id === 'tags' ? 1 : 0] ?? o[0]; };

export function Exchange({ d, step, on, toggle, hint }: { d: Data; step: Step; on: boolean; toggle?: () => void; hint?: string }) {
  const q = step.id as Question, a = sample(step);
  const body = <>
    <span className="chat-q"><img src="./icon-180.png" alt="" /><b translate="no">{step.ask}</b>
      {toggle && <span className="chat-do" aria-hidden="true">{on ? <svg width="14" height="14" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="3.4" strokeLinecap="round"><path d="M5 12h14" /></svg> : <I.Plus size={14} sw={3.4} />}</span>}
    </span>
    {on ? <span className="chat-a" translate="no">{a?.of && a.of[0] !== 'none' && <Mark d={d} of={a.of} />}<span>{q === 'amount' ? fmtRound(infoOf(d.settings.currency).quick[1]) : a?.name}</span></span>
      : <small>{WITHOUT[q]}</small>}
    {on && hint && <small>{hint}</small>}
  </>;
  if (!toggle) return <div className="chat-x">{body}</div>;
  return (
    <button type="button" className="chat-x pr97" data-off={!on || undefined} aria-pressed={on} aria-label={tr(on ? `Stop asking: ${step.ask}` : `Ask again: ${step.ask}`)} onClick={() => { haptic(); toggle(); }}>{body}</button>
  );
}

export function ShortcutSheet() {
  const { data: d } = useApp();
  useSocial(); // friends arrive a moment later
  const steps = allSteps(d, askPeople()), on = steps.filter(s => isAsked(d, s.id)), off = steps.filter(s => !isAsked(d, s.id));
  const flip = (s: Step) => (s.id === 'amount' ? undefined : () => setData(x => toggleQuestion(x, s.id as Question)));
  return (
    <SheetFrame title="Shortcut to add expenses">
      <div style={{ display: 'flex', flexDirection: 'column' }}>
        <span style={{ margin: '0 4px', fontSize: 14, lineHeight: 1.45, color: 'var(--color-neutral-700)' }}>It asks you this, one by one, without opening POCKETS. Tap a question to take it out.</span>
        <FieldLabel>What it asks</FieldLabel>
        <div className="chat-log">
          {on.map(s => <Exchange key={s.id} d={d} step={s} on toggle={flip(s)} hint={s.id === 'name' ? "If you've bought it before, it fills in the rest and only asks what you paid with." : undefined} />)}
          <span className="chat-q"><img src="./icon-180.png" alt="" /><b>Expense saved</b></span>
        </div>
        {off.length > 0 && <>
          <FieldLabel>Taken out · tap to put it back</FieldLabel>
          <div className="chat-log">{off.map(s => <Exchange key={s.id} d={d} step={s} on={false} toggle={flip(s)} />)}</div>
        </>}
        {phoneFacts && <>
          <PrimaryBtn onClick={() => { sendShortcut(); haptic('success'); openSheet({ name: 'shortcutAdd' }); }} fs={17}>Update the shortcut</PrimaryBtn>
          <span style={{ margin: '8px 4px 0', fontSize: 12.5, lineHeight: 1.45, color: 'var(--color-neutral-700)' }}>You add it to Shortcuts only once. After that, what you change here applies on its own.</span>
        </>}
      </div>
    </SheetFrame>
  );
}

/** What to do in Apple's Shortcuts, with a picture of each step (public/shortcut, taken there) and a ring on where to tap: x, y, width and height in % of the picture. */
const steps = (es: boolean): { n: number; say: string; ring: [number, number, number, number] }[] => [
  { n: 1, say: 'Tap Edit, at the top', ring: es ? [74.5, 13, 21.5, 74] : [78.4, 13, 17.6, 74] },
  { n: 2, say: 'Search for POCKETS and tap Add expense', ring: [4, 76.7, 92, 21.5] },
  { n: 3, say: 'Tap the arrow and it’s saved', ring: [4.2, 6.3, 12.6, 35.5] }
];

export function ShortcutAddSheet() {
  const lang = getLang() === 'es' ? 'es' : 'en';
  return (
    <SheetFrame title="Add it to Shortcuts">
      <div style={{ display: 'flex', flexDirection: 'column' }}>
        <span style={{ margin: '0 4px 14px', fontSize: 14, lineHeight: 1.45, color: 'var(--color-neutral-700)' }}>Your questions are up to date. If you already added it, there's nothing else to do.</span>
        <ol className="sc-steps">
          {steps(lang === 'es').map(({ n, say, ring: [x, y, w, h] }) => <li key={n}>
            <b><i aria-hidden="true">{n}</i><span>{say}</span></b>
            <span className="sc-shot"><img src={`./shortcut/${lang}${n}.webp`} alt="" /><em style={{ left: `${x}%`, top: `${y}%`, width: `${w}%`, height: `${h}%` }} /></span>
          </li>)}
        </ol>
        <PrimaryBtn onClick={() => { if (phoneFacts) phone('shortcuts', { at: 'create-shortcut' }); }} fs={17}>Open Shortcuts</PrimaryBtn>
      </div>
    </SheetFrame>
  );
}
