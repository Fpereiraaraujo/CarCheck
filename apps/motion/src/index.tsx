import React from 'react';
import { Composition, registerRoot } from 'remotion';
import { FPS, FRAMES, HEIGHT, WIDTH } from './audio/timeline';
import { CarCheckMotion02 } from './compositions/CarCheckMotion02';

registerRoot(() => (
  <Composition id="CarCheckMotion02" component={CarCheckMotion02} width={WIDTH} height={HEIGHT} fps={FPS} durationInFrames={FRAMES} defaultProps={{ voz: true, legendas: true, amostras: 4, escala: 0.5, prontos: false }} />
));
