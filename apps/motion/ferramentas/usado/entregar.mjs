// Monta as entregas da campanha 03 a partir dos quadros prontos em public/quadros-usado.
// node ferramentas/usado/entregar.mjs <pasta de saída>
import { spawnSync } from 'node:child_process'; import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const out = path.resolve(process.argv[2] ?? 'saida/usado');
fs.mkdirSync(out, { recursive: true });
const faltam = Array.from({ length: 975 }, (_, i) => `${String(i).padStart(4, '0')}.jpg`).filter((f) => !fs.existsSync(path.join(root, 'public/quadros-usado', f)));
if (faltam.length) { console.error('Faltam quadros:', faltam.length, faltam.slice(0, 5)); process.exit(1); }
for (const [nome, ...opt] of [['raiox-motor-compra-usado-30s.mp4'], ['raiox-motor-compra-usado-30s-sem-narracao.mp4', 'semvoz', 'semlegendas'], ['raiox-motor-compra-usado-30s-sem-legendas.mp4', 'semlegendas']]) {
  console.log('Montando', nome);
  const r = spawnSync(process.execPath, [path.join(root, 'ferramentas/render.mjs'), path.join(out, nome), 'usado', 'prontos', ...opt], { cwd: root, stdio: 'inherit', env: process.env });
  if (r.status) process.exit(r.status);
}
