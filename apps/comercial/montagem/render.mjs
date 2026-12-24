// Uso: node render.mjs <pasta publica> <saida.mp4> [escala] [semvoz] [semlegenda] [15s] [capa] [quadros=1,2,3 grava só fotos]
import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { bundle } from '@remotion/bundler';
import { renderMedia, renderStill, selectComposition } from '@remotion/renderer';

const [pub, out, scale = '1', ...opt] = process.argv.slice(2);
const here = path.dirname(fileURLToPath(import.meta.url));
// Sem navegador indicado, o Remotion baixa o dele.
const local = process.env.CHROMIUM ?? '/opt/pw-browsers/chromium';
const browserExecutable = existsSync(local) ? local : null;
const serveUrl = await bundle({ entryPoint: path.join(here, 'src/index.tsx'), publicDir: path.resolve(pub) });
const inputProps = { voz: !opt.includes('semvoz'), legendas: !opt.includes('semlegenda'), curto: opt.includes('15s') };
const composition = await selectComposition({ serveUrl, id: opt.includes('capa') ? 'Capa' : opt.includes('15s') ? 'Curto' : 'Comercial', inputProps, browserExecutable });
const stills = opt.find((o) => o.startsWith('quadros='));
if (opt.includes('capa')) {
  await renderStill({ composition, serveUrl, inputProps, browserExecutable, imageFormat: 'png', output: out });
} else if (stills) {
  await Promise.all(stills.slice(8).split(',').map((f) => renderStill({ composition, serveUrl, inputProps, browserExecutable, frame: Number(f), scale: Number(scale), output: `${out}/m-${f.padStart(4, '0')}.png` })));
} else {
  await renderMedia({ composition, serveUrl, inputProps, browserExecutable, codec: 'h264', crf: 17, pixelFormat: 'yuv420p', audioCodec: 'aac', audioBitrate: '256k', colorSpace: 'bt709', scale: Number(scale), concurrency: 4, outputLocation: out });
}
