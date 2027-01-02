import Ionicons from '@expo/vector-icons/Ionicons';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Switch, View } from 'react-native';

import {
  enableNativeAlerts,
  openNotificationSettings,
  type NativeOutcome,
} from '@/alerts/nativeNotifications';
import {
  DAYS_BEFORE_OPTIONS,
  FUEL_THRESHOLDS,
  KM_BEFORE_OPTIONS,
  updateAlertSettings,
  useAlertSettings,
  type AlertSettings,
} from '@/alerts/settings';
import { isBlocked, useNotificationPermission } from '@/alerts/useNotificationPermission';
import { copy } from '@/copy/pt-BR';
import { AppText, Button, Card, MoreInfo, Screen } from '@/design-system/components';
import { formatThousands, nowMs } from '@/design-system/format';
import { makeStyles, useTheme } from '@/design-system/theme';
import { spacing, touch, type IconName } from '@/design-system/tokens';
import { getMaintenance } from '@/maintenance/maintenance';
import { disableReminders, enableReminders, refreshRemindersNow } from '@/maintenance/reminders';
import { appPushDeps, pushConfig, syncPush, type PushOutcome } from '@/notifications/push';
import { getGarage } from '@/vehicle/vehicle';

import { useGoBack } from '../shared/navigation';
import { CATEGORY_ICON } from './alertVisual';
import { FilterChips } from './FilterChips';

const t = copy.alerts.settingsScreen;
type BoolKey = {
  [K in keyof AlertSettings]: AlertSettings[K] extends boolean ? K : never;
}[keyof AlertSettings];

