// node ferramentas/render.mjs <saida.mp4> [escala=1] [amostras=24] [de=0] [ate=1049] [processos=4] [semvoz] [semlegendas] [prontos] [corte15] [usado = campanha 03] [quadros=1,2,3 grava fotos numa pasta]
// Placa de vídeo: GPU=d3d11 no Windows, GPU=metal no Mac. Sem GPU, usa o processador.
import os from 'node:os'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
import { bundle } from '@remotion/bundler';
import { renderMedia, renderStill, selectComposition } from '@remotion/renderer';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const [out, ...opt] = process.argv.slice(2);
const val = (k, d) => opt.find((o) => o.startsWith(`${k}=`))?.slice(k.length + 1) ?? d;
const [a, b = 1] = val('escala', '1').split('/').map(Number); // aceita 2/3
const scale = a / b;
const browserExecutable = process.env.CHROMIUM ?? (os.platform() === 'linux' ? '/opt/pw-browsers/chromium' : null);
const chromiumOptions = { gl: process.env.GPU ? 'angle' : 'swangle' };
const inputProps = { voz: !opt.includes('semvoz'), legendas: !opt.includes('semlegendas'), amostras: Number(val('amostras', 24)), escala: scale, prontos: opt.includes('prontos') };
const serveUrl = await bundle({ entryPoint: path.join(root, 'src/index.tsx'), publicDir: path.join(root, 'public') });
const composition = await selectComposition({ serveUrl, id: opt.includes('usado') ? 'RaioXMotorUsedCar' : opt.includes('corte15') ? 'CarCheckMotion15' : 'CarCheckMotion02', inputProps, browserExecutable, chromiumOptions });
const common = { composition, serveUrl, inputProps, browserExecutable, chromiumOptions, scale, timeoutInMilliseconds: 300000 };
const stills = val('quadros');
if (stills) {
  for (const f of stills.split(',')) await renderStill({ ...common, frame: Number(f), imageFormat: 'jpeg', jpegQuality: 95, output: path.join(out, `${f.padStart(4, '0')}.jpg`) });
} else {
  const t0 = Date.now(); let last = 0;
  await renderMedia({
    ...common, codec: 'h264', crf: Number(val('crf', 18)), encodingMaxRate: '24M', encodingBufferSize: '48M', imageFormat: 'jpeg', jpegQuality: 97, pixelFormat: 'yuv420p', colorSpace: 'bt709', audioCodec: 'aac', audioBitrate: '256k', sampleRate: 48000,
    frameRange: [Number(val('de', 0)), Number(val('ate', composition.durationInFrames - 1))], concurrency: Number(val('processos', 4)), outputLocation: out,
    onProgress: ({ renderedFrames }) => { if (renderedFrames >= last + 30) { last = renderedFrames; console.log(renderedFrames, 'quadros |', ((Date.now() - t0) / 1000 / renderedFrames).toFixed(2), 's cada'); } },
  });
}
