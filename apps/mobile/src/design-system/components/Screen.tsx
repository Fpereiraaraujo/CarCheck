import type { DataOrigin } from '@carcheck/obd-core';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useContext, type ReactNode } from 'react';
import { Pressable, ScrollView, View, useWindowDimensions } from 'react-native';
import { SafeAreaInsetsContext } from 'react-native-safe-area-context';

import { copy } from '@/copy/pt-BR';

import { spacing, touch } from '../tokens';
import { makeStyles, useTheme } from '../theme';
import { useKeyboardSpace } from '../useKeyboardSpace';
import { AppText } from './AppText';
import { SimulatedDataBanner } from './SimulatedDataBanner';

const NO_INSETS = { top: 0, right: 0, bottom: 0, left: 0 };

export interface ScreenProps {
  title?: string;
  /** Origem dos dados mostrados; SIMULATED/REPLAY exibem a faixa de aviso. */
  origin?: DataOrigin;
  onBack?: () => void;
  footer?: ReactNode;
  children: ReactNode;
  testID?: string;
  /** Tela dentro das abas: a barra de abas já cuida da margem de baixo. */
  inTabs?: boolean;
  /** Botão redondo no canto direito do cabeçalho (compartilhar, buscar...). */
  headerRight?: ReactNode;
  /** Ícones no canto esquerdo, quando a tela não tem Voltar (abas). */
  headerLeft?: ReactNode;
}

/** Largura de uma maiúscula da Michroma, em relação ao tamanho da letra, com o espaçamento. */
const TITLE_ADVANCE = 1.12;
/** Menor letra do título ao lado da seta; abaixo disso ele ganha a linha inteira. */
const MIN_TITLE = 12;

/**
 * Esqueleto de toda tela: área segura, faixa de origem, título e conteúdo rolável
 * (necessário para fonte em 200%). O rodapé fica fixo embaixo.
 */
export function Screen({
  title,
  origin,
  onBack,
  footer,
  children,
  testID,
  inTabs = false,
  headerRight,
  headerLeft,
}: ScreenProps) {
  const { colors } = useTheme();
  const styles = useStyles();
  const { width, fontScale } = useWindowDimensions();
  const side = headerLeft ? 84 : 48;
  const titleWidth = Math.min(width - 40, 640) - 2 * side - 2 * spacing.sm;
  const longest = Math.max(...(title ?? '').split(/\s+/).map((word) => word.length));
  const base = (title?.length ?? 0) > 12 || headerLeft != null ? 16 : 20;
  // O Android parte a palavra que não cabe ("ABASTE/CIMENTO"): a letra diminui até ela caber.
  const fit = (room: number) => Math.min(base, room / (longest * TITLE_ADVANCE * fontScale));
  const separate = !!title && fit(titleWidth) < MIN_TITLE;
  const titleSize = fit(separate ? Math.min(width - 40, 640) : titleWidth);
  const titleFit = {
    fontSize: titleSize,
    lineHeight: Math.round(titleSize * 1.4),
    letterSpacing: titleSize * 0.04,
  };

  // Margens da área segura por JS, não pelo SafeAreaView nativo: no Android, ao voltar para
  // uma aba, o nativo às vezes ficava sem margem (faixa por cima da barra de status, tela vazia).
  // Sem provedor (testes de tela isolada): sem margens.
  const insets = useContext(SafeAreaInsetsContext) ?? NO_INSETS;
  const { root, scroll, space: keyboardSpace, onScroll, onLayout } = useKeyboardSpace();
  return (
    <View
      ref={root}
      style={[
        styles.safeArea,
        {
          paddingTop: insets.top,
          paddingLeft: insets.left,
          paddingRight: insets.right,
          paddingBottom: Math.max(inTabs ? 0 : insets.bottom, keyboardSpace),
        },
      ]}
      testID={testID}
    >
      {origin ? <SimulatedDataBanner origin={origin} /> : null}
      <ScrollView
        ref={scroll}
        onScroll={onScroll}
        scrollEventThrottle={16}
        onLayout={onLayout}
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
      >
        <View style={styles.inner}>
          {onBack || title || headerRight || headerLeft ? (
            <View style={styles.header}>
              <View style={[styles.side, { width: headerLeft ? 84 : 48 }]}>
                {onBack ? (
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={copy.common.back}
                    onPress={onBack}
                    hitSlop={8}
                    style={styles.back}
                  >
                    <Ionicons name="chevron-back" size={26} color={colors.text} />
                  </Pressable>
                ) : (
                  headerLeft
                )}
              </View>
              {title && !separate ? (
                <AppText
                  variant="title"
                  accessibilityRole="header"
                  style={[styles.title, titleFit]}
                  numberOfLines={title.includes(' ') ? 3 : 1}
                >
                  {title}
                </AppText>
              ) : (
                <View style={styles.flex} />
              )}
              <View style={[styles.side, styles.sideRight, { width: headerLeft ? 84 : 48 }]}>
                {headerRight}
              </View>
            </View>
          ) : null}
          {title && separate ? (
            <AppText variant="title" accessibilityRole="header" style={[styles.center, titleFit]}>
              {title}
            </AppText>
          ) : null}
          {children}
        </View>
      </ScrollView>
      {footer ? (
        <View style={styles.footer}>
          <View style={styles.inner}>{footer}</View>
        </View>
      ) : null}
    </View>
  );
}

const useStyles = makeStyles(({ colors }) => ({
  safeArea: {
    flex: 1,
    backgroundColor: colors.background,
  },
  content: {
    flexGrow: 1,
    paddingHorizontal: spacing.md + 4,
    paddingTop: spacing.sm,
    paddingBottom: spacing.xl,
    alignItems: 'center',
  },
  /** Em tablet o conteúdo não estica além de 640 dp. */
  inner: {
    width: '100%',
    maxWidth: 640,
    gap: spacing.md,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    minHeight: touch.minSize,
  },
  side: { alignItems: 'flex-start', justifyContent: 'center' },
  sideRight: { alignItems: 'flex-end' },
  title: { flex: 1, textAlign: 'center' },
  center: { textAlign: 'center' },
  flex: { flex: 1 },
  back: {
    minHeight: touch.minSize,
    minWidth: touch.minSize,
    justifyContent: 'center',
  },
  footer: {
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderTopWidth: 1,
    borderTopColor: colors.border,
    backgroundColor: colors.background,
    alignItems: 'center',
  },
}));
