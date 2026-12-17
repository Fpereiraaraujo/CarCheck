import type { DataOrigin } from '@carcheck/obd-core';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useContext, type ReactNode } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import { SafeAreaInsetsContext } from 'react-native-safe-area-context';

import { copy } from '@/copy/pt-BR';

import { spacing, touch } from '../tokens';
import { makeStyles, useTheme } from '../theme';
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
}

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
}: ScreenProps) {
  const { colors } = useTheme();
  const styles = useStyles();
  // Margens da área segura por JS, não pelo SafeAreaView nativo: no Android, ao voltar para
  // uma aba, o nativo às vezes ficava sem margem (faixa por cima da barra de status, tela vazia).
  // Sem provedor (testes de tela isolada): sem margens.
  const insets = useContext(SafeAreaInsetsContext) ?? NO_INSETS;
  return (
    <View
      style={[
        styles.safeArea,
        {
          paddingTop: insets.top,
          paddingLeft: insets.left,
          paddingRight: insets.right,
          paddingBottom: inTabs ? 0 : insets.bottom,
        },
      ]}
      testID={testID}
    >
      {origin ? <SimulatedDataBanner origin={origin} /> : null}
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <View style={styles.inner}>
          {onBack ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={copy.common.back}
              onPress={onBack}
              hitSlop={8}
              style={styles.back}
            >
              <Ionicons name="chevron-back" size={22} color={colors.accent} />
              <AppText variant="bodyStrong" color={colors.accent}>
                {copy.common.back}
              </AppText>
            </Pressable>
          ) : null}
          {title ? (
            <AppText variant="title" accessibilityRole="header">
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
    backgroundImage: colors.backdrop,
  },
  content: {
    flexGrow: 1,
    padding: spacing.md,
    paddingBottom: spacing.xl,
    alignItems: 'center',
  },
  /** Em tablet o conteúdo não estica além de 640 dp. */
  inner: {
    width: '100%',
    maxWidth: 640,
    gap: spacing.md,
  },
  back: {
    minHeight: touch.minSize,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    alignSelf: 'flex-start',
  },
  footer: {
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderTopWidth: 1,
    borderTopColor: colors.border,
    backgroundColor: colors.surface,
    alignItems: 'center',
  },
}));
