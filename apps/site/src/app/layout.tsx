import type { Metadata, Viewport } from 'next';
import { Exo_2, Michroma } from 'next/font/google';
import type { ReactNode } from 'react';

import './globals.css';

const exo = Exo_2({ subsets: ['latin'], weight: ['400', '600', '700'], variable: '--font-exo' });
const michroma = Michroma({ subsets: ['latin'], weight: '400', variable: '--font-michroma' });

const title = 'RaioX Motor: seu carro fala, agora você entende';
const description =
  'Scanner Bluetooth e app grátis para Android. Veja em 3D onde está a falha do seu carro, com explicação em português simples.';

export const metadata: Metadata = {
  metadataBase: new URL(process.env.SITE_URL ?? 'http://localhost:3000'),
  title,
  description,
  openGraph: { title, description, locale: 'pt_BR', type: 'website', images: '/compartilhar.jpg' },
};
export const viewport: Viewport = { themeColor: '#0e1235' };

export default function Layout({ children }: { children: ReactNode }) {
  return (
    <html lang="pt-BR" className={`${exo.variable} ${michroma.variable}`}>
      <body>{children}</body>
    </html>
  );
}
