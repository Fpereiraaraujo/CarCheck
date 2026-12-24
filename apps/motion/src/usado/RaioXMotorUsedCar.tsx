import React, { useEffect, useRef, useState } from 'react';
import { AbsoluteFill, Audio, Img, cancelRender, continueRender, delayRender, staticFile, useCurrentFrame, useVideoConfig } from 'remotion';
import type { Film } from '../compositions/film';
import type { Props } from '../compositions/CarCheckMotion02';
import { clamp, leave, settle } from '../motion/easing';
import { createFilm } from './film';
import { CAPTIONS, NOTES, type Cue } from './roteiro';

const font = () => Promise.all([['ArchivoB', 'NB'], ['ArchivoM', 'NM']].map(async ([name, file]) => { document.fonts.add(await new FontFace(name!, `url(${staticFile(`fontes/${file}.ttf`)})`).load()); }));

const Line: React.FC<{ cue: Cue; t: number; note?: boolean }> = ({ cue, t, note }) => {
  if (t < cue.from - 0.06 || t >= cue.to) return null;
  const i = settle(clamp((t - cue.from + 0.06) / 0.22));
  const o = leave(clamp((t - cue.to + 0.12) / 0.12));
  return (
    <div style={{ position: 'absolute', left: 80, right: 80, top: cue.top, display: 'flex', justifyContent: 'center', opacity: i * (1 - o), transform: `translateY(${(1 - i) * 22 - o * 14}px)` }}>
      <span style={{ font: `${note ? 26 : 46}px/1.22 ${note ? 'ArchivoM' : 'ArchivoB'}`, color: note ? '#cdd2ff' : '#f2f4ff', textAlign: 'center', textWrap: 'balance', padding: note ? '6px 18px 8px' : '10px 28px 13px', borderRadius: note ? 18 : 26, background: note ? '#0b1029a6' : '#0b1029cc' }}>{cue.text}</span>
    </div>
  );
};

/** Campanha 03: "Bonito por fora. E por dentro?" */
export const RaioXMotorUsedCar: React.FC<Props> = ({ voz, legendas, amostras, escala, prontos }) => {
  const frame = useCurrentFrame();
  const { width, height, fps } = useVideoConfig();
  const canvas = useRef<HTMLCanvasElement>(null);
  const [film, setFilm] = useState<Film | null>(null);
  const [boot] = useState(() => delayRender('Montando o filme 3D', { timeoutInMilliseconds: 240000 }));
  const t = frame / fps;

  useEffect(() => {
    Promise.all([prontos ? null : createFilm(canvas.current!, { width: Math.round(width * escala), height: Math.round(height * escala), samples: amostras, url: staticFile }), font()])
      .then(([f]) => { setFilm(f); continueRender(boot); })
      .catch(cancelRender);
  }, [amostras, boot, escala, height, prontos, width]);

  useEffect(() => {
    if (!film) return;
    const wait = delayRender(`Quadro ${frame}`, { timeoutInMilliseconds: 240000 });
    film.draw(frame);
    continueRender(wait);
  }, [film, frame]);

  return (
    <AbsoluteFill style={{ background: '#0b1029' }}>
      {prontos ? <Img src={staticFile(`quadros-usado/${String(frame).padStart(4, '0')}.jpg`)} style={{ width: '100%', height: '100%' }} /> : <canvas ref={canvas} style={{ width: '100%', height: '100%' }} />}
      {legendas && CAPTIONS.map((c) => <Line key={c.from} cue={c} t={t} />)}
      {NOTES.map((c) => <Line key={c.from} cue={c} t={t} note />)}
      <Audio src={staticFile(voz ? 'som/usado/com-voz.wav' : 'som/usado/sem-voz.wav')} />
    </AbsoluteFill>
  );
};
