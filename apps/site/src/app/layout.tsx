import type { Metadata, Viewport } from 'next';
import { Exo_2, Michroma } from 'next/font/google';
import type { ReactNode } from 'react';

import { storeMode } from '@/lib/store';

import './globals.css';

const exo = Exo_2({ subsets: ['latin'], weight: ['400', '600', '700'], variable: '--font-exo' });
const michroma = Michroma({ subsets: ['latin'], weight: '400', variable: '--font-michroma' });

const title = 'RaioX Motor: seu carro, por dentro';
const description =
  'Scanner Bluetooth e app grátis para Android. Veja em 3D onde está a falha do seu carro, com explicação em português simples.';

// Sem SITE_URL, usa o endereço que a Vercel dá ao projeto.
const host = process.env.VERCEL_PROJECT_PRODUCTION_URL;
const site = process.env.SITE_URL ?? (host ? `https://${host}` : 'http://localhost:3000');

export const metadata: Metadata = {
  metadataBase: new URL(site),
  title,
  description,
  openGraph: { title, description, locale: 'pt_BR', type: 'website', images: '/compartilhar.jpg' },
  // Fora do Google enquanto a compra é demonstração ou teste.
  robots: { index: storeMode(process.env.STRIPE_SECRET_KEY) === 'live' },
};
export const viewport: Viewport = { themeColor: '#0a0d27' };

export default function Layout({ children }: { children: ReactNode }) {
  return (
    <html lang="pt-BR" className={`${exo.variable} ${michroma.variable}`}>
      <body>{children}</body>
    </html>
  );
}
