'use client';

import { useEffect, useRef } from 'react';

import { photosOnly } from '@/lib/load3d';
import { brl, SCANNER } from '@/lib/store';

import { Nav } from './Brand';

const between = (p: number, from: number, to: number) =>
  Math.min(1, Math.max(0, (p - from) / (to - from)));
const ease = (t: number) => t * t * (3 - 2 * t);

/**
 * Abertura: a linha da logo corta a tela, de um lado a lataria, do outro o raio-x. Com a rolagem ela
 * atravessa o carro, a câmera entra no motor e a linha volta traduzindo o código para português.
 * `--x` é onde a linha está. Sem WebGL, as fotos fazem o mesmo caminho.
 */
export function Hero({ open }: { open: boolean }) {
  const root = useRef<HTMLElement>(null);
  const film = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = root.current;
    const host = film.current;
    if (!el || !host) return;
    const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
    let dive: import('@/lib/dive3d').Dive | null = null;
    let gone = false;
    let pointer = 0.5;
    let handle = still ? 0.5 : 1;
    let p = -1;
    let frame = 0;
    let last = 0;

    const draw = (now: number) => {
      const dt = last ? Math.min(0.1, (now - last) / 1000) : 0.016;
      last = now;
      const { top, height } = el.getBoundingClientRect();
      let goal = Math.min(1, Math.max(0, -top / (height - innerHeight)));
      // Sem movimento: só o começo, o código e a tradução.
      if (still) goal = goal < 0.2 ? 0 : goal < 0.4 ? 0.3 : goal < 0.68 ? 0.6 : 1;
      p = p < 0 || still ? goal : p + (goal - p) * (1 - Math.exp(-dt * 10));
      handle += (pointer - handle) * (1 - Math.exp(-dt * 5));
      if (Math.abs(goal - p) < 0.0002) p = goal;
      if (Math.abs(pointer - handle) < 0.0004 || still) handle = pointer;

      const sweep = between(p, 0.66, 0.86);
      const x = sweep > 0 ? sweep * 1.01 : handle * (1 - ease(between(p, 0.02, 0.2)));
      const set = (name: string, value: number) => el.style.setProperty(name, value.toFixed(4));
      el.style.setProperty('--x', `${(x * 100).toFixed(2)}%`);
      set('--intro', 1 - between(p, 0.03, 0.13));
      set('--ask', ease(between(p, 0.2, 0.26)) * (1 - ease(between(p, 0.38, 0.45))));
      set('--decode', ease(between(p, 0.52, 0.6)));
      set('--dive', between(p, 0.16, 0.56));
      el.toggleAttribute('data-inside', p > 0.3);
      el.toggleAttribute('data-lit', sweep > 0.92);
      dive?.set({ dive: between(p, 0.16, 0.56), lit: sweep * 1.01 });
      if (p === goal && handle === pointer) frame = last = 0;
      else frame = requestAnimationFrame(draw);
    };
    const wake = () => {
      frame ||= requestAnimationFrame(draw);
    };
    const move = (e: PointerEvent) => {
      if (still) return;
      pointer = Math.min(0.94, Math.max(0.06, e.clientX / innerWidth));
      wake();
    };
    const leave = () => {
      pointer = 0.5;
      wake();
    };
    wake();

    const onScreen = new IntersectionObserver((seen) => dive?.pause(!seen.at(-1)?.isIntersecting), {
      rootMargin: '-2px',
    });
    // O 3D entra por cima da foto, quando o resto da página já apareceu.
    const start = () =>
      void import('@/lib/dive3d')
        .then(async ({ createDive }) => {
          if (gone) return;
          const tag = el.querySelector<HTMLElement>('.fault-tag');
          const made = await createDive(host, {
            still,
            onFrame: ({ x, y }) => tag?.style.setProperty('translate', `${x}px ${y}px`),
            onLost: () => {
              el.removeAttribute('data-live');
              dive?.dispose();
              dive = null;
            },
          });
          if (gone) return made.dispose();
          dive = made;
          el.setAttribute('data-live', '');
          p = -1;
          wake();
          onScreen.observe(el);
        })
        .catch(() => undefined);
    if (photosOnly()) gone = true;
    else if (document.readyState === 'complete') start();
    else addEventListener('load', start, { once: true });

    el.addEventListener('pointermove', move);
    el.addEventListener('pointerleave', leave);
    addEventListener('scroll', wake, { passive: true });
    addEventListener('resize', wake);
    return () => {
      gone = true;
      cancelAnimationFrame(frame);
      onScreen.disconnect();
      dive?.dispose();
      removeEventListener('load', start);
      el.removeEventListener('pointermove', move);
      el.removeEventListener('pointerleave', leave);
      removeEventListener('scroll', wake);
      removeEventListener('resize', wake);
    };
  }, []);

  return (
    <section className="hero" ref={root} aria-label="RaioX Motor">
      <div className="hero-pin">
        <Photo
          name="carro-lataria"
          alt="Sedã grafite em um estúdio escuro, cortado por uma linha: de um lado a lataria, do outro o motor e as peças em raio-x."
        />
        <div className="hero-film" ref={film}>
          <Photo name="carro-raiox" alt="" />
          <Photo name="motor-raiox" alt="" className="hero-engine" />
        </div>
        <i className="hero-line" />
        <span className="fault-tag" aria-hidden>
          <b>Cilindro 1</b>
        </span>

        <div className="hero-copy">
          <Nav open={open} />
          <h1 className="hero-title">
            <span>Seu carro,</span> <span>por dentro.</span>
          </h1>
          <div className="hero-foot">
            <p>O scanner que mostra a falha no carro, em 3D e em português.</p>
            <a className="cta" href="#comprar">
              {open ? 'Comprar' : 'Em breve'} por {brl(SCANNER.priceCents)}
            </a>
          </div>
        </div>

        <p className="hero-ask">Acendeu a luz da injeção?</p>

        <div className="decode">
          <div className="decode-side decode-raw">
            <p className="decode-who">Scanner genérico</p>
            <p className="decode-code">P0301</p>
            <p className="decode-more" lang="en">
              Cylinder 1 Misfire Detected
            </p>
          </div>
          <div className="decode-side decode-clear">
            <p className="decode-who">RaioX Motor</p>
            <h2 className="decode-code">O cilindro 1 está falhando.</h2>
            <p className="decode-more">Vale começar pela vela e pela bobina dele.</p>
          </div>
          <p className="decode-note">Exemplo com dados simulados.</p>
        </div>
      </div>
    </section>
  );
}

function Photo({ name, alt, className = '' }: { name: string; alt: string; className?: string }) {
  const first = name !== 'motor-raiox';
  return (
    <picture className={`hero-photo ${className}`}>
      <source media="(orientation: portrait)" srcSet={`/${name}-alto.webp`} />
      <img
        src={`/${name}.webp`}
        width={2400}
        height={1350}
        alt={alt}
        {...(first ? { fetchPriority: 'high' as const } : { loading: 'lazy' as const })}
      />
    </picture>
  );
}
