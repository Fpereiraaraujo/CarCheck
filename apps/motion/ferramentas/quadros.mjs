// Quadros soltos ou uma faixa, sem passar pelo Remotion: é o jeito rápido de conferir uma cena.
// node ferramentas/quadros.mjs <pasta> <largura> <amostras> t=0.5,1.2 | de-ate[/passo] (em quadros; retoma de onde parou)
// FILME=usado escolhe a campanha 03.
// Com placa de vídeo no Windows: GPU=d3d11 e CHROMIUM=caminho do chrome.exe. LENTE=34 abre o enquadramento (capa).
import fs from 'node:fs'; import http from 'node:http'; import path from 'node:path'; import { createRequire } from 'node:module'; import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';
const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const { chromium } = createRequire(import.meta.url)(process.env.CHROMIUM ? 'playwright-core' : 'playwright');
const [dir, W, N, what] = process.argv.slice(2);
const js = (await build({ stdin: { contents: `import { createFilm } from './src/${process.env.FILME === 'usado' ? 'usado' : 'compositions'}/film'; window.createFilm = createFilm;`, resolveDir: root, loader: 'ts' }, bundle: true, write: false, format: 'iife', target: 'chrome120' })).outputFiles[0].text;
const srv = http.createServer((q, r) => { const u = decodeURIComponent(q.url.split('?')[0]); if (u === '/') { r.setHeader('content-type', 'text/html'); return r.end('<canvas></canvas><script src="/film.js"></script>'); } if (u === '/film.js') { r.setHeader('content-type', 'text/javascript'); return r.end(js); } const f = path.join(root, 'public', path.normalize(u)); fs.existsSync(f) ? r.end(fs.readFileSync(f)) : (r.statusCode = 404, r.end()); }).listen(0);
await new Promise((ok) => srv.once('listening', ok));
const b = await chromium.launch({ args: ['--use-gl=angle', '--ignore-gpu-blocklist', ...(process.env.GPU ? [`--use-angle=${process.env.GPU}`] : ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'])], ...(process.env.CHROMIUM ? { executablePath: process.env.CHROMIUM } : {}) });
const p = await b.newPage(); p.on('pageerror', (e) => console.log('ERRO', e.message)); p.on('console', (m) => ['error', 'warning'].includes(m.type()) && console.log(m.type(), m.text().slice(0, 500)));
await p.goto(`http://127.0.0.1:${srv.address().port}/`);
const w = Number(W); const info = await p.evaluate(async ([w, h, n, fov]) => { window.f = await createFilm(document.querySelector('canvas'), { width: w, height: h, samples: n, fov, url: (x) => '/' + x }); return f.gpu(); }, [w, Math.round((w * 16) / 9), Number(N), Number(process.env.LENTE ?? 0)]);
let list; if (what.startsWith('t=')) list = what.slice(2).split(',').map((t) => Math.round(Number(t) * 30)); else { const [r, s = '1'] = what.split('/'); const [a, z] = r.split('-').map(Number); list = []; for (let i = a; i < z; i += Number(s)) list.push(i); }
fs.mkdirSync(dir, { recursive: true }); const t0 = Date.now(); let done = 0;
for (const i of list) { const f = `${dir}/${String(i).padStart(4, '0')}.jpg`; if (!what.startsWith('t=') && fs.existsSync(f)) continue; if (++done % 30 === 0) console.log(new Date().toLocaleTimeString('pt-BR'), 'quadro', i, '|', ((Date.now() - t0) / 1000 / done).toFixed(2), 's cada'); const d = await p.evaluate((i) => { f.draw(i); return document.querySelector('canvas').toDataURL('image/jpeg', 0.95); }, i); fs.writeFileSync(`${f}.parte`, Buffer.from(d.split(',')[1], 'base64')); fs.renameSync(`${f}.parte`, f); }
console.log(info, '|', ((Date.now() - t0) / 1000 / list.length).toFixed(2), 's por quadro'); await b.close(); srv.close();
