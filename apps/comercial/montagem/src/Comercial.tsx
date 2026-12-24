import React, { useEffect, useState } from 'react';
import { AbsoluteFill, Audio, Img, continueRender, delayRender, staticFile, useCurrentFrame } from 'remotion';
import corte15 from './corte15.json';
import { SCENES } from './roteiro';

type Word = [string, number, number];
export type Tempo = { fps: number; dur: number; cuts: number[]; words: Word[][]; frames: number[]; capa: string; mark: Record<string, [number, number]> };
export type Props = { voz: boolean; legendas: boolean; curto?: boolean; tempo: Tempo | null };

const out3 = (x: number) => 1 - (1 - x) ** 3;
const in25 = (x: number) => x ** 2.5;
const u = (t: number, a: number, d: number) => Math.min(1, Math.max(0, (t - a) / d));
const spring = (t: number, w = 15, z = 0.62) => {
  if (t <= 0) return 0;
  const d = w * Math.sqrt(1 - z * z);
  return 1 - Math.exp(-z * w * t) * (Math.cos(d * t) + ((z * w) / d) * Math.sin(d * t));
};
const SHADOW = '0 4px 26px #04051a, 0 0 10px #04051a';
const CORAL = '#FF8A72';

/** Título: cada palavra sobe de trás de uma máscara; na saída, sobe e some. */
const Title: React.FC<{ text: string; t: number; end: number; at?: number[]; top?: number }> = ({ text, t, end, at, top = 215 }) => (
  <div style={{ position: 'absolute', left: 80, right: 80, top, font: '700 76px/1.14 Exo2', textAlign: 'center', textWrap: 'balance' }}>
    {text.split(' ').map((w, i) => {
      const a = at ? at[i] : 0.12 + i * 0.055;
      const g = spring(t - a);
      const o = in25(u(t, end - 0.28 + i * 0.008, 0.26));
      return (
        <React.Fragment key={i}>
          <span style={{ display: 'inline-block', overflow: 'hidden', padding: '0 24px 14px', margin: '0 -24px -14px', verticalAlign: 'top' }}>
            <span style={{ display: 'inline-block', textShadow: SHADOW, opacity: Math.min(1, u(t, a, 0.1)) * (1 - o), transform: `translateY(${(1 - g) * 92 - o * 70}px) rotate(${(1 - g) * 5}deg)` }}>{w}</span>
          </span>{' '}
        </React.Fragment>
      );
    })}
  </div>
);

/** Legenda: um trecho por vez; a palavra entra quando é falada. */
const Captions: React.FC<{ caps: string[]; words: Word[]; abs: number; cut: number; plate: boolean }> = ({ caps, words, abs, cut, plate }) => {
  let k = 0;
  const parts = caps.map((c) => {
    let hot = false;
    const ws = c.split(' ').map((raw) => {
      if (raw.startsWith('*')) hot = true;
      const w = { text: raw.replaceAll('*', ''), hot, t: words[k++][1] };
      if (raw.endsWith('*')) hot = false;
      return w;
    });
    return { ws, from: ws[0].t };
  });
  return (
    <>
      {parts.map((p, i) => {
        const to = i + 1 < parts.length ? parts[i + 1].from - 0.06 : cut - 0.02;
        if (abs < p.from - 0.06 || abs >= to) return null;
        const o = in25(u(abs, to - 0.1, 0.1));
        return (
          <div key={i} style={{ position: 'absolute', left: 90, right: 90, top: 1400, height: 150, display: 'flex', alignItems: 'center', justifyContent: 'center', opacity: 1 - o }}>
            <div style={{ font: '700 68px/1.12 Exo2', textAlign: 'center', textWrap: 'balance', textShadow: SHADOW, padding: '14px 34px 18px', borderRadius: 30, ...(plate ? { background: '#090C28b8', backdropFilter: 'blur(14px)' } : {}) }}>
              {p.ws.map((w, j) => {
                const g = spring(abs - w.t + 0.06, 20, 0.6);
                return (
                  <React.Fragment key={j}>
                    <span style={{ display: 'inline-block', color: w.hot ? CORAL : '#F3F4FF', opacity: 0.28 + 0.72 * u(abs, w.t - 0.06, 0.09), transform: `translateY(${(1 - g) * 14}px) scale(${(w.hot ? 0.86 : 0.94) + (w.hot ? 0.14 : 0.06) * g})` }}>{w.text}</span>{' '}
                  </React.Fragment>
                );
              })}
            </div>
          </div>
        );
      })}
    </>
  );
};

