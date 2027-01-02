import { useRouter } from 'expo-router';

import { NavRow } from '@/design-system/components';
import { formatShortWhen, nowMs } from '@/design-system/format';
import { useTheme } from '@/design-system/theme';
import { copy } from '@/copy/pt-BR';

import { LEVEL_TONE, type Finding } from './findings';

/** Achados do app em linhas que abrem a peça no Raio-X (ou a tela de origem, sem peça). */
export function FindingRows({ findings }: { findings: readonly Finding[] }) {
  const { statusPalette } = useTheme();
  const router = useRouter();
  return findings.map((f) => (
    <NavRow
      key={f.topic}
      icon="alert-circle-outline"
      tint={statusPalette[LEVEL_TONE[f.level]].foreground}
      title={f.title}
      subtitle={copy.xray.findings.line(f.evidence, formatShortWhen(f.at, nowMs()))}
      onPress={() =>
        router.push(
          f.parts[0]
            ? { pathname: '/raio-x', params: { peca: f.parts[0], modo: 'diagnostic' } }
            : f.route,
        )
      }
      testID={`finding-${f.topic}`}
    />
  ));
}
