import React from 'react';
import { Composition, registerRoot, staticFile } from 'remotion';
import { Comercial, type Props, type Tempo } from './Comercial';

const Root: React.FC = () => (
  <Composition
    id="Comercial"
    component={Comercial}
    width={1080}
    height={1920}
    fps={30}
    durationInFrames={1050}
    defaultProps={{ voz: true, legendas: true, tempo: null } as Props}
    calculateMetadata={async ({ props }) => ({ props: { ...props, tempo: (await (await fetch(staticFile('tempo.json'))).json()) as Tempo } })}
  />
);

registerRoot(Root);
