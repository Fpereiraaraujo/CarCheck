import React from 'react';
import { Composition, registerRoot, staticFile } from 'remotion';
import { Capa, Comercial, type Props, type Tempo } from './Comercial';

const common = {
  width: 1080,
  height: 1920,
  fps: 30,
  calculateMetadata: async ({ props }: { props: Props }) => ({ props: { ...props, tempo: (await (await fetch(staticFile('tempo.json'))).json()) as Tempo } }),
};
const base: Props = { voz: true, legendas: true, tempo: null };

const Root: React.FC = () => (
  <>
    <Composition id="Comercial" component={Comercial} durationInFrames={1050} defaultProps={base} {...common} />
    <Composition id="Curto" component={Comercial} durationInFrames={450} defaultProps={{ ...base, curto: true }} {...common} />
    <Composition id="Capa" component={Capa} durationInFrames={1} defaultProps={base} {...common} />
  </>
);

registerRoot(Root);
