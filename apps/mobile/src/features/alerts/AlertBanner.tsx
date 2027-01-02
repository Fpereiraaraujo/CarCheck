import Ionicons from '@expo/vector-icons/Ionicons';
import { usePathname, useRouter } from 'expo-router';
import { useEffect } from 'react';
import { Pressable, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { dismissBanner, useBannerQueue } from '@/alerts/bannerQueue';
import type { Alert } from '@/alerts/types';
import { copy } from '@/copy/pt-BR';
import { AppText } from '@/design-system/components';
import { makeStyles, useTheme } from '@/design-system/theme';
import { radius, spacing, touch } from '@/design-system/tokens';
import { useMoving } from '@/obd/useMoving';

import { alertIcon, SEVERITY_TONE } from './alertVisual';

const b = copy.alerts.banner;
/** Informativo e atenção somem sozinhos (seguem no sino); o crítico fica até dispensar ou abrir. */
export const INFO_BANNER_MS = 4_000;
/** Tempo de ler com calma, sem cobrir o botão de voltar para sempre. */
export const WARNING_BANNER_MS = 12_000;
/** Com o carro andando, só o crítico aparece, curto e sem exigir toque. */
export const MOVING_BANNER_MS = 8_000;

/** A tela do assunto já mostra a situação (vencimentos, item de manutenção). */
const SUBJECT_SCREENS = ['/documentos', '/manutencao'];

/** O resultado já lista os códigos e a central já lista os avisos. Crítico aparece sempre. */
export function alreadyOnScreen(
  alert: Pick<Alert, 'severity' | 'category' | 'route'>,
  path: string,
) {
  if (alert.severity === 'critical') return false;
  if (path === '/alertas') return true;
  if (SUBJECT_SCREENS.some((s) => path.startsWith(s) && alert.route?.startsWith(s))) return true;
  return alert.category === 'diagnostic' && (path === '/resultado' || path === '/diagnostico');
}

/**
 * Aviso dentro do app, no topo, um por vez (fila com prioridade, nunca empilha modais).
 * Não bloqueia a tela: dá para seguir usando o app sem tocar nele.
 */
export function AlertBanner() {
  const queue = useBannerQueue();
  const path = usePathname();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { statusPalette, colors } = useTheme();
  const styles = useStyles();
  const moving = useMoving();
  const current = moving ? queue.find((a) => a.severity === 'critical') : queue[0];

  const id = current?.id;
  const autoHide = current
    ? moving
      ? MOVING_BANNER_MS
      : current.severity === 'info' || current.severity === 'success'
        ? INFO_BANNER_MS
        : current.severity === 'warning'
          ? WARNING_BANNER_MS
          : null
    : null;
  useEffect(() => {
    if (!id || autoHide === null) return;
    const t = setTimeout(() => dismissBanner(id), autoHide);
    return () => clearTimeout(t);
  }, [id, autoHide]);

  // A tela aberta já mostra o mesmo: o aviso só cobriria o conteúdo.
  const repeated = current !== undefined && alreadyOnScreen(current, path);
  useEffect(() => {
    if (id && repeated) dismissBanner(id);
  }, [id, repeated]);

  if (!current || repeated) return null;
  const palette = statusPalette[SEVERITY_TONE[current.severity]];
  const rest = queue.length - 1;
  const content = (
    <>
      <View style={[styles.icon, { backgroundColor: palette.background }]}>
        <Ionicons name={alertIcon(current)} size={22} color={palette.foreground} />
      </View>
      <View style={styles.text}>
        <AppText variant="bodyStrong" numberOfLines={3}>
          {current.title}
        </AppText>
        {moving ? null : (
          <>
            <AppText variant="caption" color={colors.textSecondary} numberOfLines={2}>
              {current.body}
            </AppText>
            <AppText variant="label" color={palette.foreground}>
              {rest > 0 ? `${b.see} · ${b.more(rest)}` : b.see}
            </AppText>
          </>
        )}
      </View>
    </>
  );
  return (
    <View
      pointerEvents="box-none"
      style={[styles.wrap, { top: insets.top + spacing.sm }]}
      accessibilityLiveRegion={current.severity === 'critical' ? 'assertive' : 'polite'}
    >
      <View style={styles.banner} testID="alert-banner" accessibilityRole="alert">
        <View style={[styles.stripe, { backgroundColor: palette.foreground }]} />
        {moving ? (
          <View style={styles.body}>{content}</View>
        ) : (
          <>
            <Pressable
              onPress={() => {
                dismissBanner(current.id);
                router.push({ pathname: '/alertas/[id]', params: { id: current.id } });
              }}
              accessibilityRole="button"
              accessibilityLabel={`${current.title}. ${current.body} ${b.see}`}
              style={({ pressed }) => [styles.body, pressed && styles.pressed]}
              testID="alert-banner-see"
            >
              {content}
            </Pressable>
            <Pressable
              onPress={() => dismissBanner(current.id)}
              accessibilityRole="button"
              accessibilityLabel={b.dismissLabel}
              style={styles.close}
              testID="alert-banner-dismiss"
            >
              <Ionicons name="close" size={22} color={colors.textSecondary} />
            </Pressable>
          </>
        )}
      </View>
    </View>
  );
}

const useStyles = makeStyles(({ colors, shadows }) => ({
  wrap: { position: 'absolute', left: spacing.md, right: spacing.md, zIndex: 100 },
  banner: {
    flexDirection: 'row',
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surfaceMuted,
    overflow: 'hidden',
    ...shadows.card,
    // Por cima dos cartões da tela: precisa se soltar do fundo.
    elevation: 8,
  },
  /** Faixa na cor da gravidade (o ícone e o texto também dizem). */
  stripe: { width: 5 },
  body: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.md,
    paddingVertical: spacing.md,
    paddingLeft: spacing.md,
  },
  pressed: { opacity: 0.8 },
  icon: { width: 44, height: 44, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  text: { flex: 1, gap: 2 },
  close: {
    minWidth: touch.minSize,
    minHeight: touch.minSize,
    alignItems: 'center',
    justifyContent: 'center',
  },
}));
