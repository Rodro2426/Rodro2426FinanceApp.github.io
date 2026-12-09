// The expense form's autofill pieces: names you've used before (under the name field), the "Autofilled · Undo" pill,
// and "Which one was it?" when a name was filed more than one way (lib/autofill.ts).
import type { Data } from '../lib/types';
import type { Learned, Option } from '../lib/autofill';
import { ink, tint, TEXT } from '../lib/constants';
import { plural } from '../lib/derive';
import { tr } from '../lib/i18n';
import { PocketDot } from './bits';
import * as I from './icons';

type St = { id: string; name: string; hue: number; initial: string; photoBg: string };

/** "Transport · pocket Transport · Nequi": what an option fills, in one line. */
export function fillLine(d: Data, all: St[], o: Option) {
  const p = all.find(x => x.id === o.p), a = d.accounts.find(x => x.id === o.a);
  // Each piece translated on its own: the joined line never matches a whole sentence.
  return [o.sub && o.sub !== 'General' ? `${tr(o.cat)} · ${tr(o.sub)}` : tr(o.cat), p ? p.name : tr('No pocket'), a?.name].filter(Boolean).join(' · ');
}

function Dot({ all, o }: { all: St[]; o: Option }) {
  const p = all.find(x => x.id === o.p);
  return p ? <PocketDot st={p} size={34} fs={15} bg={tint(p.hue)} color={ink(p.hue)} radius={11} />
    : <span style={{ width: 34, height: 34, borderRadius: 11, background: 'var(--color-neutral-100)', color: 'var(--color-neutral-600)', display: 'flex', alignItems: 'center', justifyContent: 'center', flex: 'none' }}><I.Wallet size={16} /></span>;
}

const card: React.CSSProperties = { background: 'var(--surface)', borderRadius: 18, overflow: 'hidden', marginTop: 6, boxShadow: '0 8px 24px rgba(20,20,60,.10)' };
const row: React.CSSProperties = { width: '100%', display: 'flex', alignItems: 'center', gap: 10, padding: '10px 12px', border: 0, background: 'transparent', color: TEXT, cursor: 'pointer', textAlign: 'left', font: 'inherit' };

/** Names you've used that start with what's typed. Mouse-down keeps the field focused on a computer; on iPhone a
 * prevented pointer-down cancels the tap, so the form instead waits a moment before hiding this list on blur. */
export function NameSuggestions({ d, all, items, onPick }: { d: Data; all: St[]; items: Learned[]; onPick: (l: Learned) => void }) {
  if (!items.length) return null;
  return (
    <div role="listbox" aria-label="Names you've used" style={card}>
      {items.map((l, i) => (
        <button key={l.key} role="option" aria-selected={false} onMouseDown={e => e.preventDefault()} onClick={() => onPick(l)} className="hv-n100"
          style={{ ...row, borderTop: i ? '1px solid var(--color-neutral-200)' : 0 }}>
          <Dot all={all} o={l.options[0]} />
          <span style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column' }}>
            <span style={{ fontSize: 15, fontWeight: 700 }}>{l.name}</span>
            <span style={{ fontSize: 12, color: 'var(--color-neutral-700)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{l.options.length > 1 ? `${l.options.length} ways` : fillLine(d, all, l.options[0])}</span>
          </span>
          <span style={{ fontSize: 11.5, fontWeight: 700, color: 'var(--color-neutral-700)', whiteSpace: 'nowrap' }}>{plural(l.count, 'time')}</span>
        </button>
      ))}
    </div>
  );
}

export function FilledPill({ name, onUndo }: { name: string; onUndo: () => void }) {
  return (
    <div role="status" style={{ alignSelf: 'flex-start', marginTop: 8, display: 'flex', alignItems: 'center', gap: 8, background: 'var(--color-text)', color: 'var(--on-text)', borderRadius: 999, height: 36, padding: '0 5px 0 14px', fontSize: 13, fontWeight: 700, maxWidth: '100%' }}>
      <I.Sparkle size={14} />
      <span style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{`Autofilled from “${name}”`}</span>
      <button onClick={onUndo} style={{ height: 28, flex: 'none', border: 0, borderRadius: 999, padding: '0 11px', background: 'rgba(127,127,127,.28)', color: 'inherit', font: 'inherit', fontSize: 12, fontWeight: 700, cursor: 'pointer' }}>Undo</button>
    </div>
  );
}

/** A name filed more than one way: pick which one this was. */
export function FillChoices({ d, all, l, onPick, onSkip }: { d: Data; all: St[]; l: Learned; onPick: (o: Option) => void; onSkip: () => void }) {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 6, marginTop: 10 }}>
      <span style={{ fontSize: 13, fontWeight: 700, color: 'var(--color-neutral-700)', padding: '0 4px' }}>Which one was it?</span>
      {l.options.slice(0, 3).map(o => (
        <button key={`${o.p}|${o.a}|${o.cat}|${o.sub}`} onClick={() => onPick(o)} className="hv-n100" style={{ ...row, background: 'var(--surface)', borderRadius: 16 }}>
          <Dot all={all} o={o} />
          <span style={{ flex: 1, minWidth: 0, fontSize: 13.5, fontWeight: 600, lineHeight: 1.3 }}>{fillLine(d, all, o)}</span>
          <span style={{ fontSize: 12, fontWeight: 800, color: 'var(--brand)', whiteSpace: 'nowrap' }}>{plural(o.count, 'time')}</span>
        </button>
      ))}
      <button onClick={onSkip} style={{ alignSelf: 'flex-start', border: 0, background: 'transparent', color: 'var(--color-neutral-700)', fontSize: 13, fontWeight: 600, padding: '4px', cursor: 'pointer', textDecoration: 'underline' }}>Something else, I'll pick</button>
    </div>
  );
}
