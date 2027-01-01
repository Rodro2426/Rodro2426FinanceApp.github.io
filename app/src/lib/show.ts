// The assistant answers with things to look at and to move, not paragraphs (POCKETS Plus): it writes short tagged lines
// ("BIG: $500.000 | a month") and the app draws them (ui/Shown.tsx). Few words to read, and few to pay for.
// What doesn't come out right is shown as plain text, so nothing it says is lost.
/** In a bar, `of` is a pocket's budget, and then `value` is what's left of it: below zero, it went over. */
export type Piece = { k: 'text'; text: string } | { k: 'big'; value: string; label: string; bad: boolean } | { k: 'bars'; list: { name: string; value: number; of?: number }[] } | { k: 'steps'; list: { at: string; name: string; value: string }[] }
  | { k: 'plan'; name: string; target: number; months: number; free?: number } | { k: 'grow'; start: number; each: number; rate: number; years: number } | { k: 'more'; text: string };

/** An amount however it's written: 1200000, $1.200.000, 1,200,000.50, 10%. With words in it ("3 millones") it's not one. */
export function amount(s = ''): number {
  const t = s.replace(/\b(COP|USD|EUR)\b|US\$|[$€£%\s]/g, '').replace('−', '-'); if (!/^-?\d[\d.,]*$/.test(t)) return NaN;
  const cents = /^(.*)[.,](\d{1,2})$/.exec(t); return cents ? Number(`${cents[1].replace(/[.,]/g, '')}.${cents[2]}`) : Number(t.replace(/[.,]/g, ''));
}

/** What it wrote, in pieces; and what can be asked next, for the buttons. */
export function pieces(text: string): { list: Piece[]; asks: string[] } {
  const list: Piece[] = [], asks: string[] = [], last = () => list[list.length - 1];
  for (const line of text.split(/\n+/).map(l => l.trim()).filter(Boolean)) {
    const m = /^(?:[-•*]\s+)?\**(BIG|BAR|LEFT|STEP|PLAN|GROW|MORE|ASK)(!?)\s*:\**\s*(.*)$/.exec(line), p = m?.[3].split('|').map(x => x.replace(/\*\*/g, '').trim()) ?? [], n = p.map(amount), at = last();
    if (!m) { if (at?.k === 'text') at.text += '\n' + line; else list.push({ k: 'text', text: line }); continue; }
    if (m[1] === 'ASK') { if (p[0]) asks.push(p[0]); }
    else if (m[1] === 'MORE') { if (at?.k === 'more') at.text += '\n' + m[3]; else if (m[3]) list.push({ k: 'more', text: m[3] }); }
    else if (m[1] === 'BIG' && p[0]) list.push({ k: 'big', value: p[0], label: p[1] ?? '', bad: !!m[2] });
    else if (p[0] && (m[1] === 'BAR' ? n[1] >= 0 : m[1] === 'LEFT' && isFinite(n[1]) && n[2] > 0)) { const b = { name: p[0], value: n[1], ...(m[1] === 'LEFT' ? { of: n[2] } : {}) }; if (at?.k === 'bars') at.list.push(b); else list.push({ k: 'bars', list: [b] }); }
    else if (m[1] === 'STEP' && (p[1] || p[0])) { const s = p[1] ? { at: p[0], name: p[1], value: p[2] ?? '' } : { at: '', name: p[0], value: '' }; if (at?.k === 'steps') at.list.push(s); else list.push({ k: 'steps', list: [s] }); }
    else if (m[1] === 'PLAN' && n[1] > 0 && n[2] >= 1) list.push({ k: 'plan', name: p[0], target: n[1], months: Math.round(n[2]), ...(isFinite(n[3]) ? { free: n[3] } : {}) });
    else if (m[1] === 'GROW' && n[0] >= 0 && n[1] >= 0 && n[2] >= 0 && n[3] > 0) list.push({ k: 'grow', start: n[0], each: n[1], rate: n[2], years: Math.max(1, Math.round(n[3])) });
    else list.push({ k: 'text', text: p.filter(Boolean).join(' · ') });
  }
  // The sliders carry their own number: the same one above would stay still while they move.
  const moves = list.some(x => x.k === 'plan' || x.k === 'grow');
  return { list: list.filter(x => (x.k !== 'text' || x.text) && !(moves && x.k === 'big' && /\d/.test(x.value))).sort((a, b) => Number(a.k === 'more') - Number(b.k === 'more')), asks: asks.slice(0, 3) };
}

/** While it's still writing: without the tagged line that isn't finished, which would show half a number. */
export const settled = (text: string) => text.replace(/(^|\n)[-•* ]*[A-Z]{1,5}(!?\s*:[^\n]*)?$/, '$1').trimEnd();
