// "Edit layout" on Home opens this: what's on your Home (move, remove) and a catalog of boxes to add, each with a live preview.
import { useApp, setUI, flash } from '../lib/store';
import { arrange, saveLayout } from '../ui/Blocks';
import { BOX_GROUPS, BOX_IDS, HOME_BASE, HOME_BOXES, IconTile } from '../ui/HomeBoxes';
import { SubPage } from './Reports';
import * as I from '../ui/icons';

const ALL = [...HOME_BASE.map(b => b.id), ...BOX_IDS];
const info = (id: string) => HOME_BOXES.find(b => b.id === id) ?? HOME_BASE.find(b => b.id === id)!;
const round: React.CSSProperties = { width: 38, height: 38, borderRadius: 999, border: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', padding: 0, flex: 'none', background: 'var(--color-neutral-100)', color: 'var(--color-text)' };

export default function HomeCatalog() {
  const { data: d } = useApp();
  const saved = d.settings.layouts?.home;
  const { shown, hidden } = arrange(ALL, saved, BOX_IDS);
  const put = (s: string[], h: string[]) => saveLayout('home', { order: [...s, ...h], hidden: h });
  const move = (id: string, by: number) => { const i = shown.indexOf(id), r = shown.filter(x => x !== id); r.splice(Math.max(0, Math.min(r.length, i + by)), 0, id); put(r, hidden); };
  const add = (id: string) => { put([...shown, id], hidden.filter(x => x !== id)); flash(`${info(id).name} added to Home`); };
  const remove = (id: string) => put(shown.filter(x => x !== id), [id, ...hidden]);
  // The catalog keeps its own order and groups, whatever was added or removed.
  const groups = BOX_GROUPS.map(([g, title]) => ({ title, ids: ALL.filter(id => hidden.includes(id) && info(id).group === g) })).filter(x => x.ids.length);
  return (
    <SubPage title="Your Home" back={() => setUI({ page: null })} backLabel="Back to Home">
      <span style={{ margin: '-4px 4px 4px', fontSize: 14, lineHeight: 1.45, color: 'var(--color-neutral-700)' }}>Choose what you see on Home. Add boxes from the catalog, and move or remove the ones you have.</span>

      <h2 style={heading}>On your Home</h2>
      <div style={{ background: 'var(--surface)', borderRadius: 24, padding: '4px 10px 4px 14px' }}>
        {shown.map((id, i) => {
          const b = info(id);
          return (
            <div key={id} style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '9px 0', borderBottom: i === shown.length - 1 ? 0 : '1px solid var(--color-neutral-200)' }}>
              <IconTile code={b.icon} size={32} />
              <span style={{ flex: 1, minWidth: 0, fontSize: 15, fontWeight: 600, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{b.name}</span>
              <button onClick={() => move(id, -1)} disabled={i === 0} aria-label={`Move ${b.name} up`} style={{ ...round, opacity: i === 0 ? 0.35 : 1 }}><Arrow up /></button>
              <button onClick={() => move(id, 1)} disabled={i === shown.length - 1} aria-label={`Move ${b.name} down`} style={{ ...round, opacity: i === shown.length - 1 ? 0.35 : 1 }}><Arrow /></button>
              <button onClick={() => remove(id)} aria-label={`Remove ${b.name}`} style={{ ...round, background: 'var(--color-accent-100)', color: 'var(--color-accent-800)' }}>
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" aria-hidden="true"><path d="M5 12h14" /></svg>
              </button>
            </div>
          );
        })}
        {!shown.length && <div style={{ padding: '12px 0', fontSize: 14, color: 'var(--color-neutral-700)' }}>Nothing yet. Add something from the catalog.</div>}
      </div>

      {groups.map(gr => <section key={gr.title} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        <h2 style={{ ...heading, marginTop: 18 }}>{gr.title}</h2>
        <div className="catalog-grid" style={{ rowGap: 26 }}>
          {gr.ids.map(id => {
            const b = info(id), Box = HOME_BOXES.find(x => x.id === id)?.C;
            return (
              <article key={id} aria-label={b.name} style={{ display: 'flex', flexDirection: 'column', gap: 10, minWidth: 0 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '0 2px' }}>
                  <IconTile code={b.icon} size={42} />
                  <span style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: 1 }}>
                    <span style={{ fontSize: 16, fontWeight: 700, letterSpacing: '-0.01em' }}>{b.name}</span>
                    <span style={{ fontSize: 12.5, lineHeight: 1.35, color: 'var(--color-neutral-700)' }}>{b.desc}</span>
                  </span>
                  <button onClick={() => add(id)} className="hv-acc600" style={{ height: 40, padding: '0 15px', borderRadius: 999, border: 0, background: 'var(--action)', color: 'var(--action-ink)', fontSize: 15, fontWeight: 700, cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 6, flex: 'none' }}>
                    <I.Plus size={14} />Add
                  </button>
                </div>
                {/* The box exactly as it shows on Home, with your own numbers; taps are off so nothing opens from here. */}
                {Box && <div inert className="box-preview" style={{ pointerEvents: 'none', display: 'flex', flexDirection: 'column', gap: 10 }}><Box /></div>}
              </article>
            );
          })}
        </div>
      </section>)}

      {saved && <button onClick={() => saveLayout('home', undefined)} style={{ alignSelf: 'center', height: 44, padding: '0 16px', border: 0, background: 'transparent', color: 'var(--color-neutral-700)', fontSize: 15, fontWeight: 600, textDecoration: 'underline', cursor: 'pointer' }}>Reset to the default layout</button>}
    </SubPage>
  );
}

const heading: React.CSSProperties = { margin: 0, padding: '4px 4px 0', fontSize: 20, fontWeight: 700, letterSpacing: '-0.02em' };
const Arrow = ({ up }: { up?: boolean }) => <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={up ? 'm6 15 6-6 6 6' : 'm6 9 6 6 6-6'} /></svg>;
