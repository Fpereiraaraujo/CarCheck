// Desenha o raio-X de cada carro: a mecânica de packages/car-xray dentro da lataria do render.py,
// com a mesma câmera, para um desenho cair exatamente em cima do outro. Não muda o pacote: as
// trocas abaixo valem só para estas imagens.
//
// Uso, na raiz do repositório: node apps/mobile/scripts/car-art/xray.mjs <pasta com .bin e .json>
import { Buffer } from 'node:buffer';
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { build } from 'esbuild';

// require acha também o playwright instalado fora do projeto.
const { chromium } = createRequire(import.meta.url)('playwright');
const dir = process.argv[2];
const SIZE = { width: 1440, height: 922 };

const SWAPS = {
  'scene.ts': [
    ['antialias: true,', 'antialias: true, alpha: true, preserveDrawingBuffer: true,'],
    [
      'scene.background = backdrop();',
      'window.__bg = (c) => { scene.background = new THREE.Color(c); ground.visible = false; };',
    ],
    ['spec = BODIES[shape.body];', 'spec = { ...BODIES[shape.body], wheel: window.__car.wheel };'],
    [
      'body = buildBody(spec);',
      `body = buildBody(spec);
       body.root.clear();
       body.lines.length = 0;
       const made = window.__meshes(THREE, shellMaterial, solid, C);
       body.root.add(...made.shells);
       body.shells.push(...made.shells.map((m) => m.material));
       scene.add(...made.wheels);`,
    ],
    ['p.group.visible = p.shown > 0.015;', "p.group.visible = p.shown > 0.015 && p.id !== 'wheels';"],
    [
      'camera.lookAt(orbit.target);',
      `camera.fov = window.__car.fov;
       camera.updateProjectionMatrix();
       camera.position.set(...window.__car.eye);
       camera.lookAt(...window.__car.target);`,
    ],
    ["import { BODIES,", "import { C, shellMaterial, solid } from './materials';\nimport { BODIES,"],
  ],
};
const swap = {
  name: 'trocas',
  setup(b) {
    b.onLoad({ filter: /web[\\/]scene\.ts$/ }, ({ path }) => {
      let code = readFileSync(path, 'utf8');
      // O que o arquivo já importa de ./materials não pode vir duas vezes.
      code = code.replace(/import \{([^}]*)\} from '.\/materials';/, (_, names) => {
        const kept = names.split(',').map((n) => n.trim()).filter((n) => n && !['C', 'shellMaterial', 'solid'].includes(n)); // prettier-ignore
        return kept.length ? `import { ${kept.join(', ')} } from './materials';` : '';
      });
      for (const [from, to] of SWAPS['scene.ts']) {
        if (!code.includes(from)) throw new Error(`scene.ts mudou: não achei "${from}"`);
        code = code.replace(from, () => to);
      }
      return { contents: code, loader: 'ts' };
    });
  },
};
const out = await build({
  entryPoints: ['packages/car-xray/web/embed.ts'],
  bundle: true,
  write: false,
  format: 'iife',
  target: 'chrome100',
  plugins: [swap],
});
const js = out.outputFiles[0].text.replaceAll('</script', '<\\/script');

/** Roda na página: monta as malhas a partir do .bin. */
const meshes = `
  window.__meshes = (THREE, shellMaterial, solid, C) => {
    const raw = Uint8Array.from(atob(window.__bin), (c) => c.charCodeAt(0)).buffer;
    const geo = (name) => {
      const [v, n, f] = window.__car.parts[name];
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(raw, ...v), 3));
      g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(raw, ...n), 3));
      g.setIndex(new THREE.BufferAttribute(new Uint32Array(raw, ...f), 1));
      return g;
    };
    return {
      shells: [
        new THREE.Mesh(geo('paint'), shellMaterial(C.shell, 0.95)),
        new THREE.Mesh(geo('glass'), shellMaterial(C.cold, 0.6)),
      ],
      wheels: [
        new THREE.Mesh(geo('tyre'), solid(0x2a2f63, 0.1, 0.8)),
        new THREE.Mesh(geo('rim'), solid(C.metal, 0.9, 0.25)),
      ],
    };
  };`;

const browser = await chromium.launch({
  args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
});
for (const file of readdirSync(dir).filter((f) => f.endsWith('.bin'))) {
  const car = file.replace('.bin', '');
  const page = await browser.newPage({ viewport: SIZE });
  page.on('pageerror', (e) => console.error(car, e.message));
  const info = readFileSync(join(dir, `${car}.json`), 'utf8');
  const bin = readFileSync(join(dir, file)).toString('base64');
  await page.setContent(
    `<body style="margin:0"><div id="stage" style="position:relative;width:${SIZE.width}px;height:${SIZE.height}px"></div>` +
      `<script>window.__car=${info};window.__bin="${bin}";${meshes}</script><script>${js}</script>`,
  );
  // O segundo desenho anda quase nada no tempo: os dois precisam ser o mesmo quadro.
  for (const [name, color, seconds] of [['black', 0, 8], ['white', 0xffffff, 0.001]]) { // prettier-ignore
    const url = await page.evaluate(
      ([c, s]) => {
        window.__bg(c);
        window.xray.set({ effects: false, quality: 'high' });
        window.xray.still(s);
        return document.querySelector('canvas').toDataURL();
      },
      [color, seconds],
    );
    writeFileSync(join(dir, `${car}_${name}.png`), Buffer.from(url.split(',')[1], 'base64'));
  }
  await page.close();
  console.log(car);
}
await browser.close();
