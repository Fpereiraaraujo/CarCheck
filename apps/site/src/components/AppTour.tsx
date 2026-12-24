'use client';

import { useEffect, useRef, useState } from 'react';

const STEPS = [
  {
    src: '/tela-raiox.webp',
    title: 'Mostra onde está a falha',
    text: 'O carro em 3D destaca a parte que o código aponta.',
  },
  {
    src: '/tela-falha.webp',
    title: 'Explica em português',
    text: 'O que significa, o que costuma causar e o que fazer.',
  },
  {
    src: '/tela-ao-vivo.webp',
    title: 'Lê o motor em tempo real',
    text: 'Rotação, temperatura e bateria, direto do carro.',
  },
  {
    src: '/tela-manutencao.webp',
    title: 'Lembra da revisão',
    text: 'Óleo, filtros, velas e gastos em um lugar só.',
  },
];

/** Um celular só, preso na tela: com a rolagem, a linha do raio-x desce e troca a tela do app. */
export function AppTour() {
  const root = useRef<HTMLDivElement>(null);
  const [step, setStep] = useState(0);

  useEffect(() => {
    const el = root.current;
    if (!el) return;
    const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const screens = [...el.querySelectorAll<HTMLElement>('.tour-screen img')];
    const line = el.querySelector<HTMLElement>('.tour-line');
    let frame = 0;
    const draw = () => {
      frame = 0;
      const { top, height } = el.getBoundingClientRect();
      const at = Math.min(1, Math.max(0, -top / (height - innerHeight))) * STEPS.length;
      let scan = 1;
      let now = 0;
      screens.forEach((screen, i) => {
        if (!i) return;
        const part = Math.min(1, Math.max(0, (at - i + 0.25) / 0.5));
        const shown = still ? Math.round(part) : part;
        screen.style.clipPath = `inset(0 0 ${((1 - shown) * 100).toFixed(2)}% 0)`;
        if (shown > 0 && shown < 1) scan = shown;
        if (shown > 0.5) now = i;
      });
      if (line) {
        line.style.top = `${(scan * 100).toFixed(2)}%`;
        line.style.opacity = scan < 1 ? '1' : '0';
      }
      setStep(now);
    };
    const wake = () => {
      frame ||= requestAnimationFrame(draw);
    };
    wake();
    addEventListener('scroll', wake, { passive: true });
    addEventListener('resize', wake);
    return () => {
      cancelAnimationFrame(frame);
      removeEventListener('scroll', wake);
      removeEventListener('resize', wake);
    };
  }, []);

  return (
    <div className="tour" ref={root} style={{ height: `${STEPS.length * 85 + 40}svh` }}>
      <div className="tour-pin">
        <ol className="tour-text">
          {STEPS.map((s, i) => (
            <li key={s.src} data-on={i === step}>
              <h3 className="title">{s.title}</h3>
              <p className="lead">{s.text}</p>
            </li>
          ))}
        </ol>
        <div className="tour-phone" role="img" aria-label="Telas do app com dados de exemplo.">
          <div className="tour-screen">
            {STEPS.map((s) => (
              <img key={s.src} src={s.src} alt="" width={780} height={1690} loading="lazy" />
            ))}
            <i className="tour-line" />
          </div>
        </div>
        <p className="tour-note">Telas do app com dados de exemplo.</p>
      </div>
    </div>
  );
}
