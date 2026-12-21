import { Image, View } from 'react-native';
import Svg, {
  Defs,
  Line,
  LinearGradient,
  Path,
  RadialGradient,
  Stop,
  Circle,
} from 'react-native-svg';

import { arcEnd, arcStart } from '@/design-system/tokens';

const START = 135;
const SWEEP = 270;
const rad = (d: number) => (d * Math.PI) / 180;

/**
 * Anel do Início com o carro no centro (estilo de 21/12). É só moldura: não mede nada nem dá
 * nota ao carro (sem nota de saúde, regra do projeto).
 */
export function HomeDial({ size = 260 }: { size?: number }) {
  const c = size / 2;
  const R = size * 0.37;
  const r = R - 8;
  const p = (radius: number, deg: number) => ({
    x: c + radius * Math.cos(rad(deg)),
    y: c + radius * Math.sin(rad(deg)),
  });
  const a = p(r, START);
  const b = p(r, START + SWEEP);
  const arc = `M ${a.x} ${a.y} A ${r} ${r} 0 1 1 ${b.x} ${b.y}`;
  const ticks = 72;
  const car = size * 0.5;
  return (
    <View
      style={{ width: size, height: size * 0.86, alignSelf: 'center' }}
      importantForAccessibility="no-hide-descendants"
      accessibilityElementsHidden
    >
      <Svg width={size} height={size}>
        <Defs>
          <LinearGradient id="homeArc" x1="0" y1="1" x2="1" y2="0">
            <Stop offset="0" stopColor={arcStart} />
            <Stop offset="1" stopColor={arcEnd} />
          </LinearGradient>
          <RadialGradient id="homeCar" cx="50%" cy="40%" r="60%">
            <Stop offset="0" stopColor="#6E74F0" />
            <Stop offset="0.6" stopColor="#4248C8" />
            <Stop offset="1" stopColor="#2A2F9A" />
          </RadialGradient>
        </Defs>
        {Array.from({ length: ticks }, (_, k) => {
          const deg = START + (SWEEP * k) / (ticks - 1);
          const major = k % 6 === 0;
          const from = p(R + 8, deg);
          const to = p(R + (major ? 20 : 14), deg);
          return (
            <Line
              key={k}
              x1={from.x}
              y1={from.y}
              x2={to.x}
              y2={to.y}
              stroke="#FF5A5F"
              strokeOpacity={0.35 + (0.65 * k) / (ticks - 1)}
              strokeWidth={major ? 2.2 : 1.2}
              strokeLinecap="round"
            />
          );
        })}
        {/* Brilho do arco: traços largos e transparentes por baixo do traço fino. */}
        <Path d={arc} stroke="#FF4E63" strokeOpacity={0.12} strokeWidth={22} fill="none" />
        <Path d={arc} stroke="#FF4E63" strokeOpacity={0.22} strokeWidth={12} fill="none" />
        <Path d={arc} stroke="url(#homeArc)" strokeWidth={4} strokeLinecap="round" fill="none" />
        <Circle cx={c} cy={c} r={car * 0.56} fill="url(#homeCar)" />
      </Svg>
      <Image
        source={require('../../../assets/images/hero-car.png')}
        resizeMode="contain"
        style={{
          position: 'absolute',
          width: car * 0.92,
          height: car * 0.92 * 0.66,
          left: c - (car * 0.92) / 2,
          top: c - (car * 0.92 * 0.66) / 2,
        }}
      />
    </View>
  );
}
