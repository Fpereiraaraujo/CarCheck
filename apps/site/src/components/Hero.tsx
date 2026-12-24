'use client';

import { useEffect, useRef } from 'react';

import { brl, SCANNER } from '@/lib/store';

import { Nav } from './Brand';

/**
 * Abertura: a linha da logo corta a tela. De um lado o carro com lataria, do outro em raio-x.
 * Ela segue o mouse e, com a rolagem, atravessa o carro inteiro até a tela virar raio-x.
 */
export function Hero() {
  const root = useRef<HTMLElement>(null);

  useEffect(() => {
    const el = root.current;
    if (!el) return;
    const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
    let pointer = 0.5;
    let x = still ? 0.5 : 1;
    let frame = 0;
    let last = 0;
    const draw = (now: number) => {
      const dt = Math.min(0.1, (now - (last || now)) / 1000);
      last = now;
      const { top, height } = el.getBoundingClientRect();
      // A linha termina de passar um pouco antes de a abertura sair da tela.
      const gone = Math.min(1, Math.max(0, -top / ((height - innerHeight) * 0.85)));
      const target = pointer * (1 - gone);
      x = still ? target : x + (target - x) * (1 - Math.exp(-dt * 5));
      if (Math.abs(target - x) < 0.0004) x = target;
      el.style.setProperty('--x', `${(x * 100).toFixed(2)}%`);
      if (x === target) frame = last = 0;
      else frame = requestAnimationFrame(draw);
    };
    const wake = () => {
      frame ||= requestAnimationFrame(draw);
    };
    const move = (e: PointerEvent) => {
      if (e.pointerType !== 'mouse' || still) return;
      pointer = Math.min(0.94, Math.max(0.06, e.clientX / innerWidth));
      wake();
    };
    const leave = () => {
      pointer = 0.5;
      wake();
    };
    wake();
    el.addEventListener('pointermove', move);
    el.addEventListener('pointerleave', leave);
    addEventListener('scroll', wake, { passive: true });
    addEventListener('resize', wake);
    return () => {
      cancelAnimationFrame(frame);
      el.removeEventListener('pointermove', move);
      el.removeEventListener('pointerleave', leave);
      removeEventListener('scroll', wake);
      removeEventListener('resize', wake);
    };
  }, []);

  return (
    <section className="hero" ref={root} aria-label="RaioX Motor">
      <div className="hero-pin">
        <div className="hero-side">
          <img
            src="/carro-lataria.webp"
            width={1800}
            height={732}
            fetchPriority="high"
            alt="Sedã prata cortado por uma linha: de um lado a lataria, do outro o motor e as peças em raio-x."
          />
        </div>
        <div className="hero-side hero-xray dark">
          <img src="/carro-raiox.webp" width={1800} height={732} fetchPriority="high" alt="" />
        </div>
        <i className="hero-line" />
        <Copy />
        <Copy copy />
      </div>
    </section>
  );
}

/** O texto existe duas vezes, uma para cada fundo; cada camada mostra só o seu lado da linha. */
function Copy({ copy = false }: { copy?: boolean }) {
  const tab = copy ? { tabIndex: -1 } : {};
  const Title = copy ? 'p' : 'h1';
  return (
    <div className={copy ? 'hero-copy hero-xray dark' : 'hero-copy'} aria-hidden={copy}>
      <Nav copy={copy} />
      <Title className="hero-title">
        <span>Seu carro,</span> <span>por dentro.</span>
      </Title>
      <p className="hero-text">O scanner que mostra a falha no carro, em 3D e em português.</p>
      <a {...tab} className="cta" href="#comprar">
        Comprar por {brl(SCANNER.priceCents)}
      </a>
    </div>
  );
}
