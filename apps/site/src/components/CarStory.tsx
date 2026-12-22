'use client';

import type { PartId, SimulationId, XrayState } from '@carcheck/car-xray';
import {
  misfireCylinders,
  PART_IDS,
  partsForDtc,
  SIMULATIONS,
  startSimulation,
  stepSimulation,
} from '@carcheck/car-xray';
import type { Xray } from '@carcheck/car-xray/web/scene';
import { type ReactNode, useEffect, useRef, useState } from 'react';

import { XRAY_PARTS } from '../../../mobile/src/copy/xrayParts';
import { brl, SCANNER } from '@/lib/store';

type Chapter = 'intro' | 'plug' | 'fault' | 'engine' | 'live';

const FAULTS: { id: SimulationId; name: string; text: string }[] = [
  {
    id: 'misfire',
    name: 'Motor falhando',
    text: 'P0303: o cilindro 3 está perdendo a queima. Vale começar pela vela e pela bobina dele.',
  },
  {
    id: 'overheat',
    name: 'Motor esquentando',
    text: 'P0217: o motor passou da temperatura. Pare em local seguro e deixe esfriar antes de olhar a água.',
  },
  {
    id: 'battery',
    name: 'Bateria fraca',
    text: 'P0562: tensão baixa com o motor ligado. Pode ser a bateria ou o alternador, que carrega ela.',
  },
  {
    id: 'catalyst',
    name: 'Catalisador',
    text: 'P0420: o catalisador está filtrando menos do que deveria. Confira também a sonda antes de trocar.',
  },
];

const sim = (id: SimulationId) => {
  const found = SIMULATIONS.find((s) => s.id === id);
  if (!found) throw new Error(`Simulação ${id} não existe`);
  return found;
};

const number = (n: number, digits = 0) =>
  n.toLocaleString('pt-BR', { minimumFractionDigits: digits, maximumFractionDigits: digits });

