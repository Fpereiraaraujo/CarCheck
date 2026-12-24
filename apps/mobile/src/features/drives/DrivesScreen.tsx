import { useRouter } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { copy } from '@/copy/pt-BR';
import { useConfirmDestructive } from '@/design-system/confirm';
import {
  AppText,
  Button,
  Card,
  MoreInfo,
  NavRow,
  Screen,
  SwitchRow,
} from '@/design-system/components';
import { formatDateTime, nowMs } from '@/design-system/format';
import { makeStyles, useTheme } from '@/design-system/theme';
import { spacing } from '@/design-system/tokens';
import { rateStyle } from '@/drives/analysis';
import { useDriveRecorder } from '@/drives/DriveProvider';
import { useDriveState } from '@/drives/driveRecorder';
import { clearRoutes, setDriveSettings, useDriveSettings, useDrives } from '@/drives/driveStore';
import { gpsAvailable, requestLocation } from '@/native/location';
import { useObd } from '@/obd/ObdProvider';
import { monthRange } from '@/expenses/expenses';
import { useVehicle } from '@/vehicle/vehicle';

import { formatDecimal } from '../expenses/expenseForm';
import { useGoBack } from '../shared/navigation';
import { driveCsv } from './driveCsv';
import { shareConversation } from '../scannerTest/shareConversation';

const d = copy.drives;

