import Svg, { Circle, Ellipse, Path, Rect } from 'react-native-svg';

/**
 * Sedã genérico visto de lado (desenho próprio, não é o modelo do carro cadastrado).
 * Só decorativo: o nome e os dados do carro vêm sempre em texto.
 */
export function CarSide({ width = 220 }: { width?: number }) {
  const height = (width * 96) / 240;
  return (
    <Svg width={width} height={height} viewBox="0 0 240 96" importantForAccessibility="no">
      <Ellipse cx={120} cy={88} rx={104} ry={5} fill="#000000" opacity={0.35} />
      {/* carroceria */}
      <Path
        d="M14 66 C14 56 20 52 32 50 L70 46 L96 26 C100 23 106 22 112 22 L156 22 C164 22 170 24 176 29 L198 46 L218 50 C226 52 230 57 230 64 L230 70 C230 73 228 75 225 75 L18 75 C15 75 14 73 14 70 Z"
        fill="#8D9BB5"
      />
      {/* faixa inferior mais escura */}
      <Path
        d="M16 66 L228 66 L228 70 C228 73 226 75 223 75 L19 75 C17 75 16 73 16 70 Z"
        fill="#6B7894"
      />
      {/* vidros */}
      <Path d="M78 47 L100 29 C103 27 106 26 110 26 L132 26 L132 47 Z" fill="#2A3550" />
      <Path d="M138 26 L156 26 C162 26 167 28 171 32 L186 47 L138 47 Z" fill="#2A3550" />
      <Rect x={133} y={26} width={4} height={21} fill="#8D9BB5" />
      {/* maçanetas e linha da porta */}
      <Path d="M135 50 L135 70" stroke="#76839F" strokeWidth={1.5} />
      <Rect x={112} y={53} width={12} height={3} rx={1.5} fill="#6B7894" />
      <Rect x={158} y={53} width={12} height={3} rx={1.5} fill="#6B7894" />
      {/* farol e lanterna */}
      <Path d="M218 52 L228 56 L228 60 L216 58 Z" fill="#F6F7FC" opacity={0.9} />
      <Path d="M16 55 L24 53 L24 60 L15 61 Z" fill="#FF5A6A" />
      {/* rodas */}
      <Circle cx={62} cy={74} r={15} fill="#11151F" />
      <Circle cx={62} cy={74} r={8} fill="#C9D1E0" />
      <Circle cx={62} cy={74} r={3} fill="#5B6782" />
      <Circle cx={186} cy={74} r={15} fill="#11151F" />
      <Circle cx={186} cy={74} r={8} fill="#C9D1E0" />
      <Circle cx={186} cy={74} r={3} fill="#5B6782" />
    </Svg>
  );
}
