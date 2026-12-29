// Settings → Autofill, a full page: the names Pockets learned from your expenses, and your own. Make one by hand (a
// name and what it fills), edit any of them, pin a learned one so it always fills the same way, or forget it.
// Only what you make, pin or forget is saved (lib/autofill.ts); the rest comes from your expenses.
import { useState } from 'react';
import { useApp, setData, setUI, flash } from '../lib/store';
import { allStats, ctxOf, plural } from '../lib/derive';
import { learnedNames, nameKey, saveOwn, setForgot, setPinned, type Fill, type Learned } from '../lib/autofill';
import { TEXT, ink, tint } from '../lib/constants';
import { fillLine } from '../ui/Autofill';
import { isInnerBox } from '../lib/boxes';
import { CategoryPicker } from '../ui/CategoryPicker';
import { FieldLabel, PickChip, PrimaryBtn, textInput } from '../ui/bits';
import { SubPage } from './Reports';
import * as I from '../ui/icons';

const pill = { height: 34, padding: '0 12px', borderRadius: 999, border: 0, fontSize: 12.5, fontWeight: 700, cursor: 'pointer', flex: 'none' } as const;
const box: React.CSSProperties = { background: 'var(--surface)', borderRadius: 22, padding: '2px 14px' };
const heading: React.CSSProperties = { margin: '14px 4px 0', fontSize: 20, fontWeight: 700, letterSpacing: '-0.02em' };

export default function AutofillPage() {
  const { data: d } = useApp();
  const all = allStats(d, ctxOf(d)), names = learnedNames(d), forgot = d.settings.autofill?.forgot ?? [];
  // The form: new (null key) or editing one; closed when undefined.
  const [form, setForm] = useState<{ key: string | null; name: string; f: Fill } | undefined>();
  const blank = (): Fill => ({ p: '', a: d.accounts.find(a => !a.notMine)?.id ?? d.accounts[0]?.id ?? '', cat: '', sub: '', tags: [] });
  const own = names.filter(l => l.count === 0), learned = names.filter(l => l.count > 0);

  const row = (l: Learned, i: number) => (
    <div key={l.key} style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '10px 0', borderTop: i ? '1px solid var(--color-neutral-200)' : 0 }}>
      <button onClick={() => setForm({ key: l.key, name: l.name, f: { ...l.options[0] } })} aria-label={`Edit ${l.name}`} style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', alignItems: 'flex-start', border: 0, background: 'transparent', color: TEXT, padding: 0, cursor: 'pointer', textAlign: 'left', font: 'inherit' }}>
        <span style={{ fontSize: 15, fontWeight: 700 }}>{l.name}</span>
        <span style={{ maxWidth: '100%', fontSize: 12, color: 'var(--color-neutral-700)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{l.options.length > 1 ? `${l.options.length} ways` : fillLine(d, all, l.options[0])}</span>
        {l.count > 0 && <span style={{ fontSize: 12, color: 'var(--color-neutral-600)' }}>{plural(l.count, 'time')}</span>}
      </button>
      {l.count > 0
        ? <>
          <button onClick={() => setData(x => setPinned(x, l, !l.pinned))} aria-pressed={l.pinned} style={{ ...pill, background: l.pinned ? 'var(--brand)' : 'var(--brand-tint)', color: l.pinned ? '#fff' : 'var(--brand)' }}>{l.pinned ? 'Pinned' : 'Pin'}</button>
          <button onClick={() => setData(x => setForgot(x, l.key, true))} style={{ ...pill, background: 'var(--color-neutral-100)', color: 'var(--color-neutral-800)' }}>Forget</button>
        </>
        : <button onClick={() => setData(x => setPinned(x, l, false))} aria-label={`Delete ${l.name}`} style={{ ...pill, width: 34, padding: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'var(--color-neutral-100)', color: 'var(--color-neutral-700)' }}><I.Trash size={15} /></button>}
    </div>
  );

  return (
    <SubPage title="Autofill" back={() => setUI({ page: null, sheet: { name: 'appSettings' } })} backLabel="Back to settings">
      <span style={{ margin: '-4px 4px 4px', fontSize: 14, lineHeight: 1.45, color: 'var(--color-neutral-700)' }}>
        Type a name when you add an expense and Pockets fills the pocket, category and account. It learns from your expenses, and you can make your own here.
      </span>

      {form ? <Editor key={form.key ?? 'new'} start={form} taken={k => k !== form.key && names.some(l => l.key === k && l.count === 0)} onClose={() => setForm(undefined)} />
        : <button onClick={() => setForm({ key: null, name: '', f: blank() })} className="hv-acc600" style={{ height: 50, borderRadius: 999, border: 0, background: 'var(--action)', color: 'var(--action-ink)', fontSize: 16, fontWeight: 700, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8 }}>
          <I.Plus size={18} />New autofill
        </button>}

      {own.length > 0 && <><h2 style={heading}>Made by you</h2><div style={box}>{own.map(row)}</div></>}
      <h2 style={heading}>Learned from your expenses</h2>
      {learned.length ? <div style={box}>{learned.slice(0, 80).map(row)}</div>
        : <span style={{ background: 'var(--surface)', borderRadius: 20, padding: 16, fontSize: 14, color: 'var(--color-neutral-700)' }}>Nothing learned yet. Add a few expenses with a name and they'll show up here.</span>}

      {forgot.length > 0 && <>
        <h2 style={heading}>Forgotten</h2>
        <div style={box}>
          {forgot.map((k, i) => (
            <div key={k} style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '10px 0', borderTop: i ? '1px solid var(--color-neutral-200)' : 0 }}>
              <span style={{ flex: 1, fontSize: 15, fontWeight: 600, textTransform: 'capitalize' }}>{k}</span>
              <button onClick={() => setData(x => setForgot(x, k, false))} style={{ ...pill, background: 'var(--brand-tint)', color: 'var(--brand)' }}>Learn again</button>
            </div>
          ))}
        </div>
      </>}
    </SubPage>
  );
}

