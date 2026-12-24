import React from 'react';
import { Composition, registerRoot } from 'remotion';
import { FPS, FRAMES, HEIGHT, WIDTH } from './audio/timeline';
import { CarCheckMotion02, type Props } from './compositions/CarCheckMotion02';
import { RaioXMotorUsedCar } from './usado/RaioXMotorUsedCar';
import { FRAMES as FRAMES_USADO } from './usado/tempo';
import { CarCheckMotion15, FRAMES_15 } from './compositions/CarCheckMotion15';

const base = { width: WIDTH, height: HEIGHT, fps: FPS };
const props: Props = { voz: true, legendas: true, amostras: 4, escala: 0.5, prontos: false };
registerRoot(() => (
  <>
    <Composition id="CarCheckMotion02" component={CarCheckMotion02} {...base} durationInFrames={FRAMES} defaultProps={props} />
    <Composition id="CarCheckMotion15" component={CarCheckMotion15} {...base} durationInFrames={FRAMES_15} defaultProps={props} />
    <Composition id="RaioXMotorUsedCar" component={RaioXMotorUsedCar} {...base} durationInFrames={FRAMES_USADO} defaultProps={props} />
  </>
));
