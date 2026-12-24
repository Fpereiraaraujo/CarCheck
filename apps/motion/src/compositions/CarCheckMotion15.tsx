import React from 'react';
import { Series } from 'remotion';
import { end, start } from '../audio/markers';
import { CUT, FPS, FRAMES } from '../audio/timeline';
import { CarCheckMotion02, type Props } from './CarCheckMotion02';

const f = (t: number) => Math.round(t * FPS);
/** Gancho, FALHAS, scanner + Raio-X e assinatura. */
const PARTS: [number, number][] = [[0, f(end(0) + 0.03)], [f(start(5) - 0.1), f(CUT.hidden)], [f(CUT.scanner), f(CUT.live)], [f(start(12) - 0.6), FRAMES]];
export const FRAMES_15 = PARTS.reduce((s, [a, b]) => s + b - a, 0);

export const CarCheckMotion15: React.FC<Props> = (p) => (
  <Series>
    {PARTS.map(([a, b]) => (
      <Series.Sequence key={a} durationInFrames={b - a} premountFor={20}>
        <CarCheckMotion02 {...p} desde={a} duracao={b - a} />
      </Series.Sequence>
    ))}
  </Series>
);
