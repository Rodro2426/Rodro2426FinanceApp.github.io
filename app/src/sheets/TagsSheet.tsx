// Edit your tags: rename one (every expense follows), or delete it and optionally move its expenses to another tag.
import { useState } from 'react';
import { useApp, setData, flash } from '../lib/store';
import { HUES, RED, TEXT, ink, tint } from '../lib/constants';
import { plural } from '../lib/derive';
import { cleanTag, deleteTag, renameTag, tagUses } from '../lib/tags';
import { haptic } from '../ui/haptic';
import { textInput } from '../ui/bits';
import * as I from '../ui/icons';
import { SheetFrame } from './Sheet';

const pill = { height: 34, padding: '0 12px', borderRadius: 999, border: 0, fontSize: 13, fontWeight: 700, cursor: 'pointer' } as const;
const iconBtn = { width: 36, height: 36, borderRadius: 999, border: 0, background: 'var(--color-neutral-100)', color: TEXT, display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', flex: 'none' } as const;

export function TagsSheet() {
  const { data: d } = useApp();
  const hue = (t: string) => HUES[Math.max(0, d.tags.indexOf(t)) % HUES.length];
  const [editing, setEditing] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [deleting, setDeleting] = useState<string | null>(null);

  const startEdit = (t: string) => { setDeleting(null); setEditing(t); setName(t); };
  const saveName = (t: string) => {
    const to = cleanTag(name);
    setEditing(null);
    if (!to || to === t) return;
    const merged = d.tags.includes(to);
    setData(x => renameTag(x, t, to));
    flash(merged ? `#${t} joined #${to}` : `#${t} is now #${to}`);
  };
  const remove = (t: string, into?: string) => {
    haptic();
    const n = tagUses(d, t);
    setData(x => deleteTag(x, t, into));
    setDeleting(null);
    flash(into ? `#${t} deleted · ${plural(n, 'expense')} moved to #${into}` : `#${t} deleted`);
  };

  return (
    <SheetFrame title="Tags">
      {d.tags.length === 0 && <span style={{ fontSize: 15, lineHeight: 1.45, color: 'var(--color-neutral-700)', padding: '4px 4px 12px' }}>No tags yet. Add one when you save an expense, and it shows up here.</span>}
      <div style={{ background: 'var(--surface)', borderRadius: 24, padding: '6px 14px', display: d.tags.length ? 'flex' : 'none', flexDirection: 'column' }}>
        {d.tags.map((t, i) => {
          const n = tagUses(d, t), others = d.tags.filter(x => x !== t);
          return (
            <div key={t} style={{ display: 'flex', flexDirection: 'column', gap: 10, padding: '10px 0', borderTop: i ? '1px solid var(--color-neutral-200)' : 0 }}>
              {editing === t ? (
                <form onSubmit={e => { e.preventDefault(); saveName(t); }} style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                  <input autoFocus value={name} onChange={e => setName(e.target.value)} aria-label={`New name for ${t}`} style={{ ...textInput, flex: 1, padding: '10px 14px', background: 'var(--color-neutral-100)' }} />
                  <button type="submit" disabled={!cleanTag(name)} style={{ ...pill, height: 40, background: 'var(--action)', color: 'var(--action-ink)' }}>Save</button>
                  <button type="button" onClick={() => setEditing(null)} aria-label="Cancel" style={iconBtn}><I.X size={16} /></button>
                </form>
              ) : (
                <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                  <button onClick={() => startEdit(t)} style={{ ...pill, background: tint(hue(t)), color: ink(hue(t)), maxWidth: '55%', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>#{t}</button>
                  <span style={{ flex: 1, fontSize: 13, color: 'var(--color-neutral-700)', whiteSpace: 'nowrap' }}>{plural(n, 'expense')}</span>
                  <button onClick={() => startEdit(t)} aria-label={`Rename ${t}`} style={iconBtn}><I.Pencil size={15} /></button>
                  <button onClick={() => { setEditing(null); setDeleting(deleting === t ? null : t); }} aria-label={`Delete ${t}`} style={{ ...iconBtn, color: RED }}><I.Trash size={16} /></button>
                </div>
              )}
              {deleting === t && (
                <div style={{ background: 'var(--color-neutral-100)', borderRadius: 14, padding: 12, display: 'flex', flexDirection: 'column', gap: 10 }}>
                  {n > 0 ? <>
                    <span style={{ fontSize: 13, lineHeight: 1.4 }}>{`#${t} is on ${plural(n, 'expense')}. Move them to another tag?`}</span>
                    {others.length > 0 && <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                      {others.map(o => <button key={o} className="chip1" onClick={() => remove(t, o)} style={{ ...pill, background: tint(hue(o)), color: ink(hue(o)) }}>#{o}</button>)}
                    </div>}
                    <button className="chip1" onClick={() => remove(t)} style={{ ...pill, height: 40, background: 'var(--surface)', color: RED }}>Delete without moving</button>
                  </> : <>
                    <span style={{ fontSize: 13, lineHeight: 1.4 }}>{`No expense uses #${t}.`}</span>
                    <button className="chip1" onClick={() => remove(t)} style={{ ...pill, height: 40, background: 'var(--surface)', color: RED }}>{`Delete #${t}`}</button>
                  </>}
                  <button onClick={() => setDeleting(null)} style={{ ...pill, background: 'transparent', color: TEXT }}>Cancel</button>
                </div>
              )}
            </div>
          );
        })}
      </div>
      {d.tags.length > 0 && <span style={{ fontSize: 12, lineHeight: 1.4, color: 'var(--color-neutral-600)', padding: '10px 4px 0' }}>Renaming a tag changes it on every expense. Giving it the name of another tag joins the two.</span>}
    </SheetFrame>
  );
}