const Marker: React.FC<{ p: [number, number]; t: number }> = ({ p: [x, y], t }) => {
  if (t < 0) return null;
  const g = spring(t, 13, 0.6), l = out3(u(t, 0.12, 0.3)), b = spring(t - 0.3, 14, 0.6), ring = (t * 1.1) % 1;
  const bx = Math.min(x + 40, 860), by = y + 250;
  return (
    <svg viewBox="0 0 1080 1920" style={{ position: 'absolute', inset: 0 }}>
      <circle cx={x} cy={y} r={36 + 50 * out3(ring)} fill="none" stroke="#FFB52E" strokeWidth={3} opacity={(1 - ring) * 0.7} />
      <circle cx={x} cy={y} r={Math.max(0, 36 * g)} fill="none" stroke="#FFB52E" strokeWidth={5} />
      <path d={`M${x} ${y + 36} L${x + (bx - x) * l} ${y + 36 + (by - y - 36) * l}`} stroke="#FFB52E" strokeWidth={4} />
      <g transform={`translate(${bx} ${by + 37}) scale(${Math.max(0, b)})`}>
        <rect x={-135} y={-37} width={270} height={74} rx={37} fill="#11154A" stroke="#FFB52E" strokeWidth={3} />
        <text y={13} textAnchor="middle" fontFamily="Exo2" fontWeight={700} fontSize={38} fill="#F3F4FF">Cilindro 1</text>
      </g>
    </svg>
  );
};

const EndCard: React.FC<{ t: number; logo: number; cta: number }> = ({ t, logo, cta }) => {
  const g = out3(u(t, logo, 0.55)), c = spring(t - cta, 12, 0.6), beat = 1 + 0.018 * Math.sin((t - cta) * 5) * u(t, cta + 0.6, 0.4);
  return (
    <div style={{ position: 'absolute', left: 0, right: 0, top: 1330, textAlign: 'center' }}>
      <div style={{ font: '400 84px Michroma', textShadow: '0 4px 30px #04051a', opacity: u(t, logo, 0.2), letterSpacing: `${(1 - g) * 26}px`, marginRight: `-${(1 - g) * 26}px`, whiteSpace: 'nowrap' }}>CARCHECK</div>
      <div style={{ display: 'inline-block', position: 'relative', overflow: 'hidden', marginTop: 22, font: '700 44px Exo2', padding: '18px 44px', borderRadius: 60, background: 'linear-gradient(90deg,#FF4E63,#FF8A5B)', opacity: u(t, cta, 0.12), transform: `scale(${(0.7 + 0.3 * c) * beat})`, boxShadow: '0 12px 50px #FF4E6366' }}>
        Conheça o CarCheck.
        <span style={{ position: 'absolute', top: -20, bottom: -20, width: 70, left: -140 + 760 * out3(u(t, cta + 0.55, 0.9)), transform: 'skewX(-20deg)', background: 'linear-gradient(90deg,#fff0,#ffffff70,#fff0)' }} />
      </div>
    </div>
  );
};

const useFonts = () => {
  const [h] = useState(() => delayRender('fontes'));
  useEffect(() => {
    const face = (n: string, w: string, file: string) => new FontFace(n, `url(${staticFile(file)})`, { weight: w }).load().then((x) => document.fonts.add(x));
    Promise.all([face('Exo2', '400', 'Exo2_400Regular.ttf'), face('Exo2', '600', 'Exo2_600SemiBold.ttf'), face('Exo2', '700', 'Exo2_700Bold.ttf'), face('Michroma', '400', 'Michroma_400Regular.ttf')]).then(() => continueRender(h));
  }, [h]);
};

/** Capa do Reels. Tudo que importa fica no miolo 3:4, que é o que aparece na grade do perfil. */
export const Capa: React.FC<Props> = ({ tempo }) => {
  useFonts();
  if (!tempo) return null;
  return (
    <AbsoluteFill style={{ background: '#0A0C1C', color: '#F3F4FF', textAlign: 'center' }}>
      <Img src={staticFile(`q/${tempo.capa}.jpg`)} style={{ position: 'absolute', width: '100%', height: '100%', transform: 'translateY(70px) scale(1.04)' }} />
      <div style={{ position: 'absolute', inset: '0 0 auto', height: 720, background: 'linear-gradient(#070920f0 45%,#07092000)' }} />
      <div style={{ position: 'absolute', inset: 'auto 0 0', height: 620, background: 'linear-gradient(#07092000,#070920e0 60%)' }} />
      <div style={{ position: 'absolute', left: 70, right: 70, top: 290, whiteSpace: 'nowrap', font: '700 92px/1.08 Exo2', textShadow: SHADOW }}>
        Seu carro fala.<br /><span style={{ color: CORAL }}>Agora você entende.</span>
      </div>
      <div style={{ position: 'absolute', left: 0, right: 0, top: 1450, font: '400 92px Michroma', textShadow: '0 4px 30px #04051a' }}>CARCHECK</div>
      <div style={{ position: 'absolute', left: 0, right: 0, top: 1590, font: '600 28px Exo2', color: '#C4CAF5' }}>Modelo conceitual</div>
    </AbsoluteFill>
  );
};

