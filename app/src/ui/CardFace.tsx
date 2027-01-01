// A credit card as it appears on Accounts: the account's color, or a photo of the real card's design.
import type { ReactNode } from 'react';
import { ink, isCustomColor, lively, vivid } from '../lib/constants';
import type { Account } from '../lib/types';
import { fmtAcct, initialOf, pctOf } from '../lib/derive';
import { AcctBadge } from './bits';
import { CARD_RATIO } from './Cropper';

export interface CardLook { name: string; hue: number; photo?: string | null; cardImg?: string | null; cardText?: 'light' | 'dark'; bal: number; limit?: number; due?: string; notMine?: boolean; fx?: Account['fx'] }

/**
 * Colors for text, the small glass chips and the Pay button, on a plain color or on a card photo. The button is the
 * text colour filled, with the card's colour as its text, so it reads on any card (a white chip on a black custom
 * card used to hide its white text).
 */
export function cardInk(a: CardLook) {
  if (!a.cardImg) {
    const k = ink(a.hue);
    // A custom colour can be anything from black to white: a grey see-through chip works on all of them.
    return { k, glass: isCustomColor(a.hue) ? 'rgba(128,128,128,.28)' : 'var(--glass)', shadow: 'none', btnBg: k, btnInk: vivid(a.hue) };
  }
  const light = (a.cardText ?? 'light') === 'light';
  return light
    ? { k: '#ffffff', glass: 'rgba(255,255,255,.22)', shadow: '0 1px 3px rgba(0,0,0,.45)', btnBg: '#ffffff', btnInk: '#141414' }
    : { k: '#141414', glass: 'rgba(255,255,255,.6)', shadow: '0 1px 2px rgba(255,255,255,.5)', btnBg: '#141414', btnInk: '#ffffff' };
}

export function CardFace({ a, onClick, action }: { a: CardLook; onClick?: () => void; action?: ReactNode }) {
  const { k, glass, shadow } = cardInk(a), lim = a.limit || 0;
  const light = (a.cardText ?? 'light') === 'light';
  // A soft shade at the top and bottom keeps the numbers readable on any card design.
  const scrim = light
    ? 'linear-gradient(180deg, rgba(0,0,0,.38) 0%, rgba(0,0,0,.08) 38%, rgba(0,0,0,.12) 60%, rgba(0,0,0,.55) 100%)'
    : 'linear-gradient(180deg, rgba(255,255,255,.45) 0%, rgba(255,255,255,.1) 38%, rgba(255,255,255,.15) 60%, rgba(255,255,255,.6) 100%)';
  return (
    <div onClick={onClick} className={`${onClick ? 'pr98' : ''}${a.cardImg ? '' : ' glow'}`}
      style={{ background: a.cardImg ? `${scrim}, url(${a.cardImg}) center / cover no-repeat` : undefined, ...(a.cardImg ? {} : lively(a.hue)), borderRadius: 18, boxShadow: a.cardImg ? 'inset 0 0 0 1px rgba(128,128,128,.34)' : undefined, padding: 20, display: 'flex', flexDirection: 'column', gap: 4, cursor: onClick ? 'pointer' : 'default', transition: 'transform .15s', textShadow: shadow, ...(a.cardImg ? { aspectRatio: String(CARD_RATIO), justifyContent: 'space-between', boxShadow: '0 10px 26px rgba(0,0,0,.18)' } : {}) }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10 }}>
        <span style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0, fontSize: 15, fontWeight: 700, color: k }}>
          {!a.cardImg && <AcctBadge photo={a.photo} initial={initialOf(a.name)} size={34} radius={12} bg={glass} color={k} fs={14} />}
          <span style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{a.name}</span>
        </span>
        <span style={{ fontSize: 12, fontWeight: 600, color: k, background: glass, padding: '5px 10px', borderRadius: 999, whiteSpace: 'nowrap', backdropFilter: a.cardImg ? 'blur(8px)' : undefined, WebkitBackdropFilter: a.cardImg ? 'blur(8px)' : undefined }}>Due {a.due || '—'}</span>
      </div>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
        <span style={{ marginTop: a.cardImg ? 0 : 10, fontSize: 13, color: k }}>{a.notMine ? 'Balance owed · not yours' : 'Balance owed'}</span>
        <span style={{ fontSize: 28, fontWeight: 700, letterSpacing: '-0.03em', color: k, lineHeight: 1.1 }}>{fmtAcct(a as Account)}</span>
        <div style={{ marginTop: 8, height: 10, borderRadius: 999, background: glass, overflow: 'hidden' }}>
          <div className="bar-fill" style={{ height: 10, borderRadius: 999, width: '100%', clipPath: `inset(0 calc(100% - ${pctOf(a.bal, lim)}) 0 0 round 999px)`, background: k }} />
        </div>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 8, gap: 10 }}>
          <span style={{ fontSize: 12, color: k }}>{Math.round(lim ? a.bal / lim * 100 : 0)}% of {fmtAcct(a as Account, lim)} used</span>
          {action}
        </div>
      </div>
    </div>
  );
}
