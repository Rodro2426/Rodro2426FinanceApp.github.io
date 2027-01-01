// POCKETS Plus: what the assistant does for you, with your own numbers. Opened from your profile and from the chat.
// No price here: it's being tried, and this repo is public (docs/plus.md).
import { useEffect, useState } from 'react';
import { weekStory } from '../lib/ask';
import { findings } from '../lib/checkup';
import { ctxAt, todayISO } from '../lib/dates';
import { tr } from '../lib/i18n';
import { agentOk, setAgentOk } from '../lib/agent';
import { AGENT } from '../lib/brain';
import { filesOk, setFilesOk } from '../lib/scan';
import { phone, phoneFacts } from '../lib/native';
import { leavePage, setData, setUI, useApp } from '../lib/store';
import { Alive } from '../ui/AskBubble';
import { Answered } from '../ui/AskChat';
import { Toggle } from '../ui/bits';
import { haptic } from '../ui/haptic';
import * as I from '../ui/icons';
import { SubPage } from './Reports';

const PLANS: [string, string, string][] = [['Move to my own place', 'What it takes each month and by when', 'I want to move to my own place'], ['Save for a trip', 'A date, an amount and the steps', 'I want to save for a trip'], ['Buy something big', 'See if it fits before you pay', 'I want to buy something big']];

export default function PlusPage() {
  const { data: d } = useApp(), today = todayISO(), simple = !!d.settings.simple;
  const [ai, setAi] = useState(phoneFacts?.ai), [may, setMay] = useState(agentOk), [files, setFiles] = useState(filesOk);
  useEffect(() => { if (phoneFacts?.ai) phone<typeof ai>('aiState').then(setAi).catch(() => {}); }, []);
  const week = weekStory(d, today), odd = simple ? [] : findings(d, ctxAt(today));
  const ask = (q = '') => { haptic(); setUI({ ask: q }); };
  return (
    <SubPage title="POCKETS Plus" back={leavePage} backLabel="Back" top={<div className="px-top">
      <h2>Say it and it's written down</h2>
      <p>Tell it what you bought, in your own words. It sorts everything and you only check it.</p>
      <button className="px-talk" onClick={() => ask('mic')}><Alive /><span><I.Mic size={22} sw={2.1} /><b>Talk to POCKETS</b></span></button>
    </div>}>
      <button className="px-card row" onClick={() => ask()}><span className="t"><b>Ask about your money</b><small>What's left, where it goes, what you can afford</small></span><I.Chevron size={18} /></button>
      {!simple && <button className="px-card row" onClick={() => setUI({ page: 'checkup' })}><span className="t"><b>{odd.length ? (odd.length === 1 ? '1 thing needs a look' : `${odd.length} things need a look`) : 'Nothing odd in your accounts'}</b><small>{odd.length ? 'Double charges, late bills, an extra zero' : 'I check for double charges, late bills and extra zeros'}</small></span><I.Chevron size={18} /></button>}
      <div className="px-card">
        <Answered a={{ ...week, ids: undefined }} />
      </div>
      <h3 className="px-h">Plans, step by step</h3>
      <div className="px-card list">{PLANS.map(([t, s, q]) => <button key={t} className="row" onClick={() => ask(tr(q))}><span className="t"><b>{t}</b><small>{s}</small></span><I.Chevron size={18} /></button>)}</div>
      <h3 className="px-h">Good to know</h3>
      <div className="px-card list">
        {AGENT ? <div className="row"><I.Shield size={20} /><span className="t"><b>Think with Claude</b><small>Your question and the numbers it needs are sent to Anthropic. Your voice and your friends' names never leave.</small></span><Toggle on={may === 'yes'} onChange={v => { setAgentOk(v ? 'yes' : 'no'); setMay(agentOk()); }} label="Think with Claude" /></div>
          : <div className="row"><I.Shield size={20} /><span className="t"><b>It stays on your iPhone</b><small>Your questions and your voice are never sent anywhere.</small></span></div>}
        {AGENT && <div className="row"><I.Receipt size={20} /><span className="t"><b>Read receipts and statements</b><small>The photo or the file is sent to Anthropic only to read it, and POCKETS doesn't keep it.</small></span><Toggle on={files} onChange={v => { setFilesOk(v); setFiles(v); }} label="Read receipts and statements" /></div>}
        {ai !== 'ready' && <div className="row"><I.Bulb size={20} /><span className="t"><b>{ai === 'off' ? 'Turn on Apple Intelligence' : ai === 'wait' ? 'The AI is still downloading' : 'It works with less here'}</b><small>{ai === 'off' ? 'In your iPhone Settings. Without it I still answer the basics.' : ai === 'wait' ? 'Meanwhile I answer the basics.' : "This device doesn't have Apple's AI, so I only answer the basics."}</small></span></div>}
        <div className="row"><I.Sparkle size={20} /><span className="t"><b>Being tried</b><small>Nothing is charged for now.</small></span></div>
        <div className="row"><span className="t"><b>Ask me button</b><small>The blue bubble over the tabs</small></span><Toggle on={!d.settings.plusOff} onChange={v => setData(x => ({ settings: { ...x.settings, plusOff: v ? undefined : true } }))} label="Ask me button" /></div>
      </div>
    </SubPage>
  );
}
