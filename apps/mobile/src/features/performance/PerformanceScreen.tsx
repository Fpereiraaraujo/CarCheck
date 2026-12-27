import { useRouter } from 'expo-router';
import { useEffect } from 'react';
import { View } from 'react-native';

import { copy } from '@/copy/pt-BR';
import { useConfirmDestructive } from '@/design-system/confirm';
import {
  AppText,
  Button,
  Card,
  Screen,
  EmptyState,
  ListRow,
  RowList,
} from '@/design-system/components';
import { formatDateTime, nowMs } from '@/design-system/format';
import { makeStyles, useTheme } from '@/design-system/theme';
import { spacing } from '@/design-system/tokens';
import { useKeepAwake } from '@/native/keepAwake';
import { useObd } from '@/obd/ObdProvider';
import {
  armMeter,
  cancelMeter,
  requestMeterEnd,
  resetMeter,
  useMeterState,
} from '@/performance/performanceMeter';
import { bestRun, removeRun, useRuns, type PerformanceRun } from '@/performance/performanceStore';
import type { RunKind } from '@/performance/runs';
import { useVehicle } from '@/vehicle/vehicle';

import { useGoBack } from '../shared/navigation';
import { RemoveButton } from '../shared/RemoveButton';

const p = copy.performance;
const KINDS: RunKind[] = ['ZERO_100', 'SIXTY_100'];

function RunRow({ run, big = false }: { run: PerformanceRun; big?: boolean }) {
  const { colors } = useTheme();
  const styles = useStyles();
  return (
    <View style={styles.row} testID={`run-${run.kind}`}>
      <AppText style={styles.flex}>
        {p.kinds[run.kind]}
        {run.origin === 'SIMULATED' ? ` (${p.simulated})` : ''}
      </AppText>
      <AppText variant={big ? 'title' : 'bodyStrong'} color={big ? colors.telemetry : colors.text}>
        {p.seconds(run.seconds)}
      </AppText>
    </View>
  );
}

/** Medidor de 0 a 100 e retomada. Nada de número na tela com o carro andando. */
export function PerformanceScreen() {
  const { colors, statusPalette } = useTheme();
  const router = useRouter();
  const goBack = useGoBack();
  const confirmDestructive = useConfirmDestructive();
  const car = useVehicle();
  const { state, service } = useObd();
  const meter = useMeterState();
  const runs = useRuns(car?.id ?? null);
  const measuring = meter.status === 'ARMED' || meter.status === 'STARTING';
  useKeepAwake('performance', measuring);
  // Saiu da tela: cancela uma medição que ainda não terminou.
  useEffect(() => () => cancelMeter(), []);

  if (!car)
    return (
      <Screen title={p.title} onBack={goBack} testID="performance-screen">
        <EmptyState icon="stopwatch-outline" title={p.needCar} />
      </Screen>
    );

  if (state.purchaseInspection && !measuring)
    return (
      <Screen title={p.title} origin={state.origin} onBack={goBack} testID="performance-screen">
        <Card>
          <AppText>{copy.purchase.inspectionAlert}</AppText>
        </Card>
      </Screen>
    );

  const connected = state.connection.step === 'READY';
  const arm = () =>
    void armMeter(service, {
      carId: car.id,
      now: nowMs,
      newId: (i) => `${nowMs().toString(36)}-${i}`,
    });

  // Medindo: só texto e botões. Nenhum número (o carro pode estar andando).
  if (measuring)
    return (
      <Screen title={p.title} origin={state.origin} testID="performance-screen">
        <Card glow testID="performance-measuring">
          <AppText variant="hero" color={colors.telemetry}>
            {meter.status === 'STARTING' ? '…' : p.armed}
          </AppText>
          <AppText>
            {meter.status === 'STARTING'
              ? p.starting
              : meter.endRequested
                ? p.endRequested
                : p.armedBody}
          </AppText>
        </Card>
        <Button
          label={p.end}
          variant="secondary"
          onPress={requestMeterEnd}
          testID="performance-end"
        />
        <Button label={p.cancel} variant="ghost" onPress={cancelMeter} />
      </Screen>
    );

  return (
    <Screen title={p.title} origin={state.origin} onBack={goBack} testID="performance-screen">
      <AppText color={colors.textSecondary}>{p.intro}</AppText>
      <Card>
        <AppText color={statusPalette.attention.foreground}>{p.safety}</AppText>
      </Card>

      {meter.status === 'NEEDS_STOP' ? (
        <AppText color={statusPalette.attention.foreground} testID="performance-needs-stop">
          {p.needsStop}
        </AppText>
      ) : null}

      {meter.status === 'DONE' ? (
        <Card glow testID="performance-result">
          <AppText variant="subtitle" accessibilityRole="header">
            {p.resultTitle}
          </AppText>
          {meter.runs.length === 0 ? (
            <AppText testID="performance-no-runs">
              {meter.end ? p.ends[meter.end] : p.noRuns}
            </AppText>
          ) : (
            <>
              {meter.runs.map((r) => (
                <RunRow key={r.id} run={r} big />
              ))}
              <AppText variant="caption" color={colors.textSecondary}>
                {p.precision(
                  Math.min(...meter.runs.map((r) => r.hz))
                    .toFixed(1)
                    .replace('.', ','),
                )}
              </AppText>
              {meter.end ? (
                <AppText variant="caption" color={colors.textSecondary}>
                  {p.ends[meter.end]}
                </AppText>
              ) : null}
            </>
          )}
        </Card>
      ) : null}

      {connected ? (
        <Button
          label={meter.status === 'DONE' ? p.again : p.arm}
          icon="stopwatch-outline"
          onPress={() => {
            resetMeter();
            arm();
          }}
          testID="performance-arm"
        />
      ) : (
        <Button
          label={copy.live.connect}
          icon="bluetooth"
          onPress={() => router.push('/conexao')}
        />
      )}

      <Card>
        <AppText variant="subtitle" accessibilityRole="header">
          {p.bestTitle}
        </AppText>
        {runs.length === 0 ? (
          <AppText color={colors.textSecondary}>{p.noBest}</AppText>
        ) : (
          KINDS.map((k) => {
            const best = bestRun(runs, k);
            return best ? <RunRow key={k} run={best} /> : null;
          })
        )}
      </Card>

      {runs.length > 0 ? (
        <>
          <AppText variant="section" accessibilityRole="header">
            {p.historyTitle}
          </AppText>
          <RowList>
            {runs.map((r) => (
              <ListRow
                key={r.id}
                icon="stopwatch-outline"
                title={`${p.kinds[r.kind]}${r.origin === 'SIMULATED' ? ` (${p.simulated})` : ''}`}
                subtitle={formatDateTime(r.at)}
                value={p.seconds(r.seconds)}
                strongValue
                action={
                  <RemoveButton
                    label={p.remove}
                    onPress={() =>
                      confirmDestructive(p.removeTitle, p.removeBody, () => removeRun(r.id))
                    }
                  />
                }
              />
            ))}
          </RowList>
        </>
      ) : null}
    </Screen>
  );
}

const useStyles = makeStyles(() => ({
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  flex: { flex: 1 },
}));
