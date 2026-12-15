import { View } from 'react-native';

import { makeStyles } from '../theme';

const HEIGHT = 28;
/** Altura mínima; valor constante vira uma linha baixa (não parece barra de progresso cheia). */
const MIN_BAR = 3;

/**
 * Mini-gráfico de barras, sem dependência de SVG. Ciclo sem valor fica em branco:
 * ausência de leitura nunca é desenhada como zero. Decorativo para leitores de tela.
 */
export function Sparkline({
  values,
  testID,
}: {
  values: readonly (number | null)[];
  testID?: string;
}) {
  const styles = useStyles();
  const present = values.filter((v): v is number => v !== null);
  if (present.length < 2) return null;
  const min = Math.min(...present);
  const max = Math.max(...present);
  const span = max - min;
  return (
    <View
      style={styles.row}
      importantForAccessibility="no-hide-descendants"
      accessibilityElementsHidden
      testID={testID}
    >
      {values.map((v, i) => (
        <View
          key={i}
          style={[
            styles.bar,
            v === null
              ? styles.gap
              : {
                  height: span === 0 ? MIN_BAR : MIN_BAR + ((v - min) / span) * (HEIGHT - MIN_BAR),
                },
          ]}
        />
      ))}
    </View>
  );
}

const useStyles = makeStyles(({ colors }) => ({
  row: { flexDirection: 'row', alignItems: 'flex-end', height: HEIGHT, gap: 1 },
  bar: { flex: 1, borderRadius: 1, backgroundColor: colors.accent, opacity: 0.7 },
  gap: { height: 0 },
}));
