import { FlexWidget, TextWidget } from 'react-native-android-widget';

import { copy } from '@/copy/pt-BR';
import { darkColors, lightColors } from '@/design-system/tokens';

import type { WidgetLines } from './snapshot';

type Hex = `#${string}`;

/** Widget da tela inicial. Tocar abre o app. */
export function CarCheckWidget({ lines, dark }: { lines: WidgetLines; dark: boolean }) {
  const c = dark ? darkColors : lightColors;
  const text = c.text as Hex;
  const muted = c.textSecondary as Hex;
  const accent = c.accent as Hex;
  const row = (label: string, value: string) => (
    <FlexWidget style={{ flexDirection: 'column', width: 'match_parent', marginTop: 6 }}>
      <TextWidget text={label} style={{ fontSize: 11, color: muted }} />
      <TextWidget text={value} maxLines={1} truncate="END" style={{ fontSize: 14, color: text }} />
    </FlexWidget>
  );
  return (
    <FlexWidget
      clickAction="OPEN_APP"
      accessibilityLabel={lines.title}
      style={{
        height: 'match_parent',
        width: 'match_parent',
        flexDirection: 'column',
        backgroundColor: c.surface as Hex,
        borderRadius: 20,
        padding: 14,
      }}
    >
      <FlexWidget
        style={{ flexDirection: 'row', width: 'match_parent', justifyContent: 'space-between' }}
      >
        <TextWidget
          text={lines.title}
          maxLines={1}
          truncate="END"
          style={{ fontSize: 16, fontWeight: 'bold', color: text }}
        />
        {lines.alerts ? (
          <TextWidget text={lines.alerts} style={{ fontSize: 12, color: accent }} />
        ) : null}
      </FlexWidget>
      {lines.service || lines.alerts ? (
        <>
          {row(copy.widget.lastCheck, lines.check)}
          {row(copy.widget.nextService, lines.service)}
        </>
      ) : (
        <TextWidget text={lines.check} style={{ fontSize: 14, color: muted, marginTop: 8 }} />
      )}
      {lines.simulated ? (
        <TextWidget
          text={copy.widget.simulated}
          style={{ fontSize: 10, color: muted, marginTop: 4 }}
        />
      ) : null}
    </FlexWidget>
  );
}
