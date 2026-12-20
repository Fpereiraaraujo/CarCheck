import type { DiagnosticResult } from '@carcheck/obd-core';

import { copy } from '@/copy/pt-BR';
import { AppText, Card, Screen } from '@/design-system/components';
import { useObd } from '@/obd/ObdProvider';

import { useGoBack } from '../shared/navigation';

/** O que o modo 04 apaga: guardados e pendentes. Permanentes só a central apaga. */
export function clearableCodes(result: DiagnosticResult) {
  const clearable = result.dtcs.filter(
    (d) => d.states.includes('STORED') || d.states.includes('PENDING'),
  );
  const permanentOnly = result.dtcs.filter(
    (d) => d.states.includes('PERMANENT') && !clearable.includes(d),
  );
  const milOn = result.mil.status === 'OK' && result.mil.value.on;
  return { clearable, permanentOnly, milOn };
}

/** A limpeza permanece suspensa até uma validação específica de segurança. */
export function ClearCodesScreen() {
  const goBack = useGoBack();
  const { state } = useObd();
  const codes = state.lastResult ? clearableCodes(state.lastResult).clearable : [];

  return (
    <Screen
      title={copy.clearCodes.title}
      origin={state.origin}
      onBack={goBack}
      testID="clear-screen"
    >
      <Card testID="clear-safety-blocked">
        <AppText variant="subtitle" accessibilityRole="header">
          {copy.clearCodes.safetyBlocked}
        </AppText>
        {state.purchaseInspection ? <AppText>{copy.purchase.inspectionAlert}</AppText> : null}
      </Card>
      {codes.length > 0 ? (
        <Card testID="clear-codes">
          {codes.map((code) => (
            <AppText key={`${code.ecu ?? '-'}:${code.code}`}>{code.code}</AppText>
          ))}
        </Card>
      ) : null}
    </Screen>
  );
}
