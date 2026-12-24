import Ionicons from '@expo/vector-icons/Ionicons';
import { Redirect, useRouter } from 'expo-router';
import { View } from 'react-native';

import { copy } from '@/copy/pt-BR';
import {
  AppText,
  Button,
  Card,
  ErrorState,
  ProgressBar,
  Screen,
  StatusBadge,
} from '@/design-system/components';
import { Radar } from '@/design-system/motion';
import { radius, spacing } from '@/design-system/tokens';
import { makeStyles, useTheme } from '@/design-system/theme';
import { useKeepAwake } from '@/native/keepAwake';
import { useObd } from '@/obd/ObdProvider';

import { connectionErrorAction } from '../shared/connectionError';

export function DiagnosticScreen() {
  const { colors } = useTheme();
  const styles = useStyles();
  const router = useRouter();
  const { state, service } = useObd();
  const { diagnostic, connection } = state;
  // Tela apagada para os temporizadores do Android e a verificação cai no meio.
  useKeepAwake('carcheck-diagnostic', diagnostic.status === 'RUNNING');
  const goHome = () => router.replace('/');

  // Terminou: vai direto para o resultado, sem mostrar por um instante a tela de "conecte".
  if (diagnostic.status === 'DONE') return <Redirect href="/resultado" />;

  if (diagnostic.status === 'FAILED') {
    return (
      <Screen title={copy.diagnostic.title} origin={state.origin} testID="diagnostic-screen">
        <ErrorState
          situation={diagnostic.code}
          onAction={() => {
            if (state.purchaseInspection) {
              router.replace('/comprar');
            } else {
              connectionErrorAction(diagnostic.code, service, goHome)();
              router.replace('/conexao');
            }
          }}
          secondary={
            diagnostic.result
              ? {
                  label: copy.diagnostic.seeWhatWasRead,
                  onPress: () => router.replace('/resultado'),
                }
              : { label: copy.common.backHome, onPress: goHome }
          }
        />
      </Screen>
    );
  }

  if (diagnostic.status !== 'RUNNING') {
    const ready = connection.step === 'READY';
    return (
      <Screen title={copy.diagnostic.title} origin={state.origin} testID="diagnostic-screen">
        <Card>
          <AppText variant="subtitle" accessibilityRole="header">
            {copy.diagnostic.notConnectedTitle}
          </AppText>
          <AppText color={colors.textSecondary}>{copy.diagnostic.notConnectedBody}</AppText>
          <Button
            label={ready ? copy.connection.startCheck : copy.diagnostic.goConnect}
            onPress={() =>
              state.purchaseInspection
                ? router.replace('/comprar')
                : ready
                  ? service.runDiagnostic()
                  : router.replace('/conexao')
            }
          />
        </Card>
      </Screen>
    );
  }

  const { progress } = diagnostic;
  return (
    <Screen
      title={copy.diagnostic.title}
      origin={state.origin}
      testID="diagnostic-screen"
      footer={
        <Button label={copy.common.cancel} variant="secondary" onPress={() => service.cancel()} />
      }
    >
      <Card>
        <View style={styles.reading}>
          <Radar color={colors.accent} testID="diagnostic-radar">
            <View style={styles.readingIcon}>
              <Ionicons name="pulse" size={36} color={colors.accent} />
            </View>
          </Radar>
        </View>
        {state.purchaseReadingFreezeFrame ? (
          <AppText variant="bodyStrong" accessibilityLiveRegion="polite">
            {copy.purchase.freezeFrameLoading}
          </AppText>
        ) : (
          <ProgressBar
            done={progress.done}
            total={progress.total}
            label={copy.diagnostic.progress(progress.done, progress.total)}
          />
        )}
        {progress.current ? (
          <AppText variant="bodyStrong" accessibilityLiveRegion="polite" style={styles.current}>
            {copy.requests[progress.current]}
          </AppText>
        ) : null}
      </Card>
      <StatusBadge tone="info" label={copy.diagnostic.keepParked} />
    </Screen>
  );
}

const useStyles = makeStyles(({ colors }) => ({
  current: { marginTop: spacing.sm },
  reading: { alignItems: 'center' },
  readingIcon: {
    width: 72,
    height: 72,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.primarySoft,
  },
}));
