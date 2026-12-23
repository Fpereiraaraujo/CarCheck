import * as THREE from 'three';
import { at } from '../audio/markers';
import { CUT } from '../audio/timeline';
import { buildSteeringWheel } from '../components/SteeringWheel';
import { GRID } from '../motion/camera';
import { stagger, track } from '../motion/choreography';
import { ease, heavy, leave, lerp, settle, span, travel } from '../motion/easing';
import { ring, spring } from '../motion/springs';
import type { FilmScene } from '../motion/stage';
import { Type } from '../motion/typography';
import { backdrop, Rig } from '../theme/lighting';
import { flat, porcelain, steel } from '../theme/materials';
import type { Ctx } from './context';

const R = 3.55;

/** Cena 1: o volante gira, abre em camadas e o aro vira a janela para a cena seguinte. */
export function steeringHook({ envs, portal }: Ctx, next: () => FilmScene): FilmScene {
  const scene = new THREE.Scene();
  scene.environment = envs.dark;
  scene.environmentIntensity = 0.85;
  const back = backdrop(0x0d0d10, 0x020203, 0.52);
  scene.add(back);
  const rig = new Rig(scene, { key: 2.4, dome: 0.5, at: [-5, 7, 8], reach: 7 });

  const wheel = buildSteeringWheel();
  const holder = new THREE.Group();
  holder.scale.setScalar(R);
  holder.add(wheel.root);
  scene.add(holder);

  const voce = new Type('VOCÊ DIRIGE', { cut: 'XT', to: 'XM', size: 1.1, tracking: 0.04, material: flat(0xf4f4f2) });
  voce.fit(6.7);
  const seu = new Type('SEU', { cut: 'XB', size: 1.55, depth: 0.4, bevel: 0.035, material: steel({ color: 0xf2f3f5, roughness: 0.2 }) });
  const carro = new Type('CARRO', { cut: 'XB', size: 2.2, depth: 0.7, bevel: 0.05, material: porcelain() });
  carro.fit(8.35);
  const dias = new Type('TODOS OS DIAS', { cut: 'XM', size: 0.78, tracking: 0.06, material: flat(0xf4f4f2) });
  scene.add(voce, seu, carro, dias);

  const iris = new THREE.Mesh(new THREE.CircleGeometry(1, 128), portal());
  scene.add(iris);

  const tVoce = at(0, 'você'), tSeu = at(0, 'seu'), tCarro = at(0, 'carro'), tTodos = at(0, 'todos');
  const OPEN = 0.42, IRIS = 1.98, END = CUT.question;

  return {
    scene, rig, bloom: 0.3,
    portal: (t) => (t > IRIS - 0.05 ? next() : null),
    update(t) {
      // Giro com freada: arranca veloz e assenta com um contragolpe, como quem solta o volante.
      const spin = -7.5 * (1 - settle(span(t, -0.25, 1.25))) + 0.28 * Math.sin(Math.max(0, t - 1.05) * 2.6) * Math.exp(-Math.max(0, t - 1.05) * 0.6);
      wheel.root.rotation.z = spin;
      const open = spring(t - OPEN, 1.5, 0.62) * (1 - ease(t, 1.7, 2.15, heavy) * 0.4);
      wheel.open(open * 0.9);
      scene.environmentRotation.set(0, lerp(-1.2, 0.9, t / 2.7), lerp(0.5, 0, t / 2.7));
      // Tampa e emblema voam para a câmera e saem pelo lado: abrem o lugar da palavra.
      const fly = ease(t, 0.5, 1.12, leave);
      wheel.hub.position.z += fly * 8.4; wheel.hub.position.x = fly * 1.1; wheel.hub.position.y = fly * 0.9; wheel.hub.rotation.set(fly * 1.6, fly * 1.2, 0);
      wheel.badge.position.z += fly * 9; wheel.badge.position.x = -fly * 0.9; wheel.badge.position.y = -fly * 0.6; wheel.badge.rotation.set(-fly * 2, fly * 1.4, 0);
      wheel.hub.visible = wheel.badge.visible = fly < 0.995;
      // Miolo cai para o fundo quando a janela abre.
      const drop = ease(t, 0.78, 1.42, leave);
      for (const g of [wheel.spokes, wheel.shaft, wheel.pads]) { g.position.z -= drop * 26; g.rotation.z = drop * (g === wheel.shaft ? 3 : -1.4); g.visible = drop < 0.99; }
      
      voce.position.set(0, 5.35, 0.4);
      voce.rotation.set(-0.5 * (1 - ease(t, tVoce, 1.0, settle)) - 0.1, 0, 0);
      voce.setWeight(spring(t - tVoce - 0.1, 1.6, 0.7));
      const voceOut = ease(t, 1.38, 1.72, leave);
      voce.each((c, n) => {
        const k = spring(t - tVoce + 0.06 - stagger(c.i, n, 0.028), 2.6, 0.62);
        c.o.rotation.x = (1 - k) * -2.1 + voceOut * 1.6;
        c.o.position.y = (1 - k) * -1.1 + voceOut * 1.1;
        c.o.scale.setScalar(Math.max(0.001, Math.min(1, k * 1.4) * (1 - voceOut)));
      });

      // "SEU CARRO" bate de frente entre as camadas; o aro passa por cima das pontas.
      const out = ease(t, 1.95, 2.3, leave);
      seu.position.set(0, 1.62, -0.6);
      seu.each((c, n) => {
        const k = spring(t - tSeu + 0.05 - stagger(c.i, n, 0.045), 2.4, 0.6);
        c.o.position.z = (1 - Math.min(1, k)) * 17 + (k > 1 ? (1 - k) * 4 : 0) - out * 14;
        c.o.scale.setScalar(k > 0 ? 1 : 0.001);
      });
      carro.position.set(0, -0.62 + ring(t - tCarro - 0.12, 5, 9) * 0.12, -0.55);
      carro.each((c, n) => {
        const k = spring(t - tCarro + 0.07 - stagger(c.i, n, 0.035, 'center'), 2.1, 0.58);
        c.o.position.z = (1 - Math.min(1, k)) * 20 + (k > 1 ? (1 - k) * 5 : 0) - out * 18;
        c.o.rotation.y = (1 - k) * (c.i - 2) * 0.35;
        c.o.scale.setScalar(k > 0 ? 1 : 0.001);
      });

      // Frase em arco, presa ao aro: anda junto com o giro.
      const arc = 4.28;
      dias.each((c, n) => {
        const k = spring(t - tTodos + 0.05 - stagger(c.i, n, 0.03), 2.4, 0.7);
        const a = Math.PI / 2 - c.x / arc + (1 - k) * 0.7 + spin * 0.35 - (t - tTodos) * 0.05;
        const r = arc + ease(t, 2.1, 2.5, leave) * 5;
        c.o.position.set(Math.cos(a) * r, Math.sin(a) * r, 0.2);
        c.o.rotation.set(0, (1 - k) * 1.5, a - Math.PI / 2);
        c.o.scale.setScalar(k > 0.02 ? Math.min(1, k) : 0.001);
      });

      const ir = ease(t, IRIS, IRIS + 0.42, travel);
      iris.visible = ir > 0;
      iris.scale.setScalar(Math.max(0.001, ir * R * 0.93));
      iris.position.z = 0.02;

      const dolly = ease(t, 2.02, END + 0.02, heavy);
      const z = track(t, [[0, 12.5], [0.75, 29, settle], [1.6, GRID, travel]]);
      return {
        pos: [track(t, [[0, -8], [0.9, 0.9, settle], [2, 0, travel]]), track(t, [[0, -5.5], [0.9, -1.4, settle], [2, 0, travel]]), lerp(z, 5.2, dolly)],
        look: [track(t, [[0, -0.9], [0.8, 0, settle]]), track(t, [[0, 0.5], [1, 0.35, settle], [2.1, 0, travel]]), 0],
        roll: track(t, [[0, -0.42], [0.9, 0.04, settle], [1.9, 0, travel]]),
        lens: track(t, [[0, 0.32], [1.2, 0.2], [2, 0.02]]),
      };
    },
  };
}
