// Gera o HTML único do Raio-X: um módulo para o app (WebView, sem internet) e a demonstração.
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

import { build } from 'esbuild';

const root = new URL('../', import.meta.url);
const path = (p) => fileURLToPath(new URL(p, root));

async function bundle(entry) {
  const out = await build({
    entryPoints: [path(entry)],
    bundle: true,
    minify: true,
    write: false,
    format: 'iife',
    target: 'chrome100',
    legalComments: 'none',
    charset: 'utf8',
  });
  // `</script` dentro do código fecharia a tag.
  return out.outputFiles[0].text.replaceAll('</script', '<\\/script');
}

const labels = await readFile(path('web/labels.css'), 'utf8');
const fill = (html, css, js) => html.replace('/*CSS*/', () => css).replace('/*JS*/', () => js);

const check = process.argv.includes('--check');
const embed = fill(
  await readFile(path('web/embed.html'), 'utf8'),
  labels,
  await bundle('web/embed.ts'),
);
const target = path('../../apps/mobile/src/features/xray/xrayHtml.generated.ts');
const module = `// Gerado por packages/car-xray (npm run build). Não edite. Inclui three.js (MIT).\nexport const xrayHtml = ${JSON.stringify(embed)};\n`;
if (check) {
  if ((await readFile(target, 'utf8')) !== module) {
    console.error('xrayHtml.generated.ts está velho: rode npm run build em packages/car-xray.');
    process.exit(1);
  }
  process.exit(0);
}
await writeFile(target, module);

const demoCss = await readFile(path('web/demo.css'), 'utf8');
const demo = fill(
  await readFile(path('web/demo.html'), 'utf8'),
  labels + demoCss,
  await bundle('web/demo.ts'),
);
await mkdir(path('dist'), { recursive: true });
await writeFile(path('dist/raio-x.html'), demo);
console.log(
  `app ${(embed.length / 1024).toFixed(0)} KB, demonstração ${(demo.length / 1024).toFixed(0)} KB`,
);
