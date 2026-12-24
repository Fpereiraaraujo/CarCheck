import React, { useEffect, useRef, useState } from 'react';
import { AbsoluteFill, Audio, Img, cancelRender, continueRender, delayRender, staticFile, useCurrentFrame, useVideoConfig } from 'remotion';
import { Overlay } from '../overlay/Overlay';
import { createFilm, type Film } from './film';

export type Props = {
  /** Trilha com narração (true) ou só música e efeitos. */
  voz: boolean;
  legendas: boolean;
  /** Imagens médias por quadro: 6 para conferir, 24 para o final. */
  amostras: number;
  /** Resolução interna do 3D em relação a 1080 × 1920. */
  escala: number;
  /** Usa o 3D já renderizado por ferramentas/quadros.mjs em public/quadros, em vez de desenhar de novo. */
  prontos: boolean;
  /** Quadro do filme em que este trecho começa e quantos ele dura (corte de 15 s). */
  desde?: number;
  duracao?: number;
};

const font = () => Promise.all([['ArchivoB', 'NB'], ['ArchivoM', 'NM']].map(async ([name, file]) => { document.fonts.add(await new FontFace(name!, `url(${staticFile(`fontes/${file}.ttf`)})`).load()); }));

export const CarCheckMotion02: React.FC<Props> = ({ voz, legendas, amostras, escala, prontos, desde = 0, duracao }) => {
  const local = useCurrentFrame();
  const frame = local + desde;
  const { width, height, fps } = useVideoConfig();
  const canvas = useRef<HTMLCanvasElement>(null);
  const [film, setFilm] = useState<Film | null>(null);
  const [boot] = useState(() => delayRender('Montando o filme 3D', { timeoutInMilliseconds: 240000 }));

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
    <AbsoluteFill style={{ background: '#050506' }}>
      {prontos ? <Img src={staticFile(`quadros/${String(frame).padStart(4, '0')}.jpg`)} style={{ width: '100%', height: '100%' }} /> : <canvas ref={canvas} style={{ width: '100%', height: '100%' }} />}
      <Overlay t={frame / fps} captions={legendas} />
      <Audio src={staticFile(voz ? 'som/com-voz.wav' : 'som/sem-voz.wav')} trimBefore={desde} volume={(f) => (duracao && f >= duracao - 1 ? 0.3 : 1)} />
    </AbsoluteFill>
  );
};
