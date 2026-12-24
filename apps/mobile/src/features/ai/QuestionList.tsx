import { copy } from '@/copy/pt-BR';
import { ListRow, RowList } from '@/design-system/components';
import { useTheme } from '@/design-system/theme';
import type { IconName } from '@/design-system/tokens';

const a = copy.ai.intelligence;

/** Perguntas prontas. `focus` é o recorte dos dados do carro que vai junto (nunca um comando). */
const QUESTIONS: readonly { label: string; icon: IconName; focus: string }[] = [
  { label: a.askAnalysis, icon: 'warning-outline', focus: 'analysis' },
  { label: a.askCodes, icon: 'code-slash-outline', focus: 'codes' },
  { label: a.askTemperature, icon: 'thermometer-outline', focus: 'sensor:COOLANT_TEMP' },
  { label: a.askElectrical, icon: 'flash-outline', focus: 'sensor:CONTROL_MODULE_VOLTAGE' },
  { label: a.askMaintenance, icon: 'construct-outline', focus: 'maintenance' },
  { label: a.askTrip, icon: 'leaf-outline', focus: 'trip' },
];

/** Sem `onAsk` (ainda sem leitura), a lista só mostra o que dá para perguntar. */
export function QuestionList({ onAsk }: { onAsk?: (focus: string) => void }) {
  const { colors } = useTheme();
  return (
    <RowList testID="ai-questions">
      {QUESTIONS.map((q) => (
        <ListRow
          key={q.focus}
          icon={q.icon}
          iconColor={onAsk ? colors.accent : colors.textSecondary}
          title={q.label}
          {...(onAsk ? { onPress: () => onAsk(q.focus) } : {})}
        />
      ))}
    </RowList>
  );
}
