// The cobalt band at the top of a tab (phone): behind the title and the first block(s), joined to the iPhone status bar.
// Put it first inside a screen whose root has className="has-band"; the title row must come right after it.
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useApp } from '../lib/store';
import { holdTopBand } from '../lib/bg';
import { useDesk } from './Desk';

export function ScreenBand({ take = 1 }: { take?: number }) {
  const { ui } = useApp();
  const desk = useDesk();
  const me = useRef<HTMLDivElement>(null);
  const [h, setH] = useState(0);
  useLayoutEffect(() => {
    const root = me.current?.parentElement; if (!root || desk) return;
    const measure = () => {
      const kids = [...root.children] as HTMLElement[], head = kids[2]; if (!head) return;
      // Blocks pages keep their blocks in one grid; other pages list them straight after the title.
      const rest = kids.slice(3), list = rest[0]?.classList.contains('blocks-grid') ? [...rest[0].children] : rest;
      const last = list[Math.min(take, list.length) - 1];
      // Room under the band's edge, so the next block never starts on the band.
      const next = list[take] as HTMLElement | undefined ?? (list === rest ? undefined : rest[1]);
      if (next && next.style.marginTop !== '14px') next.style.marginTop = '14px';
      setH(Math.round((last ? last.getBoundingClientRect().bottom : head.getBoundingClientRect().bottom) + 16 - root.getBoundingClientRect().top));
    };
    measure();
    const ro = new ResizeObserver(measure); ro.observe(root);
    return () => ro.disconnect();
  }, [desk, take]);
  useEffect(() => (desk || ui.page ? undefined : holdTopBand()), [desk, ui.page]);
  return <>
    <div ref={me} aria-hidden="true" className="sb-under" style={{ top: Math.max(0, h - 40) }} />
    <div aria-hidden="true" className="sb-band" style={{ height: `calc(${h}px + var(--top) + 600px)` }} />
  </>;
}
