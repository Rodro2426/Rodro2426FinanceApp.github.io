import { Component, type ReactNode } from 'react';
import { setUI } from '../lib/store';

/** If a page breaks while drawing, mainly the ones showing what friends wrote, it shows a message and a way back. */
export class PageSafety extends Component<{ children: ReactNode }, { broke: boolean }> {
  state = { broke: false };
  static getDerivedStateFromError() { return { broke: true }; }
  componentDidCatch(e: unknown) { console.error('Page failed', e); }
  render() {
    if (!this.state.broke) return this.props.children;
    return <div role="alert" style={{ position: 'absolute', inset: 0, zIndex: 40, background: 'var(--bg, var(--color-neutral-100))', padding: 'calc(var(--top) + 20px) 22px', display: 'flex', flexDirection: 'column', gap: 14 }}>
      <span style={{ fontSize: 20, fontWeight: 800 }}>Something went wrong</span>
      <span style={{ fontSize: 15, lineHeight: 1.45, color: 'var(--color-neutral-700)' }}>This screen couldn't open. Your data is safe.</span>
      <button onClick={() => { setUI({ page: null }); this.setState({ broke: false }); }} style={{ alignSelf: 'flex-start', height: 44, padding: '0 18px', borderRadius: 999, border: 0, background: 'var(--action)', color: 'var(--action-ink)', fontSize: 15, fontWeight: 700, cursor: 'pointer' }}>Go back</button>
    </div>;
  }
}
