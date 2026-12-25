'use client';

import { useEffect, useRef, useState } from 'react';

import { photosOnly } from '@/lib/load3d';

/** Scanner girando, com o desenho parado enquanto o 3D não chega ou se o aparelho não tiver WebGL. */
export function ScannerView() {
  const host = useRef<HTMLDivElement>(null);
  const [show, setShow] = useState<'nothing' | 'photo' | '3d'>('nothing');

  useEffect(() => {
    const el = host.current;
    if (!el) return;
    let scanner: import('@/lib/scanner3d').Scanner | null = null;
    let asked = false;
    let gone = false;
    let visible = false;
    // Só carrega quando chega perto da tela, e para quando sai.
    const near = new IntersectionObserver(
      (seen) => {
        visible = !!seen.at(-1)?.isIntersecting;
        scanner?.pause(!visible);
        if (!visible || asked) return;
        asked = true;
        setShow('photo');
        if (photosOnly()) return;
        import('@/lib/scanner3d')
          .then(({ createScanner }) => {
            if (gone) return;
            scanner = createScanner(el);
            scanner.pause(!visible);
            setShow('3d');
          })
          .catch(() => undefined);
      },
      { rootMargin: '150px' },
    );
    near.observe(el);
    return () => {
      gone = true;
      near.disconnect();
      scanner?.dispose();
    };
  }, []);

  return (
    <div
      ref={host}
      role="img"
      aria-label="Scanner RaioX Motor em 3D, um aparelho pequeno que encaixa na tomada de diagnóstico. Arraste para girar."
      className="scanner-view relative mx-auto my-6 aspect-[1.2] w-full max-w-130"
      style={show === 'photo' ? { backgroundImage: 'url(/scanner.webp)' } : undefined}
    />
  );
}
