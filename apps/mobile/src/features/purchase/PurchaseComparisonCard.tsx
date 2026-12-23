import { useState } from 'react';
import { View } from 'react-native';

import { copy } from '@/copy/pt-BR';
import { AppText, Button, Card, ChoiceChips } from '@/design-system/components';
import { formatThousands } from '@/design-system/format';
import { makeStyles, useTheme } from '@/design-system/theme';
import { spacing } from '@/design-system/tokens';

import { summarizeCandidate } from './candidateComparison';
import { formatBrlMinor } from './marketPrice';
import type { PurchaseDraft } from './purchaseDraft';

const name = (candidate: PurchaseDraft) =>
  candidate.nickname ||
  [candidate.make, candidate.model, candidate.year].filter(Boolean).join(' ') ||
  copy.purchase.unnamedCandidate;

export function PurchaseComparisonCard({
  active,
  candidates,
}: {
  active: PurchaseDraft;
  candidates: readonly PurchaseDraft[];
}) {
  const { colors } = useTheme();
  const styles = useStyles();
  const [open, setOpen] = useState(false);
  const [selected, setSelected] = useState<string | null>(null);
  const p = copy.benchmark;
  const other = candidates.find((c) => c.id === selected && c.id !== active.id);
  if (candidates.length < 2) return null;
  const renderFields = (c: PurchaseDraft) => {
    const summary = summarizeCandidate(c);
    return [
      name(c),
      summary.price === null ? p.notInformed : formatBrlMinor(summary.price),
      summary.km === null ? p.notInformed : `${formatThousands(summary.km)} km`,
      p.checklistCount(summary.checklistConcerns, summary.checklistAnswered),
      summary.codes === null || summary.origin === null
        ? p.notInformed
        : `${p.origins[summary.origin]}: ${summary.codes.join(', ') || p.noObservedCodes}. ${summary.completeness ? p.completeness[summary.completeness] : p.notInformed}`,
      summary.history === 'test'
        ? p.testHistory
        : summary.history === 'live'
          ? `${p.liveHistory} · ${p.historyFindings(summary.historyFindings ?? 0)}`
          : p.notInformed,
    ];
  };
  const left = renderFields(active);
  const right = other ? renderFields(other) : null;
  return (
    <Card testID="purchase-compare-card">
      <Button label={p.candidateCompare} variant="secondary" onPress={() => setOpen((v) => !v)} />
      {open ? (
        <>
          <ChoiceChips
            label={p.candidateChoose}
            options={candidates
              .filter((c) => c.id !== active.id)
              .map((c) => ({ value: c.id, label: name(c) }))}
            value={other?.id ?? null}
            onChange={setSelected}
            testID="purchase-compare-choice"
          />
          {right ? (
            <>
              {p.candidateFields.map((label, index) => (
                <View key={label} style={styles.row}>
                  <AppText variant="caption" color={colors.textSecondary}>
                    {label}
                  </AppText>
                  <View style={styles.values}>
                    <AppText style={styles.cell}>{left[index]}</AppText>
                    <AppText style={styles.cell}>{right[index]}</AppText>
                  </View>
                </View>
              ))}
              <AppText variant="caption" color={colors.textSecondary}>
                {p.candidateCaveat}
              </AppText>
            </>
          ) : null}
        </>
      ) : null}
    </Card>
  );
}

const useStyles = makeStyles(({ colors }) => ({
  row: {
    gap: spacing.xs,
    paddingVertical: spacing.sm,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  values: { flexDirection: 'row', gap: spacing.md },
  cell: { flex: 1 },
}));
