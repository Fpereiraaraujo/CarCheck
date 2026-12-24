import type { Metadata } from 'next';

import { Nav } from '@/components/Brand';
import { Footer } from '@/components/Footer';
import { currentMode } from '@/lib/store';

export const metadata: Metadata = { title: 'Página não encontrada | RaioX Motor' };

export default function NotFound() {
  return (
    <>
      <header>
        <Nav open={currentMode() !== 'closed'} />
      </header>
      <main className="wrap flex min-h-[70svh] flex-col items-start justify-center gap-6 py-16">
        <h1 className="text-5xl leading-none font-semibold tracking-tight text-balance md:text-7xl">
          Esta página não existe.
        </h1>
        <p className="max-w-prose text-lg">
          O endereço pode ter mudado ou ter sido digitado errado.
        </p>
        <a className="cta" href="/#topo">
          Voltar ao início
        </a>
      </main>
      <Footer />
    </>
  );
}
