import type { ReactNode } from 'react';
import Svg, { Circle, Line, Path, Rect, Text as SvgText } from 'react-native-svg';

import type { DashboardLight } from '@/dashboard/dashboardLights';

/**
 * Desenho simplificado de cada luz do painel (símbolos padronizados de painel), num quadro 48x48.
 * Só traço e uma cor: acesa usa a cor do aviso; apagada, a cor secundária.
 */
export function DashboardLightIcon({
  light,
  size = 40,
  color,
}: {
  light: DashboardLight;
  size?: number;
  color: string;
}) {
  const stroke = { stroke: color, strokeWidth: 3, fill: 'none', strokeLinecap: 'round' as const };
  const arcs = (
    <>
      <Path d="M11 12 A17 17 0 0 0 11 36" {...stroke} />
      <Path d="M37 12 A17 17 0 0 1 37 36" {...stroke} />
    </>
  );
  const bang = (x: number, y: number, h = 11) => (
    <>
      <Line x1={x} y1={y} x2={x} y2={y + h} {...stroke} />
      <Circle cx={x} cy={y + h + 4.5} r={1.8} fill={color} />
    </>
  );
  let body: ReactNode;
  switch (light) {
    case 'AIRBAG':
      body = (
        <>
          <Circle cx={15} cy={9} r={4} fill={color} />
          <Path d="M14 15 L16 28 H27 L29 40" {...stroke} />
          <Path d="M15 20 L23 24" {...stroke} />
          <Circle cx={33} cy={21} r={9} fill={color} opacity={0.85} />
        </>
      );
      break;
    case 'BRAKE':
      body = (
        <>
          {arcs}
          <Circle cx={24} cy={24} r={11} {...stroke} />
          {bang(24, 16, 8)}
        </>
      );
      break;
    case 'ABS':
      body = (
        <>
          {arcs}
          <Circle cx={24} cy={24} r={11} {...stroke} />
          <SvgText x={24} y={28} fontSize={9.5} fontWeight="700" fill={color} textAnchor="middle">
            ABS
          </SvgText>
        </>
      );
      break;
    case 'OIL':
      body = (
        <>
          <Path d="M6 22 H12 L16 18 H24 L28 22 L42 16 L32 32 H14 L12 28 H6 Z" {...stroke} />
          <Path d="M20 18 V14 M16 14 H24" {...stroke} />
          <Path d="M43 24 C45 28 45 30 43 31 C41 30 41 28 43 24 Z" fill={color} />
        </>
      );
      break;
    case 'TEMPERATURE':
      body = (
        <>
          <Line x1={24} y1={6} x2={24} y2={28} {...stroke} />
          <Circle cx={24} cy={31} r={4} fill={color} />
          <Path d="M24 11 H30 M24 17 H30 M24 23 H30" {...stroke} strokeWidth={2.4} />
          <Path d="M6 41 Q10 37 14 41 T22 41 T30 41 T38 41 T42 41" {...stroke} />
        </>
      );
      break;
    case 'BATTERY':
      body = (
        <>
          <Rect x={7} y={15} width={34} height={23} rx={3} {...stroke} />
          <Path d="M12 15 V11 H18 V15 M30 15 V11 H36 V15" {...stroke} />
          <Path d="M13 26 H19 M16 23 V29 M29 26 H35" {...stroke} />
        </>
      );
      break;
    case 'ENGINE':
      body = (
        <Path
          d="M5 21 V31 H9 V35 H16 L20 39 H34 V33 H38 V37 H43 V19 H38 V24 H34 V17 H25 V13 H31 M17 13 H25 M17 17 H13 L9 21 Z"
          {...stroke}
          strokeLinejoin="round"
        />
      );
      break;
    case 'STEERING':
      body = (
        <>
          <Circle cx={20} cy={24} r={13} {...stroke} />
          <Circle cx={20} cy={24} r={3.5} fill={color} />
          <Path d="M7.5 21 H16.5 M23.5 21 H32.5 M20 27.5 V37" {...stroke} />
          {bang(41, 15, 11)}
        </>
      );
      break;
    case 'TIRES':
      body = (
        <>
          <Path d="M12 9 C6 18 6 30 11 37 H37 C42 30 42 18 36 9" {...stroke} />
          <Path
            d="M10 41 L14 37 M18 41 L20 37 M24 41 V37 M30 41 L28 37 M38 41 L34 37"
            {...stroke}
            strokeWidth={2.2}
          />
          {bang(24, 14, 10)}
        </>
      );
      break;
  }
  return (
    <Svg width={size} height={size} viewBox="0 0 48 48" importantForAccessibility="no">
      {body}
    </Svg>
  );
}
