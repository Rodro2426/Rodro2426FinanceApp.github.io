// One purchase split across categories (Add expense → Split into categories): the whole purchase with every part, the
// folder and pocket each one went to. Tapping a part edits it; "Join into one" turns it back into a single expense.
import { useState } from 'react';
import { useApp, setData, openSheet, flash } from '../lib/store';
import { LINE, RED, TEXT, ink, mid, tint } from '../lib/constants';
import { catOf, fmt, initialOf } from '../lib/derive';
import { shortDate } from '../lib/dates';
import { joinSplit, splitParts } from '../lib/categories';
import { catLabel } from '../lib/folders';
import { FolderIcon, catHue } from '../ui/CategoryPicker';
import { SheetFrame, useSheetClose } from './Sheet';
import * as I from '../ui/icons';

export function SplitBuySheet({ id }: { id: string }) {
  const { data: d } = useApp();
  const close = useSheetClose();
  const [confirm, setConfirm] = useState(false);
  const parts = splitParts(d, id);
  if (!parts.length) return <SheetFrame title="Split purchase"><span style={{ padding: 20, fontSize: 15, color: 'var(--color-neutral-700)' }}>This purchase isn't split anymore.</span></SheetFrame>;
  const first = parts[0], price = parts.reduce((a, e) => a + e.amt + (e.cb ?? 0), 0), paid = parts.reduce((a, e) => a + e.amt, 0);
  const acct = d.accounts.find(a => a.id === first.a)?.name;
  const pocketOf = (pid: string) => d.pockets.find(p => p.id === pid);
  const join = () => {
    if (!confirm) { setConfirm(true); return; }
    setData(x => joinSplit(x, id) ?? {});
    close(); flash('Joined into one expense');
  };
  return (
    <SheetFrame title="Split purchase">
      <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        <div style={{ background: 'var(--surface)', borderRadius: 22, padding: 16, display: 'flex', flexDirection: 'column', gap: 6 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 10 }}>
            <span translate="no" style={{ fontSize: 17, fontWeight: 700, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{first.note}</span>
            <span style={{ fontSize: 13, color: 'var(--color-neutral-700)', whiteSpace: 'nowrap' }}>{[shortDate(first.date), acct].filter(Boolean).join(' · ')}</span>
          </div>
          <span style={{ fontSize: 34, fontWeight: 800, letterSpacing: '-0.03em' }}>{fmt(price)}</span>
          {paid !== price && <span style={{ fontSize: 13, color: 'var(--color-neutral-700)' }}>{`${fmt(paid)} after cashback`}</span>}
          <div aria-hidden="true" style={{ display: 'flex', height: 12, borderRadius: 999, overflow: 'hidden', gap: 2, marginTop: 6 }}>
            {parts.map(e => <span key={e.id} style={{ flex: e.amt, background: mid(catHue(catOf(e)[0])) }} />)}
          </div>
        </div>
        <span style={{ margin: '4px 4px -4px', fontSize: 12, fontWeight: 700, letterSpacing: '0.04em', textTransform: 'uppercase', color: 'var(--color-neutral-600)' }}>{`${parts.length} parts`}</span>
        <div style={{ background: 'var(--surface)', borderRadius: 22, padding: '2px 16px' }}>
          {parts.map((e, i) => {
            const [f, s] = catOf(e), p = pocketOf(e.p);
            return (
              <button key={e.id} onClick={() => openSheet({ name: 'txn', kind: 'expense', id: e.id })} style={{ width: '100%', display: 'flex', alignItems: 'center', gap: 10, padding: '12px 0', border: 0, borderTop: i ? `1px solid ${LINE}` : 0, background: 'transparent', color: TEXT, textAlign: 'left', cursor: 'pointer', font: 'inherit' }}>
                <FolderIcon hue={catHue(f)} letter={initialOf(f)} size={32} />
                <span style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: 3 }}>
                  <span style={{ fontSize: 15, fontWeight: 600, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{s ? <><span>{f}</span><span>{' › '}</span><span>{s}</span></> : catLabel([f, s])}</span>
                  <span style={{ alignSelf: 'flex-start', fontSize: 11.5, fontWeight: 700, padding: '2px 8px', borderRadius: 999, background: p ? tint(p.hue) : 'var(--color-neutral-100)', color: p ? ink(p.hue) : 'var(--color-neutral-700)' }}>{p ? p.name : 'No pocket'}</span>
                </span>
                <span style={{ fontSize: 15, fontWeight: 700, whiteSpace: 'nowrap' }}>{fmt(e.amt)}</span>
                <I.Chevron size={14} color="var(--color-neutral-500)" />
              </button>
            );
          })}
        </div>
        <span style={{ margin: '0 6px', fontSize: 12, lineHeight: 1.4, color: 'var(--color-neutral-700)' }}>Tap a part to change its category, pocket or amount. Each folder only counts its own part.</span>
        <button onClick={join} style={{ alignSelf: 'flex-start', height: 40, padding: '0 16px', borderRadius: 999, border: 0, background: confirm ? 'var(--color-accent-100)' : 'var(--color-neutral-100)', color: confirm ? RED : TEXT, fontSize: 14, fontWeight: 700, cursor: 'pointer' }}>{confirm ? 'Tap again to join into one' : 'Join into one'}</button>
      </div>
    </SheetFrame>
  );
}