/** Make or edit one: a name, then what it fills (category, pocket, account, tags). Saving pins it. */
function Editor({ start, taken, onClose }: { start: { key: string | null; name: string; f: Fill }; taken: (key: string) => boolean; onClose: () => void }) {
  const { data: d } = useApp();
  const all = allStats(d, ctxOf(d));
  const [name, setName] = useState(start.name), [f, setF] = useState(start.f);
  const key = nameKey(name), clash = !!key && taken(key);
  const ok = !!key && !!f.cat && !clash;
  const save = () => { setData(x => saveOwn(x, name, f, start.key ?? undefined)); flash(`“${name.trim()}” will fill in on its own`); onClose(); };
  return (
    <div style={{ background: 'var(--surface)', borderRadius: 24, padding: 16, display: 'flex', flexDirection: 'column' }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
        <span style={{ fontSize: 17, fontWeight: 800 }}>{start.key ? 'Edit autofill' : 'New autofill'}</span>
        <button onClick={onClose} aria-label="Close" style={{ width: 36, height: 36, borderRadius: 999, border: 0, background: 'var(--color-neutral-100)', color: TEXT, display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer' }}><I.X size={16} /></button>
      </div>
      <FieldLabel m="12px 4px 6px">When the name is</FieldLabel>
      <input value={name} onChange={e => setName(e.target.value)} placeholder="e.g. Uber, Netflix, Lunch" aria-label="Name" autoFocus={!start.key} style={textInput} />
      {clash && <span style={{ margin: '6px 4px 0', fontSize: 12.5, color: 'var(--color-accent-800)' }}>You already made one with this name.</span>}
      <FieldLabel m="16px 4px 6px">Category</FieldLabel>
      <CategoryPicker value={[f.cat, f.sub]} onChange={([cat, sub]) => setF(x => ({ ...x, cat, sub }))} />
      <FieldLabel>Pocket</FieldLabel>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
        {all.filter(x => x.id === f.p || !d.pockets.find(y => y.id === x.id)?.off).map(x => <PickChip key={x.id} st={x} on={x.id === f.p} hue={x.hue} onClick={() => setF(y => ({ ...y, p: x.id }))} />)}
        <button onClick={() => setF(y => ({ ...y, p: '' }))} aria-pressed={f.p === ''} style={{ height: 44, padding: '0 14px', borderRadius: 999, border: f.p === '' ? `2px solid ${TEXT}` : '2px dashed var(--color-neutral-300)', background: f.p === '' ? TEXT : 'transparent', color: f.p === '' ? 'var(--on-text)' : TEXT, fontSize: 14, fontWeight: 700, cursor: 'pointer' }}>No pocket</button>
      </div>
      <FieldLabel>Paid with</FieldLabel>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
        {d.accounts.filter(x => !isInnerBox(d, x) || x.id === f.a).map(x => (
          <button key={x.id} onClick={() => setF(y => ({ ...y, a: x.id }))} aria-pressed={x.id === f.a} style={{ height: 44, padding: '0 14px', borderRadius: 14, border: `2px solid ${x.id === f.a ? ink(x.hue) : 'var(--color-neutral-200)'}`, background: x.id === f.a ? tint(x.hue) : 'transparent', color: x.id === f.a ? ink(x.hue) : TEXT, fontSize: 14, fontWeight: 700, cursor: 'pointer' }}>{x.name}</button>
        ))}
      </div>
      {d.tags.length > 0 && <>
        <FieldLabel>Tags</FieldLabel>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
          {d.tags.map(t => {
            const on = f.tags.includes(t);
            return <button key={t} className="chip1" onClick={() => setF(y => ({ ...y, tags: on ? y.tags.filter(z => z !== t) : [...y.tags, t] }))} aria-pressed={on} style={{ height: 36, padding: '0 12px', borderRadius: 999, border: 0, background: on ? 'var(--brand)' : 'var(--color-neutral-100)', color: on ? '#fff' : TEXT, fontSize: 13, fontWeight: 700, cursor: 'pointer' }}>#{t}</button>;
          })}
        </div>
      </>}
      <div style={{ marginTop: 18 }}><PrimaryBtn disabled={!ok} onClick={save}>{start.key ? 'Save changes' : 'Create autofill'}</PrimaryBtn></div>
      {!f.cat && <span style={{ margin: '8px 4px 0', fontSize: 12, color: 'var(--color-neutral-700)', textAlign: 'center' }}>Pick a category to save it.</span>}
    </div>
  );
}
