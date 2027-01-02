import type { DataOrigin } from '@carcheck/obd-core';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { Pressable, ScrollView, View, useWindowDimensions } from 'react-native';
import { SafeAreaInsetsContext } from 'react-native-safe-area-context';

import { copy } from '@/copy/pt-BR';

import { radius, spacing, touch } from '../tokens';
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
  /**
   * Explicação de apoio atrás de um "ⓘ" no canto do cabeçalho (no lugar de um "Saiba mais"
   * solto no topo). Aviso de segurança e confirmação não vão aqui: ficam sempre visíveis.
   */
  info?: string | readonly string[];
  /** Conversa: a cada valor novo, a lista rola até o fim (a mensagem mais nova). */
  scrollToEnd?: string | undefined;
  /** Tela deitada (multimídia, tablet): o conteúdo usa a largura toda. */
  fullWidth?: boolean;
}

/** Largura de uma maiúscula da Michroma, em relação ao tamanho da letra, com o espaçamento. */
const TITLE_ADVANCE = 1.12;
/** Menor letra do título ao lado da seta; abaixo disso ele ganha a linha inteira. */
const MIN_TITLE = 11;

/**
 * Largura do título inteiro numa linha, em "em": maiúscula média da Michroma 1,01 + espaçamento
 * 0,04, espaço 0,28 + 0,04 (medidos na fonte), com 5% de folga.
 */
export const titleEm = (title: string) =>
  [...title].reduce((n, c) => n + (c === ' ' ? 0.33 : 1.06), 0) * 1.05;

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
  info,
  scrollToEnd,
  fullWidth = false,
}: ScreenProps) {
  const { colors } = useTheme();
  const styles = useStyles();
  const [infoOpen, setInfoOpen] = useState(false);
  const infoButton =
    info && !headerRight ? (
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={copy.common.moreInfo}
        accessibilityState={{ expanded: infoOpen }}
        onPress={() => setInfoOpen(!infoOpen)}
        hitSlop={8}
        style={[styles.back, styles.sideRight]}
        testID={testID ? `${testID}-info` : 'screen-info'}
      >
        <Ionicons
          name={infoOpen ? 'information-circle' : 'information-circle-outline'}
          size={26}
          color={colors.textSecondary}
        />
      </Pressable>
    ) : null;
  const { width, fontScale } = useWindowDimensions();
  const side = headerLeft ? 84 : 48;
  const titleWidth = Math.min(width - 40, 640) - 2 * side - 2 * spacing.sm;
  const longest = Math.max(...(title ?? '').split(/\s+/).map((word) => word.length));
  const base = (title?.length ?? 0) > 12 || headerLeft != null ? 16 : 20;
  const full = Math.min(width - 40, 640);
  // Título numa linha só: a letra diminui até ele caber ao lado da seta. Se ficaria pequeno
  // demais, ganha a linha inteira embaixo; só com letra muito grande ele quebra em palavras.
  const oneLine = (room: number) => Math.min(base, room / (titleEm(title ?? '') * fontScale));
  // O Android parte a palavra que não cabe ("ABASTE/CIMENTO"): a letra diminui até ela caber.
  const wordFit = (room: number) => Math.min(base, room / (longest * TITLE_ADVANCE * fontScale));
  const separate = !!title && oneLine(titleWidth) < MIN_TITLE;
  const wrap = separate && oneLine(full) < MIN_TITLE;
  const titleSize = !separate ? oneLine(titleWidth) : wrap ? wordFit(full) : oneLine(full);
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
  const endPending = useRef(false);
  useEffect(() => {
    if (scrollToEnd === undefined) return;
    endPending.current = true;
    scroll.current?.scrollToEnd({ animated: true });
  }, [scrollToEnd, scroll]);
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
        onContentSizeChange={() => {
          // O conteúdo novo só tem tamanho depois do efeito acima.
          if (endPending.current) scroll.current?.scrollToEnd({ animated: true });
          endPending.current = false;
        }}
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
      >
        <View style={[styles.inner, fullWidth && styles.fullWidth]}>
          {onBack || title || headerRight || headerLeft || infoButton ? (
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
                  numberOfLines={1}
                  adjustsFontSizeToFit
                  minimumFontScale={0.85}
                >
                  {title}
                </AppText>
              ) : (
                <View style={styles.flex} />
              )}
              <View style={[styles.side, styles.sideRight, { width: headerLeft ? 84 : 48 }]}>
                {headerRight ?? infoButton}
              </View>
            </View>
          ) : null}
          {title && separate ? (
            <AppText
              variant="title"
              accessibilityRole="header"
              style={[styles.center, titleFit]}
              numberOfLines={wrap ? 3 : 1}
              adjustsFontSizeToFit={!wrap}
              minimumFontScale={0.85}
            >
              {title}
            </AppText>
          ) : null}
          {info && infoOpen ? (
            <View style={styles.info} testID={testID ? `${testID}-info-text` : undefined}>
              {(typeof info === 'string' ? [info] : info).map((p) => (
                <AppText key={p} variant="caption" color={colors.textSecondary}>
                  {p}
                </AppText>
              ))}
            </View>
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
  fullWidth: { maxWidth: '100%' },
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
  info: {
    gap: spacing.xs,
    padding: spacing.md,
    borderRadius: radius.lg,
    backgroundColor: colors.surface,
  },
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
