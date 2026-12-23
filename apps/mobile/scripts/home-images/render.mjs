// Desenha o carro sólido, o carro em raio-X e o motor, cada um em fundo preto e em
// fundo branco, para o images.py calcular a transparência. Uso no README desta pasta.
import { Buffer } from 'node:buffer';
import { readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { build } from 'esbuild';

// require acha também o playwright instalado fora do projeto.
const { chromium } = createRequire(import.meta.url)('playwright');

const out = await build({
  entryPoints: ['web/embed.ts'],
  bundle: true,
  write: false,
  format: 'iife',
  target: 'chrome100',
});
const js = out.outputFiles[0].text.replaceAll('</script', '<\\/script');
const browser = await chromium.launch({
  args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
});
for (const job of JSON.parse(readFileSync('jobs.json', 'utf8'))) {
  const page = await browser.newPage({ viewport: { width: job.w, height: job.h } });
  page.on('pageerror', (e) => console.error(e.message));
  await page.setContent(
    `<body style="margin:0"><div id="stage" style="position:relative;width:${job.w}px;height:${job.h}px"></div>` +
      `<script>Object.assign(window, ${JSON.stringify(job.win)})</script><script>${js}</script>`,
  );
  // O segundo desenho anda quase nada no tempo: os dois precisam ser o mesmo quadro.
  for (const [name, color, seconds] of [
    ['black', 0, 8],
    ['white', 0xffffff, 0.001],
  ]) {
    const url = await page.evaluate(
      ([c, state, s]) => {
        window.__bg(c);
        window.xray.set(state);
        window.xray.still(s);
        return document.querySelector('canvas').toDataURL();
      },
      [color, job.state, seconds],
    );
    writeFileSync(`${job.name}_${name}.png`, Buffer.from(url.split(',')[1], 'base64'));
  }
  await page.close();
}
await browser.close();
