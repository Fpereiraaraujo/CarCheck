import { memo } from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';

/** Gerador fixo (mesma semente, mesmas estrelas em toda tela: nada "pisca" ao trocar de aba). */
function stars(width: number, height: number) {
  let seed = 7;
  const rnd = () => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  };
  const out: { x: number; y: number; r: number; o: number }[] = [];
  for (let k = 0; k < 210; k++) {
    const x = rnd() * width;
    const y = rnd() * height;
    const r = rnd() * 0.9 + 0.2;
    const o = 0.15 + rnd() * 0.45;
    // Mais estrelas nas bordas e embaixo, menos no meio do topo (onde fica o conteúdo).
    const edge = Math.min(x, width - x, y * 0.6) / 150;
    if (rnd() < edge * 0.9) continue;
    out.push({ x, y, r, o });
  }
  return out;
}

/** Opacidades usadas: as estrelas vão em 4 caminhos (um por opacidade), não 200 elementos. */
const LEVELS = [0.2, 0.32, 0.45, 0.58];

function paths(width: number, height: number): string[] {
  const d = LEVELS.map(() => '');
  for (const s of stars(width, height)) {
    const k = Math.min(LEVELS.length - 1, Math.floor(((s.o - 0.15) / 0.45) * LEVELS.length));
    const r = s.r.toFixed(2);
    d[k] +=
      `M${(s.x - s.r).toFixed(1)} ${s.y.toFixed(1)}` +
      `a${r} ${r} 0 1 0 ${(2 * s.r).toFixed(2)} 0a${r} ${r} 0 1 0 ${(-2 * s.r).toFixed(2)} 0`;
  }
  return d;
}

/** Partículas do fundo (estilo de 21/12). Só decoração: fica fora da acessibilidade e do toque. */
export const Starfield = memo(function Starfield() {
  const { width, height } = useWindowDimensions();
  const list = paths(width, height);
  return (
    <View
      pointerEvents="none"
      style={StyleSheet.absoluteFill}
      importantForAccessibility="no-hide-descendants"
      accessibilityElementsHidden
    >
      <Svg width={width} height={height}>
        {list.map((d, k) =>
          d ? <Path key={k} d={d} fill="#96A5FF" fillOpacity={LEVELS[k] ?? 0.3} /> : null,
        )}
      </Svg>
    </View>
  );
});
