'use client';

import { useEffect, useRef } from 'react';

import { Nav } from './Brand';

/** Barra que aparece depois da abertura e segue a cor da seção que passa por baixo. */
export function TopBar() {
  const bar = useRef<HTMLElement>(null);
  useEffect(() => {
    const follow = () => {
      const el = bar.current;
      if (!el) return;
      const under = (selector: string) =>
        [...document.querySelectorAll(selector)].some((s) => {
          const r = s.getBoundingClientRect();
          return r.top <= 32 && r.bottom > 32;
        });
      el.toggleAttribute('data-away', under('.hero'));
      el.classList.toggle('dark', under('main .dark'));
    };
    follow();
    addEventListener('scroll', follow, { passive: true });
    addEventListener('resize', follow);
    return () => {
      removeEventListener('scroll', follow);
      removeEventListener('resize', follow);
    };
  }, []);
  return (
    <header ref={bar} className="topbar" data-away="">
      <Nav />
    </header>
  );
}
