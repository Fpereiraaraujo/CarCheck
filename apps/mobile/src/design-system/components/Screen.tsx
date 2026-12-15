import type { DataOrigin } from '@carcheck/obd-core';
import Ionicons from '@expo/vector-icons/Ionicons';
import type { ReactNode } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { copy } from '@/copy/pt-BR';

import { spacing, touch } from '../tokens';
import { makeStyles, useTheme } from '../theme';
import { AppText } from './AppText';
import { SimulatedDataBanner } from './SimulatedDataBanner';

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
  return (
    <SafeAreaView
      style={styles.safeArea}
      edges={inTabs ? ['top', 'left', 'right'] : ['top', 'bottom', 'left', 'right']}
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
    </SafeAreaView>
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
