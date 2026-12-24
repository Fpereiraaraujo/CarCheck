'use client';

import { useEffect, useRef } from 'react';

import { Nav } from './Brand';

/** Barra que aparece quando o começo da abertura já passou; dentro dela, fica sem fundo. */
export function TopBar({ open }: { open: boolean }) {
  const bar = useRef<HTMLElement>(null);
  useEffect(() => {
    const follow = () => {
      const el = bar.current;
      if (!el) return;
      const hero = document.querySelector('.hero')?.getBoundingClientRect();
      el.toggleAttribute('data-away', !!hero && -hero.top < innerHeight * 1.2);
      el.toggleAttribute('data-clear', !!hero && hero.bottom > 32);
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
      <Nav open={open} />
    </header>
  );
}
