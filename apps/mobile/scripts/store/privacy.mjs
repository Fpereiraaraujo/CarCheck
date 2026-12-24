// Gera a página da política de privacidade a partir do mesmo texto do app.
// Uso: node apps/mobile/scripts/store/privacy.mjs   (Node 24 lê o .ts direto)
import { readFileSync, writeFileSync } from 'node:fs';

import { privacy } from '../../src/copy/privacy.ts';

const publisher = JSON.parse(readFileSync(new URL('../../store/publisher.json', import.meta.url)));
const esc = (t) => t.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);
const todo = (name, value) => (value ? esc(value) : `<mark>[PREENCHER: ${name}]</mark>`);

const html = `<!doctype html>
<html lang="pt-BR">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>Política de privacidade do RaioX Motor</title>
    <style>
      body { margin: 0 auto; max-width: 42rem; padding: 2.5rem 1.25rem; font: 1.05rem/1.65 system-ui, sans-serif; color: #1b1f3b; background: #fff; }
      h1 { font-size: 1.8rem; line-height: 1.2; }
      h2 { font-size: 1.2rem; margin-top: 2.2rem; }
      li { margin: 0.5rem 0; }
      .date { color: #5a5f7d; }
    </style>
  </head>
  <body>
    <h1>Política de privacidade do RaioX Motor</h1>
    <p class="date">${esc(privacy.updated)}. Vale para o aplicativo RaioX Motor para Android.</p>
    <p><strong>${esc(privacy.summary)}</strong></p>
${privacy.sections
  .map(
    (s) => `    <h2>${esc(s.title)}</h2>
    <ul>
${s.items.map((i) => `      <li>${esc(i)}</li>`).join('\n')}
    </ul>`,
  )
  .join('\n')}
    <h2>${esc(privacy.contactTitle)}</h2>
    <p>
      ${todo('razão social', publisher.legalName)}<br />
      CNPJ ${todo('CNPJ', publisher.cnpj)}<br />
      ${todo('e-mail de atendimento', publisher.email)}
    </p>
  </body>
</html>
`;
const out = new URL('../../../../docs/loja/politica-de-privacidade.html', import.meta.url);
writeFileSync(out, html);
console.log(out.pathname);
