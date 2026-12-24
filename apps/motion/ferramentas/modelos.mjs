// Exporta os modelos 3D da campanha em GLB. Uso: node ferramentas/modelos.mjs <pasta>
import fs from 'node:fs'; import http from 'node:http'; import path from 'node:path'; import { createRequire } from 'node:module'; import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';
const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const { chromium } = createRequire(import.meta.url)(process.env.CHROMIUM ? 'playwright-core' : 'playwright');
const contents = `
import * as THREE from 'three';
import { GLTFExporter } from 'three/examples/jsm/exporters/GLTFExporter.js';
import { loadAssets } from './src/components/assets';
import { buildEcu } from './src/components/EcuModel';
import { buildPhone } from './src/components/PhoneModel';
import { buildProduct } from './src/components/ProductModel';
import { buildSteeringWheel } from './src/components/SteeringWheel';
import { buildVehicle, ENGINE } from './src/components/VehicleModel';
window.run = async () => {
  const a = await loadAssets((f) => '/' + f);
  const motor = buildVehicle({ look: 'mono' }); motor.only((id) => ENGINE.has(id)); motor.upper.visible = motor.lower.visible = false;
  const wheel = buildSteeringWheel();
  const all = { carro: buildVehicle({ look: 'brand' }).root, motor: motor.root, scanner: buildProduct(a.tex.serigrafia).root, celular: buildPhone(a.tex.inicio).root, central: buildEcu(), volante: wheel.root ?? wheel };
  const out = {};
  for (const [name, o] of Object.entries(all)) {
    o.updateMatrixWorld(true);
    const bytes = new Uint8Array(await new GLTFExporter().parseAsync(o, { binary: true, onlyVisible: true, maxTextureSize: 2048 }));
    let s = ''; for (let i = 0; i < bytes.length; i += 32768) s += String.fromCharCode(...bytes.subarray(i, i + 32768));
    out[name] = btoa(s);
  }
  return out;
};`;
const js = (await build({ stdin: { contents, resolveDir: root, loader: 'ts' }, bundle: true, write: false, format: 'iife', target: 'chrome120' })).outputFiles[0].text;
const srv = http.createServer((q, r) => { const u = decodeURIComponent(q.url.split('?')[0]); if (u === '/') { r.setHeader('content-type', 'text/html'); return r.end('<script src="/m.js"></script>'); } if (u === '/m.js') { r.setHeader('content-type', 'text/javascript'); return r.end(js); } const f = path.join(root, 'public', path.normalize(u)); fs.existsSync(f) ? r.end(fs.readFileSync(f)) : (r.statusCode = 404, r.end()); }).listen(0);
await new Promise((ok) => srv.once('listening', ok));
const b = await chromium.launch(process.env.CHROMIUM ? { executablePath: process.env.CHROMIUM } : {});
const p = await b.newPage(); p.on('pageerror', (e) => console.log('ERRO', e.message));
await p.goto(`http://127.0.0.1:${srv.address().port}/`);
const dir = process.argv[2]; fs.mkdirSync(dir, { recursive: true });
for (const [name, data] of Object.entries(await p.evaluate(() => run()))) { fs.writeFileSync(path.join(dir, `${name}.glb`), Buffer.from(data, 'base64')); console.log(name, Math.round(fs.statSync(path.join(dir, `${name}.glb`)).size / 1024), 'KB'); }
await b.close(); srv.close();