/** O mesmo carro 3D do app, preso na tela enquanto a pessoa rola a história. */
export function CarStory() {
  const root = useRef<HTMLElement>(null);
  const view = useRef<HTMLDivElement>(null);
  const xray = useRef<Xray | null>(null);
  const revving = useRef(false);
  const [ready, setReady] = useState(false);
  const [chapter, setChapter] = useState<Chapter>('intro');
  const [fault, setFault] = useState<SimulationId>('misfire');
  const [part, setPart] = useState<PartId | null>(null);
  const [now, setNow] = useState(() => startSimulation(sim('normal')));
  const running = chapter === 'fault' ? fault : 'normal';

  // three.js só é baixado depois da página pronta; até lá (ou sem WebGL) aparece a foto do carro.
  useEffect(() => {
    const host = view.current;
    if (!host) return;
    let gone = false;
    // A roda do mouse rola a página em vez de aproximar o carro.
    const keepScrolling = (e: WheelEvent) => e.stopPropagation();
    host.addEventListener('wheel', keepScrolling, { capture: true, passive: true });
    import('@carcheck/car-xray/web/scene')
      .then(({ createXray }) => {
        if (gone) return;
        const made = createXray(host, (e) => {
          if (e.type === 'part') setPart(e.part as PartId | null);
        });
        made.labels(Object.fromEntries(PART_IDS.map((id) => [id, XRAY_PARTS[id].name])));
        host.style.backgroundImage = 'none';
        xray.current = made;
        setReady(true);
      })
      .catch(() => undefined);
    return () => {
      gone = true;
      host.removeEventListener('wheel', keepScrolling, { capture: true });
      xray.current?.dispose();
      xray.current = null;
    };
  }, []);

  // Capítulo que está no meio da tela.
  useEffect(() => {
    const seen = new IntersectionObserver(
      (entries) => {
        for (const e of entries) {
          if (!e.isIntersecting) continue;
          setChapter((e.target as HTMLElement).dataset.chapter as Chapter);
          setPart(null);
        }
      },
      { rootMargin: '-62% 0px -37% 0px' },
    );
    root.current?.querySelectorAll('[data-chapter]').forEach((c) => seen.observe(c));
    const onScreen = new IntersectionObserver(([e]) =>
      xray.current?.set({ paused: !e?.isIntersecting }),
    );
    if (view.current) onScreen.observe(view.current);
    return () => {
      seen.disconnect();
      onScreen.disconnect();
    };
  }, []);

  useEffect(() => {
    if (!ready) return;
    const { code } = sim(running);
    const faults = code ? partsForDtc(code) : [];
    const scene: Record<Chapter, Partial<XrayState>> = {
      intro: { view: 'car', focus: null },
      plug: { view: 'car', focus: 'obdPort' },
      fault: { view: 'car', focus: faults[0] ?? null },
      engine: { view: 'engine', exploded: true, focus: null },
      live: { view: 'engine', focus: null },
    };
    xray.current?.set({
      exploded: false,
      faults,
      misfire: misfireCylinders(code ? [code] : []),
      ...scene[chapter],
      ...(part ? { focus: part } : {}),
    });
  }, [ready, chapter, running, part]);

  useEffect(() => {
    if (!ready) return;
    let state = startSimulation(sim(running));
    const timer = setInterval(() => {
      if (document.hidden) return;
      state = stepSimulation(sim(running), state, revving.current);
      const { values, rpm } = state;
      xray.current?.set({
        rpm,
        coolantC: values.COOLANT_TEMP,
        volts: values.CONTROL_MODULE_VOLTAGE,
        fuelPct: values.FUEL_LEVEL,
        throttlePct: values.THROTTLE_POS,
      });
      if (chapter === 'live' && state.tick % 2 === 0) setNow(state);
    }, 100);
    return () => {
      revving.current = false;
      clearInterval(timer);
    };
  }, [ready, chapter, running]);

  const picked = part ? XRAY_PARTS[part] : null;

  return (
    <section className="story" ref={root} aria-label="Como funciona">
      <div className="stage">
        <div
          className="stage-view"
          ref={view}
          role="img"
          aria-label="Carro transparente em 3D com o motor funcionando. Arraste para girar."
        />
        {picked ? (
          <aside
            aria-live="polite"
            className="absolute inset-x-4 bottom-2 z-3 rounded-2xl border border-line bg-deep/95 px-4 py-3 md:right-10 md:bottom-10 md:left-auto md:w-90"
          >
            <div className="flex items-start justify-between gap-3">
              <h3 className="font-bold">{picked.name}</h3>
              <button
                type="button"
                className="-my-2 -mr-2 size-11 text-2xl leading-none"
                aria-label="Fechar"
                onClick={() => setPart(null)}
              >
                ×
              </button>
            </div>
            <p className="text-base leading-snug text-soft">{picked.role}</p>
          </aside>
        ) : null}
      </div>
      <div className="chapters">
        <Block id="intro">
          <h1 className="title text-[clamp(1.35rem,6.4vw,1.75rem)] md:text-[clamp(1.75rem,3vw,2.7rem)]">
            <span className="block">Seu carro fala.</span> Agora você entende.
          </h1>
          <p className="text-lg text-soft md:text-xl">
            Encaixe o scanner, abra o app e veja dentro do carro onde está o problema.
          </p>
          <a className="cta" href="#comprar">
            Comprar por {brl(SCANNER.priceCents)}
          </a>
          <p className="text-soft">Pague com Pix. O app é grátis, para Android.</p>
        </Block>

        <Block id="plug">
          <h2 className="title">Encaixe e pronto</h2>
          <p className="text-lg text-soft">
            O scanner entra na tomada de diagnóstico, que costuma ficar embaixo do volante. Ele
            conversa com o celular por Bluetooth, sem fio e sem ferramenta.
          </p>
        </Block>

        <Block id="fault">
          <h2 className="title">Acendeu a luz da injeção?</h2>
          <p className="text-lg text-soft">
            O app lê o código e mostra no carro por onde começar a olhar. Escolha um exemplo:
          </p>
          <div className="flex flex-wrap gap-2" role="group" aria-label="Exemplos de falha">
            {FAULTS.map((f) => (
              <button
                key={f.id}
                type="button"
                className="chip"
                aria-pressed={fault === f.id}
                onClick={() => {
                  setFault(f.id);
                  setPart(null);
                }}
              >
                {f.name}
              </button>
            ))}
          </div>
          <p className="min-h-20" aria-live="polite">
            {FAULTS.find((f) => f.id === fault)?.text}
          </p>
        </Block>

        <Block id="engine">
          <h2 className="title">Abra o motor sem sujar a mão</h2>
          <p className="text-lg text-soft">
            São {PART_IDS.length} peças. Toque em qualquer uma para saber o que ela faz. No app,
            você vê também os sinais de que ela está com problema.
          </p>
        </Block>

        <Block id="live">
          <h2 className="title">Veja o motor trabalhar</h2>
          <p className="text-lg text-soft">
            Com o scanner ligado, o desenho acompanha o seu motor. Aqui é uma simulação: acelere.
          </p>
          <dl className="flex gap-7" aria-label="Leituras simuladas">
            {[
              ['Rotação', number(Math.round(now.rpm / 10) * 10), 'rpm'],
              ['Motor', number(now.values.COOLANT_TEMP), '°C'],
              ['Bateria', number(now.values.CONTROL_MODULE_VOLTAGE, 1), 'V'],
            ].map(([name, value, unit]) => (
              <div key={name}>
                <dt className="text-soft">{name}</dt>
                <dd className="text-3xl font-bold tabular-nums">
                  {value} <small className="text-base font-normal text-soft">{unit}</small>
                </dd>
              </div>
            ))}
          </dl>
          <button
            type="button"
            className="cta touch-none select-none"
            onPointerDown={(e) => {
              e.currentTarget.setPointerCapture(e.pointerId);
              revving.current = true;
            }}
            onPointerUp={() => (revving.current = false)}
            onPointerCancel={() => (revving.current = false)}
            onBlur={() => (revving.current = false)}
            onContextMenu={(e) => e.preventDefault()}
            onKeyDown={(e) => {
              if (e.key === ' ' || e.key === 'Enter') revving.current = true;
            }}
            onKeyUp={() => (revving.current = false)}
          >
            Segure para acelerar
          </button>
        </Block>
      </div>
    </section>
  );
}

function Block({ id, children }: { id: Chapter; children: ReactNode }) {
  return (
    <div className="chapter" data-chapter={id}>
      {children}
    </div>
  );
}
