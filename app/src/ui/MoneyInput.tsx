import type { CSSProperties } from 'react';
import { curSymbol, symbolIn } from '../lib/derive';
import { AmountField, padText } from './AmountPad';

/**
 * A money box: it shows the amount with thousands separators, and tapping it opens the amount keypad (ui/AmountPad.tsx),
 * so the number before stays in sight until Done. `value` and `onChange` use a plain number string ("10000000").
 */
export function MoneyInput({ value, onChange, placeholder = '0', style, autoFocus, ariaLabel, code }: {
  value: string; onChange: (v: string) => void; placeholder?: string; style?: CSSProperties; autoFocus?: boolean; ariaLabel?: string; /** A currency other than the app's. */ code?: string;
}) {
  return (
    <AmountField value={value} onChange={onChange} title={ariaLabel ?? 'Amount'} ariaLabel={ariaLabel ?? 'Amount'} code={code} symbol={code ? symbolIn(code) : curSymbol()} autoOpen={autoFocus}
      style={{ textAlign: 'left', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', ...style }}>
      {value ? padText(value, code) : <span style={{ color: 'var(--color-neutral-500)' }}>{placeholder}</span>}
    </AmountField>
  );
}
