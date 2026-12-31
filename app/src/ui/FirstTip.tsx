// "What's this for?": a small card the first time someone opens a tab or the new month plan. The short tour only
// covers Home, so each other place explains its purpose here, once. Seen tips are kept in settings.tipsSeen.
import { useEffect, useState } from 'react';
import { setData, useApp } from '../lib/store';
import { useDesk } from './Desk';

const TIPS: Record<string, { title: string; text: string; more?: string }> = {
  accounts: { title: 'Your accounts', text: 'Your banks, cash and cards with what they have now. Paying with a credit card doesn’t lower your bank until you pay the card. If a balance doesn’t match your bank, open the account and tap Adjust balance. Is a card someone else’s? Turn on This card isn’t mine.' },
  budget: { title: 'Your budget', text: 'Your monthly income and the pockets it fills. Tap a pocket to change its amount or how often it fills up.' },
  calendar: { title: 'What repeats every month', text: 'Your salary, bills and subscriptions. Each one can move the money by itself on its day, or only remind you so you log it yourself.', more: 'Tap a day to see what you spent and received that day.' },
  insights: { title: 'Where your money went', text: 'Your spending by category, pocket and #tag, and how this week compares to the last. Tap a category to see its expenses.' },
  social: { title: 'Friends & trips', text: 'Write down who owes whom, even without an account. With an account, share a trip: everyone adds what they paid and POCKETS says who pays whom.' },
  month: { title: 'A new month', text: 'Each month starts with a short plan: how last month went, this month’s income and your pockets. It takes a minute, and you can change anything later in Budget.' }
};

export default function FirstTip() {
  const { ui, data } = useApp();
  const desk = useDesk();
  const id = ui.monthChange ? 'month' : ui.tab;
  const busy = !!(ui.guide || ui.setup || ui.welcome || ui.install || ui.sheet || (ui.page && !ui.monthChange));
  const due = !busy && id in TIPS && !data.settings.simple && !data.settings.tipsSeen?.includes(id);
  // Wait for the tab to settle, so the card doesn't arrive in the middle of the slide.
  const [shown, setShown] = useState<string | null>(null);
  useEffect(() => {
    setShown(null);
    if (!due) return;
    const t = setTimeout(() => setShown(id), 450);
    return () => clearTimeout(t);
  }, [id, due]);
  if (!shown || shown !== id || !due) return null;
  const tip = TIPS[id];
  const seen = () => setData(x => ({ settings: { ...x.settings, tipsSeen: [...(x.settings.tipsSeen ?? []), id] } }));
  return (<>
    {/* Over the month plan the card covers its Next button, so it waits there until closed. */}
    {ui.monthChange && <div aria-hidden="true" style={{ position: 'fixed', inset: 0, zIndex: 87, background: 'rgba(8,8,8,.5)' }} />}
    <div className="setup first-tip" role="dialog" aria-label={tip.title}
      style={{ position: 'fixed', zIndex: 88, ...(desk ? { right: 24, bottom: 24, width: 340 } : { left: 14, right: 14, bottom: ui.monthChange ? 'calc(var(--tb) + 12px)' : 'calc(var(--tb) + 84px)' }),
        background: 'var(--su-row)', color: 'var(--su-ink)', borderRadius: 24, boxShadow: '0 0 0 1px var(--su-line), 0 20px 50px rgba(0,0,0,.35)', padding: '16px 18px 14px' }}>
      <div style={{ fontSize: 13, fontWeight: 700, color: 'var(--su-accent)' }}>What’s this for?</div>
      <div style={{ marginTop: 2, fontSize: 17, fontWeight: 800, letterSpacing: '-0.01em' }}>{tip.title}</div>
      <div style={{ marginTop: 6, fontSize: 15, lineHeight: 1.45, color: 'var(--su-soft)' }}>{tip.text}</div>
      {tip.more && <div style={{ marginTop: 8, fontSize: 15, lineHeight: 1.45, color: 'var(--su-soft)' }}>{tip.more}</div>}
      <div style={{ marginTop: 12, display: 'flex', justifyContent: 'flex-end' }}>
        <button onClick={seen} className="pr97" style={{ height: 36, padding: '0 18px', borderRadius: 14, border: 0, background: 'var(--su-accent)', color: 'var(--su-on-accent)', fontSize: 15, fontWeight: 700, cursor: 'pointer' }}>Got it</button>
      </div>
    </div>
  </>);
}
