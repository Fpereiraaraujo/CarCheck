import { View } from 'react-native';
import Svg, { Circle, Polyline } from 'react-native-svg';

import { copy } from '@/copy/pt-BR';
import { AppText } from '@/design-system/components';
import { makeStyles, useTheme } from '@/design-system/theme';
import { radius, spacing } from '@/design-system/tokens';
import { projectRoute, type RoutePoint } from '@/drives/route';

const W = 320;
const H = 200;

/** Desenho do caminho (sem mapa de ruas: nada sai do celular). */
export function RouteMap({ route }: { route: readonly RoutePoint[] }) {
  const { colors, statusPalette } = useTheme();
  const styles = useStyles();
  const pts = projectRoute(route, W, H, 14);
  const first = pts[0];
  const last = pts[pts.length - 1];
  return (
    <View style={styles.box} testID="route-map">
      <Svg width="100%" height={H} viewBox={`0 0 ${W} ${H}`}>
        <Polyline
          points={pts.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ')}
          fill="none"
          stroke={colors.telemetry}
          strokeWidth={4}
          strokeLinejoin="round"
          strokeLinecap="round"
        />
        {first ? (
          <Circle cx={first.x} cy={first.y} r={7} fill={statusPalette.ok.foreground} />
        ) : null}
        {last ? <Circle cx={last.x} cy={last.y} r={7} fill={colors.primary} /> : null}
      </Svg>
      <View style={styles.legend}>
        <AppText variant="caption" color={statusPalette.ok.foreground}>
          {`● ${copy.drives.routeStart}`}
        </AppText>
        <AppText variant="caption" color={colors.primary}>
          {`● ${copy.drives.routeEnd}`}
        </AppText>
      </View>
    </View>
  );
}

const useStyles = makeStyles(({ colors }) => ({
  box: {
    backgroundColor: colors.surfaceMuted,
    borderRadius: radius.md,
    padding: spacing.sm,
    gap: spacing.xs,
  },
  legend: { flexDirection: 'row', gap: spacing.md, justifyContent: 'center' },
}));