/** Diário de viagens: estado da gravação, ajustes e a lista. Sem números com o carro andando. */
export function DrivesScreen() {
  const { colors, statusPalette } = useTheme();
  const styles = useStyles();
  const router = useRouter();
  const goBack = useGoBack();
  const confirmDestructive = useConfirmDestructive();
  const car = useVehicle();
  const { state } = useObd();
  const drive = useDriveState();
  const recorder = useDriveRecorder();
  const settings = useDriveSettings();
  const drives = useDrives(car?.id ?? null);
  const [gpsMsg, setGpsMsg] = useState<string | null>(null);
  const [exporting, setExporting] = useState(false);
  const [exportFailed, setExportFailed] = useState(false);
  const [now] = useState(nowMs);

  if (!car)
    return (
      <Screen title={d.title} onBack={goBack} testID="drives-screen">
        <Card>
          <AppText>{d.needCar}</AppText>
        </Card>
      </Screen>
    );

  const connected = state.connection.step === 'READY';
  const recording = drive.status === 'RECORDING';
  const statusLine = recording
    ? d.status.RECORDING
    : !connected
      ? d.status.NOT_CONNECTED
      : drive.status === 'OFF'
        ? d.status.OFF
        : settings.auto
          ? d.status.WATCHING
          : d.status.WATCHING_MANUAL;

  const setGps = async (on: boolean) => {
    setGpsMsg(null);
    if (!on) return setDriveSettings({ gps: false });
    const p = await requestLocation();
    if (p === 'GRANTED') setDriveSettings({ gps: true });
    else setGpsMsg(p === 'DENIED' ? d.gpsDenied : d.gpsUnavailable);
  };

  const { from, to } = monthRange(now);
  const month = drives.filter((x) => x.startedAt >= from && x.startedAt < to);
  const monthKm = month.reduce((s, x) => s + x.km, 0);
  const monthMs = month.reduce((s, x) => s + (x.endedAt - x.startedAt), 0);

  return (
    <Screen title={d.title} origin={state.origin} onBack={goBack} testID="drives-screen">
      <MoreInfo text={d.intro} />

      <Card glow={recording} testID="drives-status">
        <AppText variant="subtitle" testID="drives-status-text">
          {statusLine}
        </AppText>
        {recording ? (
          <>
            <AppText color={colors.textSecondary}>{d.status.RECORDING_BODY}</AppText>
            <Button
              label={d.endNow}
              variant="secondary"
              onPress={() => recorder?.endNow()}
              testID="drives-end"
            />
          </>
        ) : connected ? (
          <Button
            label={d.startNow}
            variant="secondary"
            icon="play"
            onPress={() => recorder?.startNow()}
            testID="drives-start"
          />
        ) : (
          <Button
            label={copy.home.checkCar}
            icon="bluetooth"
            onPress={() => router.push('/conexao')}
          />
        )}
        {drive.status === 'SAVED' && drive.record.carId === car.id ? (
          <View style={styles.saved} testID="drives-saved">
            <AppText variant="bodyStrong" color={statusPalette.ok.foreground}>
              {d.saved}
            </AppText>
            <Button
              label={d.seeTrip}
              variant="ghost"
              onPress={() => {
                recorder?.acknowledge();
                router.push({ pathname: '/viagens/[id]', params: { id: drive.record.id } });
              }}
            />
          </View>
        ) : null}
      </Card>

      <NavRow
        icon="leaf-outline"
        title={d.styleLink}
        subtitle={d.styleLinkHint}
        onPress={() => router.push('/viagens/estilo')}
        testID="drives-style"
      />

      {recording ? (
        <AppText color={colors.textSecondary}>{d.hiddenWhileDriving}</AppText>
      ) : (
        <>
          {month.length > 0 ? (
            <Card>
              <AppText variant="subtitle" accessibilityRole="header">
                {d.monthTitle}
              </AppText>
              <AppText testID="drives-month">
                {[d.monthTrips(month.length), d.km(monthKm), d.duration(monthMs)].join(' · ')}
              </AppText>
            </Card>
          ) : null}
          <Card>
            <AppText variant="subtitle" accessibilityRole="header">
              {d.listTitle}
            </AppText>
            {drives.length > 0 ? (
              <>
                <Button
                  label={exporting ? copy.benchmark.exportBusy : copy.benchmark.driveExport}
                  variant="secondary"
                  icon="download-outline"
                  disabled={exporting}
                  testID="drives-export"
                  onPress={() => {
                    setExporting(true);
                    setExportFailed(false);
                    void shareConversation(
                      driveCsv(drives, car.id),
                      'raiox-motor-viagens.csv',
                      copy.benchmark.driveExport,
                      'text/csv',
                    )
                      .then((outcome) => setExportFailed(outcome === 'FAILED'))
                      .catch(() => setExportFailed(true))
                      .finally(() => setExporting(false));
                  }}
                />
                <AppText variant="caption" color={colors.textSecondary}>
                  {copy.benchmark.driveExportNote}
                </AppText>
                {exportFailed ? <AppText>{copy.benchmark.exportFailed}</AppText> : null}
              </>
            ) : null}
            {drives.length === 0 ? (
              <AppText color={colors.textSecondary} testID="drives-empty">
                {d.empty}
              </AppText>
            ) : (
              drives.map((x) => {
                const rating = rateStyle(x.style, x.km).rating;
                return (
                  <NavRow
                    key={x.id}
                    icon={x.route ? 'map-outline' : 'car-outline'}
                    title={formatDateTime(x.startedAt)}
                    subtitle={[
                      d.item(d.km(x.km), d.duration(x.endedAt - x.startedAt)),
                      x.kmPerL !== null ? d.kmPerL(formatDecimal(x.kmPerL)) : null,
                      copy.drivingStyle.ratings[rating],
                    ]
                      .filter(Boolean)
                      .join(' · ')}
                    onPress={() => router.push({ pathname: '/viagens/[id]', params: { id: x.id } })}
                    testID="drive-item"
                  />
                );
              })
            )}
          </Card>
        </>
      )}

      <Card>
        <AppText variant="subtitle" accessibilityRole="header">
          {d.settingsTitle}
        </AppText>
        <SwitchRow
          label={d.auto}
          hint={d.autoHint}
          value={settings.auto}
          onChange={(auto) => setDriveSettings({ auto })}
          testID="drives-auto"
        />
        {gpsAvailable() ? (
          <SwitchRow
            label={d.gps}
            hint={d.gpsHint}
            value={settings.gps}
            onChange={(v) => void setGps(v)}
            testID="drives-gps"
          />
        ) : null}
        {gpsMsg ? (
          <AppText color={statusPalette.attention.foreground} testID="drives-gps-msg">
            {gpsMsg}
          </AppText>
        ) : null}
        {drives.some((x) => x.route) ? (
          <Button
            label={d.clearRoutes}
            variant="ghost"
            onPress={() => confirmDestructive(d.clearRoutesTitle, d.clearRoutesBody, clearRoutes)}
          />
        ) : null}
      </Card>
    </Screen>
  );
}

const useStyles = makeStyles(() => ({
  saved: { gap: spacing.xs },
}));
