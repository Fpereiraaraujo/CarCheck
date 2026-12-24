import Svg, { Path } from 'react-native-svg';

import { brandCoral } from '../tokens';

/** Símbolo do RaioX Motor: o X cortado pela linha do raio-x. Decorativo; o nome vem ao lado. */
export function BrandMark({ size, ink }: { size: number; ink: string }) {
  return (
    <Svg
      width={size}
      height={size * 0.9}
      viewBox="66 86 380 340"
      importantForAccessibility="no-hide-descendants"
    >
      <Path d="M100 96h84l72 106 72-106h84L314 240H198z" fill={ink} />
      <Path
        d="M198 272 100 416h84l72-106 72 106h84L314 272"
        fill="none"
        stroke={ink}
        strokeWidth={18}
        strokeLinejoin="round"
        strokeLinecap="round"
      />
      <Path d="M76 256h360" stroke={brandCoral} strokeWidth={18} strokeLinecap="round" />
    </Svg>
  );
}