export const Comercial: React.FC<Props> = ({ voz, legendas, curto, tempo }) => {
  const frame = useCurrentFrame();
  useFonts();
  if (!tempo) return null;
  // No corte de 15 s, cada trecho aponta para um pedaço do filme; `solto` = só imagem e título, sem fala.
  let seg: (typeof corte15)[number] | undefined, start = 0;
  if (curto) for (const c of corte15) {
    seg = c;
    if (frame < Math.round((start + c.dura) * tempo.fps)) break;
    start += c.dura;
  }
  const solto = !!seg && 'solto' in seg;
  const f = Math.min(1049, seg ? Math.round((seg.de - start) * tempo.fps) + frame : frame);
  const abs = f / tempo.fps, i = seg ? seg.cena : Math.max(0, tempo.cuts.findIndex((c, k) => abs < (tempo.cuts[k + 1] ?? 99)));
  const cut = tempo.cuts[i], next = tempo.cuts[i + 1], t = abs - cut, D = next - cut, s = SCENES[i], last = i === 7;
  const say = (k: number) => tempo.words[i][k][1] - cut;
  const local = solto ? abs - seg!.de : t; // tempo desde o corte
  const end = solto ? seg!.dura : s.hold ?? (last ? 99 : D);
  // Transição: no corte a imagem chega um pouco ampliada e assenta; na cena 2, a luz âmbar toma a tela.
  const punch = i === 0 ? 1 : 1 + 0.05 * (1 - out3(u(local, 0, 0.35)));
  const amber = i === 0 ? in25(u(t, D - 0.14, 0.14)) * 0.9 : i === 1 ? 0.9 * (1 - out3(u(t, 0, 0.3))) : 0;
  const flash = i > 1 ? 0.16 * (1 - out3(u(local, 0, 0.2))) : 0;
  const top = u(local, 0, 0.3) * (1 - u(local, end - 0.3, 0.4));
  return (
    <AbsoluteFill style={{ background: '#0A0C1C', color: '#F3F4FF' }}>
      <Audio src={staticFile(`${voz ? 'com' : 'sem'}-voz${curto ? '-15' : ''}.wav`)} />
      <Img src={staticFile(`q/${String(tempo.frames[f]).padStart(4, '0')}.jpg`)} style={{ position: 'absolute', width: '100%', height: '100%', transform: `scale(${punch})` }} />
      <div style={{ position: 'absolute', inset: '0 0 auto', height: 640, opacity: i ? top : 1, background: 'linear-gradient(#070920d8,#07092000)' }} />
      <div style={{ position: 'absolute', inset: 'auto 0 0', height: 760, background: 'linear-gradient(#07092000,#070920c0 55%)' }} />
      {i === 5 && tempo.mark[f] && <Marker p={tempo.mark[f]} t={t - say(7)} />}
      <Title text={s.title} t={local} end={end} top={s.topo} at={last ? [1, 2, 3, 4, 5, 6].map((k) => say(k) - 0.06) : undefined} />
      {legendas && !solto && s.caps.length > 0 && <Captions caps={s.caps} words={tempo.words[i]} abs={abs} cut={next} plate={i >= 2 && i <= 4} />}
      {last && <EndCard t={t} logo={say(0) - 0.05} cta={say(3) + 0.35} />}
      {s.note && <div style={{ position: 'absolute', left: 0, right: 0, top: last ? 1610 : 1562, textAlign: 'center', font: '600 28px Exo2', color: '#C4CAF5', opacity: u(local, 0.15, 0.25), textShadow: SHADOW }}>{s.note}</div>}
      {amber > 0 && <AbsoluteFill style={{ background: 'radial-gradient(circle at 50% 48%,#FFE0A8,#FF9A2E 35%,#FF7A0000 75%)', opacity: amber, mixBlendMode: 'screen' }} />}
      {flash > 0 && <AbsoluteFill style={{ background: '#8FA0FF', opacity: flash, mixBlendMode: 'screen' }} />}
    </AbsoluteFill>
  );
};
