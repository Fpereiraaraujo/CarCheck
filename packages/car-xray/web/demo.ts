import { explainDtc } from '../../../apps/mobile/src/copy/dtcCatalog';
import { XRAY_PARTS } from '../../../apps/mobile/src/copy/xrayParts';
import { misfireCylinders, PART_IDS, partsForDtc, type PartId } from '../src/parts';
import { createXray, type Xray } from './scene';

/** Demonstração no navegador: mesma cena do app, com leituras inventadas e identificadas. */
interface Scenario {
  label: string;
  code: string | null;
  coolantC: number;
  volts: number;
  fuelPct: number;
}

const SCENARIOS: readonly Scenario[] = [
  { label: 'Tudo normal', code: null, coolantC: 91, volts: 14.1, fuelPct: 62 },
  { label: 'Cilindro 3 falhando', code: 'P0303', coolantC: 92, volts: 14.1, fuelPct: 62 },
  { label: 'Motor esquentando', code: 'P0217', coolantC: 118, volts: 14.0, fuelPct: 48 },
  { label: 'Bateria sem carga', code: 'P0562', coolantC: 90, volts: 11.7, fuelPct: 55 },
  { label: 'Catalisador', code: 'P0420', coolantC: 93, volts: 14.2, fuelPct: 34 },
];
const IDLE = 780;

const $ = (id: string) => document.getElementById(id) as HTMLElement;
const el = (tag: string, text: string) => {
  const e = document.createElement(tag);
  e.textContent = text;
  return e;
};

function start(xray: Xray): void {
  let scenario = SCENARIOS[0] as Scenario;
  let part: PartId | null = null;
  let view: 'car' | 'engine' = 'car';
  let exploded = false;
  let sound = false;
  let pressing = false;
  let rpm = 0;
  let coolant = scenario.coolantC;
  let volts = scenario.volts;

  xray.labels(Object.fromEntries(PART_IDS.map((id) => [id, XRAY_PARTS[id].name])));

  const card = () => {
    const box = $('card');
    box.replaceChildren();
    box.scrollTop = 0;
    const faultParts = scenario.code ? partsForDtc(scenario.code) : [];
    if (part && !faultParts.includes(part)) {
      box.append(el('h2', XRAY_PARTS[part].name), el('p', XRAY_PARTS[part].role));
      return;
    }
    const info = scenario.code ? explainDtc(scenario.code) : null;
    if (!scenario.code || !info) {
      box.append(
        el('h2', 'Nenhuma falha neste exemplo'),
        el('p', 'Arraste para girar e toque em uma peça para saber o que ela faz.'),
      );
      return;
    }
    const title = el('h2', '');
    title.append(el('b', scenario.code), info.title);
    const where = el('p', '');
    where.append(
      el('strong', 'Onde olhar: '),
      faultParts
        .slice(0, 3)
        .map((id, i) => (i ? XRAY_PARTS[id].name.toLowerCase() : XRAY_PARTS[id].name))
        .join(', ') + '.',
    );
    const why = el('p', '');
    why.append(el('strong', 'Costuma ser: '), info.causes.slice(0, 2).join('; ') + '.');
    box.append(title, where, why);
  };

  const press = (id: string, on: boolean) => $(id).setAttribute('aria-pressed', String(on));
  const sync = () => {
    const codes = scenario.code ? [scenario.code] : [];
    xray.set({
      faults: codes.flatMap((c) => partsForDtc(c)),
      misfire: misfireCylinders(codes),
      fuelPct: scenario.fuelPct,
      focus: part,
      view,
      exploded,
      sound,
    });
    press('car', view === 'car' && !exploded && !part);
    press('engine', view === 'engine' && !exploded && !part);
    press('explode', exploded);
    press('sound', sound);
    [...$('scenarios').children].forEach((b, i) =>
      b.setAttribute('aria-pressed', String(SCENARIOS[i] === scenario)),
    );
    card();
  };

  SCENARIOS.forEach((s) => {
    const b = el('button', s.label);
    b.addEventListener('click', () => {
      scenario = s;
      part = s.code ? (partsForDtc(s.code)[0] ?? null) : null;
      exploded = false;
      view = 'car';
      b.scrollIntoView({ inline: 'center', block: 'nearest', behavior: 'smooth' });
      sync();
    });
    $('scenarios').append(b);
  });
  $('car').addEventListener('click', () => {
    [view, part, exploded] = ['car', null, false];
    sync();
  });
  $('engine').addEventListener('click', () => {
    [view, part, exploded] = ['engine', null, false];
    sync();
  });
  $('explode').addEventListener('click', () => {
    [view, part, exploded] = ['engine', null, !exploded];
    sync();
  });
  $('sound').addEventListener('click', () => {
    sound = !sound;
    sync();
  });
  $('stage').addEventListener('xray-part', (e) => {
    part = (e as CustomEvent<PartId | null>).detail;
    sync();
  });

  const rev = $('rev');
  const hold = (on: boolean) => {
    pressing = on;
    rev.classList.toggle('on', on);
  };
  rev.addEventListener('pointerdown', (e) => {
    rev.setPointerCapture(e.pointerId);
    hold(true);
  });
  for (const type of ['pointerup', 'pointercancel', 'blur']) rev.addEventListener(type, () => hold(false)); // prettier-ignore
  rev.addEventListener('contextmenu', (e) => e.preventDefault());
  rev.addEventListener('keydown', (e) => {
    if (e.key === ' ' || e.key === 'Enter') hold(true);
  });
  rev.addEventListener('keyup', () => hold(false));

  const cells = (['Rotação', 'Motor', 'Bateria', 'Tanque'] as const).map((name) => {
    const d = document.createElement('div');
    const value = document.createElement('dd');
    d.append(el('dt', name), value);
    $('readings').append(d);
    return value;
  });
  const fmt = (n: number, digits = 0) =>
    n.toLocaleString('pt-BR', { minimumFractionDigits: digits, maximumFractionDigits: digits });
  let tick = 0;
  setInterval(() => {
    tick += 1;
    const rough = scenario.code === 'P0303' ? 55 : 9;
    const target = (pressing ? 4300 : IDLE) + Math.sin(tick * 1.7) * rough;
    rpm += (target - rpm) * (pressing ? 0.16 : 0.12);
    coolant += (scenario.coolantC - coolant) * 0.06;
    volts += (scenario.volts - volts) * 0.1;
    xray.set({ rpm, coolantC: coolant, volts });
    if (tick % 3) return;
    const show = (i: number, value: string, unit: string, bad: boolean) => {
      const c = cells[i] as HTMLElement;
      c.replaceChildren(value, el('small', unit));
      c.className = bad ? 'bad' : '';
    };
    show(0, fmt(Math.round(rpm / 10) * 10), ' rpm', false);
    show(1, fmt(coolant), ' °C', coolant > 112);
    show(2, fmt(volts, 1), ' V', volts < 12.4);
    show(3, fmt(scenario.fuelPct), '%', false);
  }, 60);
  sync();
}

try {
  const stage = $('stage');
  const xray = createXray(stage, (e) => {
    if (e.type === 'part') stage.dispatchEvent(new CustomEvent('xray-part', { detail: e.part }));
  });
  (window as unknown as { demo: Xray }).demo = xray;
  start(xray);
} catch {
  $('card').append(el('h2', 'Este navegador não conseguiu abrir o desenho em 3D'));
}
