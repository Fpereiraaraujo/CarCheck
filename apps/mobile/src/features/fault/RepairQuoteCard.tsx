import { useState } from 'react';

import { copy } from '@/copy/pt-BR';
import { AppText, Button, Card, TextField } from '@/design-system/components';
import { useTheme } from '@/design-system/theme';
import { formatBrlMinor, parseBrlMinor } from '../purchase/marketPrice';

/** Comparação de valores declarados pelo motorista. Não consulta nem estima preços de mercado. */
export function RepairQuoteCard() {
  const p = copy.benchmark;
  const { colors } = useTheme();
  const [open, setOpen] = useState(false);
  const [first, setFirst] = useState('');
  const [second, setSecond] = useState('');
  const a = parseBrlMinor(first);
  const b = parseBrlMinor(second);
  return (
    <Card testID="repair-quotes">
      <Button
        variant="secondary"
        label={p.quoteTitle}
        icon="calculator-outline"
        onPress={() => setOpen((v) => !v)}
      />
      {open ? (
        <>
          <AppText color={colors.textSecondary}>{p.quoteExplain}</AppText>
          <TextField
            label={p.quoteFirst}
            value={first}
            onChangeText={setFirst}
            keyboardType="decimal-pad"
            maxLength={20}
            testID="quote-first"
          />
          <TextField
            label={p.quoteSecond}
            value={second}
            onChangeText={setSecond}
            keyboardType="decimal-pad"
            maxLength={20}
            testID="quote-second"
          />
          {a === 'INVALID' || b === 'INVALID' ? <AppText>{p.quoteInvalid}</AppText> : null}
          {typeof a === 'number' && typeof b === 'number' ? (
            <AppText variant="bodyStrong" testID="quote-difference">
              {p.quoteDifference(formatBrlMinor(Math.abs(a - b)))}
            </AppText>
          ) : null}
          <AppText variant="caption" color={colors.textSecondary}>
            {p.quoteCaveat}
          </AppText>
        </>
      ) : null}
    </Card>
  );
}
