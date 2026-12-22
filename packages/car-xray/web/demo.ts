import { explainDtc } from '../../../apps/mobile/src/copy/dtcCatalog';
import { XRAY_PARTS, XRAY_SIMULATIONS } from '../../../apps/mobile/src/copy/xrayParts';
import { misfireCylinders, partsForDtc } from '../src/dtcMap';
import { PART_IDS, type PartId } from '../src/parts';
import { SIMULATIONS, startSimulation, stepSimulation, type Simulation } from '../src/simulation';
import { createXray, type Xray } from './scene';

/** Demonstração no navegador: mesma cena do app, com leituras inventadas e identificadas. */
type Scenario = Simulation;
const SCENARIOS = SIMULATIONS;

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
  let now = startSimulation(scenario);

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
        el('h2', XRAY_SIMULATIONS[scenario.id].name),
        el(
          'p',
          `${XRAY_SIMULATIONS[scenario.id].what} Toque em uma peça para saber o que ela faz.`,
        ),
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
    const b = el('button', XRAY_SIMULATIONS[s.id].name);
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
  setInterval(() => {
    now = stepSimulation(scenario, now, pressing);
    const { COOLANT_TEMP: coolant, CONTROL_MODULE_VOLTAGE: volts, FUEL_LEVEL: fuel } = now.values;
    const lost = scenario.invalid === 'COOLANT_TEMP';
    xray.set({
      rpm: now.rpm,
      coolantC: lost ? null : coolant,
      volts,
      fuelPct: fuel,
      throttlePct: now.values.THROTTLE_POS,
    });
    if (now.tick % 2) return;
    const show = (i: number, value: string, unit: string, bad: boolean) => {
      const c = cells[i] as HTMLElement;
      c.replaceChildren(value, el('small', unit));
      c.className = bad ? 'bad' : '';
    };
    show(0, fmt(Math.round(now.rpm / 10) * 10), ' rpm', false);
    show(1, lost ? '—' : fmt(coolant), lost ? '' : ' °C', !lost && coolant > 112);
    show(2, fmt(volts, 1), ' V', volts < 12.4);
    show(3, fmt(fuel), '%', fuel < 10);
  }, 100);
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
