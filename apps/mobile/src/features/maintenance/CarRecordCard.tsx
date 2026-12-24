import { useState } from 'react';

import { copy } from '@/copy/pt-BR';
import { AppText, Button, Card } from '@/design-system/components';
import { fileDate, nowMs } from '@/design-system/format';
import { useExpenses } from '@/expenses/expenses';
import { entriesForCar, useCheckCars } from '@/history/checkCars';
import { useHistory } from '@/history/HistoryProvider';
import { useMaintenance } from '@/maintenance/maintenance';
import type { Car } from '@/vehicle/vehicle';

import { shareReportPdf } from '../purchase/sharePdf';
import { carRecordDocument, carRecordRows } from './carRecord';

const c = copy.carRecord;

/** Gera a caderneta do carro em PDF. Só aparece quando há algo para mostrar. */
export function CarRecordCard({ car }: { car: Car }) {
  const { logs } = useMaintenance();
  const expenses = useExpenses();
  const { entries } = useHistory();
  const checkCars = useCheckCars();
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  // Verificação antiga sem carro marcado fica fora: num documento, não dá para supor de quem é.
  const checks = entriesForCar(entries, car.id, checkCars).filter(
    (e) => (e.result.context?.vehicleId ?? checkCars[e.id]) === car.id,
  );
  const input = { car, logs, expenses, checks };
  const rows = carRecordRows(input);
  if (!rows.services.length && !rows.checks.length) return null;

  const share = async () => {
    setBusy(true);
    setNotice(null);
    const now = nowMs();
    const { html, text } = carRecordDocument({ ...input, now });
    const outcome = await shareReportPdf(
      html,
      text,
      c.title,
      copy.pdfNames.carRecord(fileDate(now)),
    );
    if (outcome === 'FAILED') setNotice(copy.benchmark.exportFailed);
    if (outcome === 'TEXT_FALLBACK') setNotice(copy.benchmark.exportFallback);
    setBusy(false);
  };

  return (
    <Card testID="car-record">
      <AppText variant="subtitle" accessibilityRole="header">
        {c.title}
      </AppText>
      <AppText>{c.body}</AppText>
      <Button
        label={busy ? c.busy : c.share}
        variant="secondary"
        disabled={busy}
        onPress={() => void share()}
        testID="car-record-share"
      />
      {notice ? <AppText accessibilityRole="alert">{notice}</AppText> : null}
    </Card>
  );
}