/** Preferências da central. Não passa por cima da permissão do Android. */
export function AlertSettingsScreen() {
  const { colors } = useTheme();
  const goBack = useGoBack();
  const s = useAlertSettings();
  const [nativeMsg, setNativeMsg] = useState<NativeOutcome | null>(null);
  const [permission, recheckPermission] = useNotificationPermission();
  // Ligado aqui, mas bloqueado no Android: um alerta crítico não chegaria e a tela não dizia.
  const blocked = s.native && isBlocked(permission);
  const [pushMsg, setPushMsg] = useState<PushOutcome | null>(null);
  const router = useRouter();
  const hasServer = pushConfig() !== null;

  const setRemote = async (value: boolean) => {
    updateAlertSettings({ remote: value });
    if (value && !s.native) {
      const outcome = await enableNativeAlerts(s.sound);
      setNativeMsg(outcome);
      if (outcome === 'ENABLED') updateAlertSettings({ native: true });
    }
    setPushMsg(await syncPush(value, appPushDeps));
  };

  const toggle = (key: BoolKey) => (value: boolean) => updateAlertSettings({ [key]: value });

  const allowNative = async () => {
    const outcome = await enableNativeAlerts(s.sound);
    if (outcome === 'ENABLED') recheckPermission();
    else openNotificationSettings();
  };

  const setNative = async (value: boolean) => {
    if (!value) {
      updateAlertSettings({ native: false });
      setNativeMsg(null);
      await disableReminders(getGarage(), getMaintenance(), nowMs());
      return;
    }
    const outcome = await enableNativeAlerts(s.sound);
    setNativeMsg(outcome);
    if (outcome !== 'ENABLED') return;
    updateAlertSettings({ native: true });
    recheckPermission();
    // Os lembretes de manutenção agendados (que chegam com o app fechado) vêm junto.
    await enableReminders(getGarage(), getMaintenance(), nowMs());
  };

  return (
    <Screen title={t.title} onBack={goBack} info={t.intro} testID="alert-settings">
      <Section title={t.sections.car}>
        <SwitchRow
          label={t.diagnostic}
          value={s.diagnostic}
          onChange={toggle('diagnostic')}
          id="diagnostic"
          icon={CATEGORY_ICON.diagnostic}
        />
        <SwitchRow
          label={t.fuel}
          value={s.fuel}
          onChange={toggle('fuel')}
          id="fuel"
          icon={CATEGORY_ICON.fuel}
        />
        {s.fuel ? (
          <View style={{ gap: spacing.xs }}>
            <AppText variant="caption" color={colors.textSecondary}>
              {t.fuelThreshold}
            </AppText>
            <FilterChips
              label={t.fuelThreshold}
              value={String(s.fuelThreshold)}
              onChange={(v) => updateAlertSettings({ fuelThreshold: Number(v) })}
              options={FUEL_THRESHOLDS.map((n) => ({ value: String(n), label: `${n}%` }))}
              testID="alert-settings-fuel-threshold"
            />
            <MoreInfo text={t.fuelHint} />
            <SwitchRow
              label={t.fuelEarly}
              value={s.fuelEarly}
              onChange={toggle('fuelEarly')}
              id="fuelEarly"
              icon="information-circle-outline"
            />
          </View>
        ) : null}
        <SwitchRow
          label={t.temperature}
          value={s.temperature}
          onChange={toggle('temperature')}
          id="temperature"
          icon={CATEGORY_ICON.temperature}
        />
        <SwitchRow
          label={t.electrical}
          value={s.electrical}
          onChange={toggle('electrical')}
          id="electrical"
          icon={CATEGORY_ICON.electrical}
        />
        <SwitchRow
          label={t.sensorLimits}
          value={s.sensorLimits}
          onChange={toggle('sensorLimits')}
          id="sensorLimits"
          icon={CATEGORY_ICON.sensor}
        />
        <SwitchRow
          label={t.connection}
          value={s.connection}
          onChange={toggle('connection')}
          id="connection"
          icon={CATEGORY_ICON.connection}
        />
      </Section>

      <Section title={t.sections.driving}>
        <SwitchRow
          label={t.drivingWatch}
          value={s.drivingWatch}
          onChange={toggle('drivingWatch')}
          id="drivingWatch"
          icon="car-outline"
        />
        <AppText variant="caption" color={colors.textSecondary}>
          {t.drivingWatchHint}
        </AppText>
        <SwitchRow
          label={t.tripSummary}
          value={s.tripSummary}
          onChange={toggle('tripSummary')}
          id="tripSummary"
          icon={CATEGORY_ICON.trip}
        />
      </Section>

      <Section title={t.sections.maintenance}>
        <SwitchRow
          label={t.maintenanceSoon}
          value={s.maintenanceSoon}
          onChange={toggle('maintenanceSoon')}
          id="maintenanceSoon"
          icon={CATEGORY_ICON.maintenance}
        />
        <SwitchRow
          label={t.maintenanceOverdue}
          value={s.maintenanceOverdue}
          onChange={toggle('maintenanceOverdue')}
          id="maintenanceOverdue"
          icon="alarm-outline"
        />
        <AppText variant="caption" color={colors.textSecondary}>
          {t.kmBefore}
        </AppText>
        <FilterChips
          label={t.kmBefore}
          value={String(s.maintenanceKmBefore)}
          onChange={(v) => updateAlertSettings({ maintenanceKmBefore: Number(v) })}
          options={KM_BEFORE_OPTIONS.map((n) => ({
            value: String(n),
            label: t.kmOption(formatThousands(n)),
          }))}
          testID="alert-settings-km"
        />
        <AppText variant="caption" color={colors.textSecondary}>
          {t.daysBefore}
        </AppText>
        <FilterChips
          label={t.daysBefore}
          value={String(s.maintenanceDaysBefore)}
          onChange={(v) => {
            updateAlertSettings({ maintenanceDaysBefore: Number(v) });
            refreshRemindersNow();
          }}
          options={DAYS_BEFORE_OPTIONS.map((n) => ({ value: String(n), label: t.daysOption(n) }))}
          testID="alert-settings-days"
        />
      </Section>

      <Section title={t.sections.delivery}>
        <SwitchRow
          label={t.native}
          value={s.native}
          onChange={(v) => void setNative(v)}
          id="native"
          icon="phone-portrait-outline"
        />
        <AppText variant="caption" color={colors.textSecondary}>
          {blocked
            ? t.nativeBlocked
            : nativeMsg === 'DENIED'
              ? t.nativeDenied
              : nativeMsg === 'UNAVAILABLE'
                ? t.nativeUnavailable
                : t.nativeHint}
        </AppText>
        {blocked ? (
          <Button
            label={copy.maintenance.remindersAllow}
            icon="notifications-outline"
            onPress={() => void allowNative()}
            testID="alert-settings-allow"
          />
        ) : null}
        <SwitchRow
          label={t.sound}
          value={s.sound}
          onChange={toggle('sound')}
          id="sound"
          icon="volume-medium-outline"
        />
        <SwitchRow
          label={t.vibration}
          value={s.vibration}
          onChange={toggle('vibration')}
          id="vibration"
          icon="pulse-outline"
        />
        <MoreInfo text={t.soundHint} />
        <Button
          label={t.androidChannels}
          icon="notifications-outline"
          variant="secondary"
          onPress={openNotificationSettings}
          testID="alert-settings-channels"
        />
        <MoreInfo text={t.androidChannelsHint} />
      </Section>

      <Section title={t.monitor}>
        <MoreInfo text={t.monitorHint} />
        <Button
          label={copy.monitor.title}
          icon="pulse-outline"
          variant="secondary"
          onPress={() => router.push('/monitoramento')}
          testID="alert-settings-monitor"
        />
      </Section>

      <Section title={t.remote}>
        <SwitchRow
          label={t.remote}
          value={s.remote && hasServer}
          onChange={(v) => void setRemote(v)}
          id="remote"
          icon={CATEGORY_ICON.service}
        />
        <AppText variant="caption" color={colors.textSecondary}>
          {!hasServer
            ? t.remoteNoServer
            : pushMsg === 'NO_FIREBASE'
              ? t.remoteUnavailable
              : pushMsg === 'ERROR'
                ? t.remoteError
                : pushMsg === 'NO_PERMISSION'
                  ? t.nativeDenied
                  : t.remoteHint}
        </AppText>
      </Section>

      <MoreInfo text={t.pending} />
    </Screen>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <View style={{ gap: spacing.sm }}>
      <AppText variant="section" accessibilityRole="header">
        {title}
      </AppText>
      <Card>{children}</Card>
    </View>
  );
}

function SwitchRow({
  label,
  value,
  onChange,
  id,
  icon,
}: {
  label: string;
  value: boolean;
  onChange: (v: boolean) => void;
  id: string;
  icon?: IconName;
}) {
  const { colors } = useTheme();
  const styles = useStyles();
  return (
    <View style={styles.row}>
      {icon ? (
        <View style={styles.icon}>
          <Ionicons
            name={icon}
            size={20}
            color={value ? colors.accent : colors.textSecondary}
            importantForAccessibility="no"
          />
        </View>
      ) : null}
      <AppText style={styles.label}>{label}</AppText>
      <Switch
        value={value}
        onValueChange={onChange}
        accessibilityLabel={label}
        testID={`alert-settings-${id}`}
        trackColor={{ false: colors.border, true: colors.primary }}
        thumbColor={colors.text}
      />
    </View>
  );
}

const useStyles = makeStyles(({ colors }) => ({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.md,
    minHeight: touch.minSize,
  },
  label: { flex: 1 },
  icon: {
    width: 36,
    height: 36,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.surfaceMuted,
  },
}));
