import { BODY_TYPES, QUALITIES, type VehicleShape, type XrayStats } from '@carcheck/car-xray';

import { copy } from '@/copy/pt-BR';
import { AppText, Button, ChoiceChips, SwitchRow } from '@/design-system/components';
import { useTheme } from '@/design-system/theme';

import { updateXraySettings, type XraySettings } from './settings';

const s = copy.xray.settings;

export function SettingsPanel({
  settings,
  shape,
  stats,
  canUse3d,
  onShape,
  onDone,
}: {
  settings: XraySettings;
  shape: VehicleShape;
  stats: XrayStats | null;
  canUse3d: boolean;
  onShape: (patch: Partial<VehicleShape>) => void;
  onDone: () => void;
}) {
  const { colors } = useTheme();
  return (
    <>
      <AppText variant="subtitle" accessibilityRole="header">
        {s.title}
      </AppText>
      <ChoiceChips
        label={s.body}
        options={BODY_TYPES.map((value) => ({ value, label: s.bodies[value] }))}
        value={shape.body}
        onChange={(body) => (body ? onShape({ body }) : undefined)}
        testID="xray-body"
      />
      <ChoiceChips
        label={s.cylinders}
        options={[
          { value: '3', label: s.cylinderOptions.three },
          { value: '4', label: s.cylinderOptions.four },
        ]}
        value={shape.cylinders === 3 ? '3' : '4'}
        onChange={(v) => (v ? onShape({ cylinders: v === '3' ? 3 : 4 }) : undefined)}
        testID="xray-cylinders"
      />
      <SwitchRow
        label={s.turbo}
        value={shape.turbo}
        onChange={(turbo) => onShape({ turbo })}
        testID="xray-turbo"
      />
      <AppText variant="caption" color={colors.textSecondary}>
        {s.shapeNote}
      </AppText>
      <ChoiceChips
        label={s.quality}
        options={QUALITIES.map((value) => ({ value, label: s.qualities[value] }))}
        value={settings.quality}
        onChange={(quality) => (quality ? updateXraySettings({ quality }) : undefined)}
        testID="xray-quality"
      />
      <SwitchRow
        label={s.effects}
        value={settings.effects}
        onChange={(effects) => updateXraySettings({ effects })}
        testID="xray-effects"
      />
      {canUse3d ? (
        <SwitchRow
          label={s.flat}
          value={settings.flat}
          onChange={(flat) => updateXraySettings({ flat })}
          testID="xray-use-flat"
        />
      ) : null}
      {stats ? (
        <AppText variant="caption" color={colors.textSecondary} testID="xray-stats">
          {s.stats(stats.fps, (stats.loadMs / 1000).toFixed(1).replace('.', ','))}
        </AppText>
      ) : null}
      <Button label={s.done} onPress={onDone} testID="xray-settings-done" />
    </>
  );
}
