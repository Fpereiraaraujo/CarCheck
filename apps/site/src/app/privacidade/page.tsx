import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import type { Metadata } from 'next';

import { Footer } from '@/components/Footer';
import { Nav } from '@/components/Brand';
import { ORDER_DATA, pending } from '@/lib/legal';
import { currentMode, SETTINGS } from '@/lib/store';

export const metadata: Metadata = {
  title: 'Privacidade | RaioX Motor',
  description: 'O que o aplicativo e o site do RaioX Motor fazem com os seus dados.',
};
export const dynamic = 'force-static';

/** O texto do app tem uma fonte só, a mesma que vai para a Google Play. */
function appPolicy(): string {
  const file = join(process.cwd(), '../../docs/loja/politica-de-privacidade.html');
  const body = /<body>([\s\S]*)<\/body>/.exec(readFileSync(file, 'utf8'))?.[1];
  if (!body) throw new Error('Política de privacidade sem conteúdo');
  const fill: Record<string, string> = {
    'razão social': SETTINGS.legalName ?? `Razão social: ${pending}`,
    CNPJ: SETTINGS.cnpj ?? pending,
    'e-mail de atendimento': SETTINGS.email ?? `E-mail: ${pending}`,
  };
  return body.replace(/<mark>\[PREENCHER: ([^\]]+)\]<\/mark>/g, (_, field: string) => {
    const value = fill[field];
    if (value === undefined) throw new Error(`Campo novo na política: ${field}`);
    return value;
  });
}

export default function Privacy() {
  return (
    <>
      <header>
        <Nav open={currentMode() !== 'closed'} />
      </header>
      <main className="wrap py-16 md:py-24">
        <div className="legal mx-auto" dangerouslySetInnerHTML={{ __html: appPolicy() }} />
        <section className="legal mx-auto mt-16 border-t border-line pt-4" id="compra">
          <h2>Compra do scanner neste site</h2>
          <p>{ORDER_DATA}</p>
        </section>
      </main>
      <Footer />
    </>
  );
}
