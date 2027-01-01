// Profile → Settings → Apple Pay purchases, in the iPhone app: what it asks when you pay, and the button that hands
// Wallet's automation to Apple's Shortcuts (ios/Pockets/AddPurchase.swift). On the web it's QuickAddSheet.
import { flash, setData, useApp } from '../lib/store';
import { fmtRound } from '../lib/derive';
import { infoOf } from '../lib/currency';
import { phone, phoneFacts } from '../lib/native';
import { isPayAsked, paySteps, togglePayAsk, type PayAsk, type Step } from '../lib/shortcut';
import { askPeople } from '../ui/shortcutFeed';
import { FieldLabel, PrimaryBtn } from '../ui/bits';
import { useSocial } from '../ui/Friend';
import { SheetFrame } from './Sheet';
import { Exchange } from './ShortcutSheet';
import { CardLinks } from './QuickAddSheet';

/** Its name in Shortcuts: the file's. */
const NAME = 'POCKETS Apple Pay';

export function WalletSheet() {
  const { data: d } = useApp();
  useSocial();
  const steps = paySteps(d, askPeople()), on = steps.filter(s => isPayAsked(d, s.id)), off = steps.filter(s => !isPayAsked(d, s.id));
  const flip = (s: Step) => () => setData(x => togglePayAsk(x, s.id as PayAsk)), small = { margin: '8px 4px 0', fontSize: 12.5, lineHeight: 1.45, color: 'var(--color-neutral-700)' };
  const add = async () => { if (!await phone<boolean>('shortcut', { name: NAME, file: 'ApplePay' })) flash('It could not be opened. Try again.'); };
  return (
    <SheetFrame title="Apple Pay purchases">
      <div style={{ display: 'flex', flexDirection: 'column' }}>
        <span style={{ margin: '0 4px', fontSize: 14, lineHeight: 1.45, color: 'var(--color-neutral-700)' }}>You pay with your iPhone and the purchase writes itself down: the amount, the store and the card arrive on their own.</span>
        <FieldLabel>What it asks when you pay</FieldLabel>
        <div className="chat-log">
          <div className="chat-x"><span className="chat-a" translate="no"><span>{`Apple Pay · ${fmtRound(infoOf(d.settings.currency).quick[0])}`}</span></span><small>From the second time in a store, it fills itself in and asks nothing.</small></div>
          {on.map(s => <Exchange key={s.id} d={d} step={s} on toggle={flip(s)} />)}
          <span className="chat-q"><img src="./icon-180.png" alt="" /><b>Expense saved</b></span>
        </div>
        {off.length > 0 && <>
          <FieldLabel>Taken out · tap to put it back</FieldLabel>
          <div className="chat-log">{off.map(s => <Exchange key={s.id} d={d} step={s} on={false} toggle={flip(s)} />)}</div>
        </>}
        <CardLinks note="The first time you pay with a card it asks which account it is. Here you can change it." />
        {phoneFacts && <>
          <FieldLabel>Set it up once</FieldLabel>
          <PrimaryBtn onClick={add} fs={17}>1. Put it in Shortcuts</PrimaryBtn>
          <span style={small}>In Apple's window choose Shortcuts and then Add Shortcut.</span>
          <PrimaryBtn onClick={() => phone('shortcuts', { at: 'automations' })} fs={17}>2. Turn it on</PrimaryBtn>
          <span style={small}>Apple's list of automations opens: turn on the one with the Wallet icon.</span>
          <PrimaryBtn onClick={() => phone('shortcuts', { at: `run-shortcut?name=${encodeURIComponent(NAME)}` })} fs={17}>3. Try it</PrimaryBtn>
          <span style={small}>The first time Apple asks you to allow it. Better now than at the checkout.</span>
        </>}
        <span style={small}>Only Apple Pay in stores. Purchases in another currency, online or with the physical card go in by hand.</span>
        {d.settings.quickAdd?.key && <span style={small}>You still have the old Apple Pay Shortcut: delete its automation in Shortcuts so nothing is saved twice.</span>}
      </div>
    </SheetFrame>
  );
}
