import { copy } from '@/copy/pt-BR';
import { getCatalog } from '@/catalog/store';
import { PURCHASE_CHECKS, type PurchaseReport } from '@/features/purchase/purchaseReport';
import type { Evidence, VehicleContext } from './context';

/** Projeção fechada: sem placa, notas, apelido, dados brutos ou dados da Garagem. */
export function buildPurchaseContext(report: PurchaseReport): VehicleContext {
  const real = report.origin === 'REAL';
  const evidence: Evidence[] = [];
  const add = (
    id: string,
    label: string,
    value: Evidence['value'],
    source: Evidence['source'],
    at: number | null = null,
  ) => {
    evidence.push({
      id,
      label,
      value,
      source,
      at,
      status: value === null ? 'NOT_REQUESTED' : 'OK',
      unit: null,
      kind: null,
    });
  };
  // Só nomes reconhecidos no catálogo local, nunca texto livre do cadastro.
  const make = getCatalog().makes.find(
    (m) => m.name.toLowerCase() === report.car.make.trim().toLowerCase(),
  );
  const model = make?.models.find(
    (m) => m.name.toLowerCase() === report.car.model.trim().toLowerCase(),
  );
  add(
    'scope:electronic',
    'Inspeção eletrônica',
    real ? copy.purchase.electronicState[report.electronic] : 'Sem leitura real',
    'RULE',
  );
  add('scope:history', 'Histórico documental', null, 'RULE');
  add('declared:mileage', 'Quilometragem declarada (km)', report.car.odometerKm, 'USER');
  add(
    'declared:price',
    'Preço pedido declarado (centavos BRL)',
    report.car.askingPriceMinor ?? null,
    'USER',
  );
  const quote = report.car.fipeReference;
  add(
    'reference:fipe',
    `Valor na tabela FIPE (centavos BRL)${quote ? `, ${quote.referenceMonth}` : ''}`,
    quote?.valueMinor ?? report.car.declaredReferenceMinor ?? null,
    quote ? 'CATALOG' : 'USER',
    quote?.retrievedAt ?? null,
  );
  for (const id of PURCHASE_CHECKS) {
    const answer = report.answers[id];
    const item = copy.purchase.checks[id];
    add(
      `check:${id}`,
      item.question,
      answer === 'GOOD'
        ? item.good
        : answer === 'BAD'
          ? item.bad
          : answer === 'NA'
            ? copy.purchase.notApplicable
            : null,
      'USER',
    );
  }
  if (real) {
    report.codeQueries.forEach((q, i) =>
      add(`query:${i}`, q.label, q.status, 'ECU', report.checkedAt),
    );
    if (report.readiness)
      add(
        'readiness',
        'Autotestes suportados concluídos',
        `${report.readiness.done}/${report.readiness.total}`,
        'ECU',
        report.checkedAt,
      );
    report.codes.slice(0, 12).forEach((code, i) => {
      if (/^[PCBU][0-9A-F]{4}$/.test(code.code))
        add(`dtc:${i}`, code.code, code.states.join(', '), 'ECU', report.checkedAt);
    });
    report.readings.forEach((row, i) =>
      add(`reading:${i}`, row.label, row.status === 'OK' ? row.text : null, row.source, row.at),
    );
    if (report.freezeFrame)
      add('freeze', 'Quadro da falha', report.freezeFrame.slice(0, 500), 'ECU', report.checkedAt);
  }
  return {
    version: 1,
    vehicle: {
      make: make?.name ?? '',
      model: model?.name ?? '',
      year: report.car.year,
      engine: '',
      fuel: null,
    },
    checkedAt: real ? report.checkedAt : null,
    connected: false,
    completeness: real && report.electronic === 'COMPLETED' ? 'COMPLETE' : 'PARTIAL',
    execution: null,
    severity: null,
    evidence: evidence.slice(0, 50),
    limitations: [
      'Avaliação pré-compra. Dados declarados e leituras salvas têm origens distintas.',
      report.car.history
        ? report.car.history.environment === 'test'
          ? copy.purchase.historyTestBadge
          : copy.purchase.historyScope
        : copy.purchase.historyNotRequested,
      copy.purchase.notCautelar,
      'Ausência de códigos ou registros não comprova ausência de defeitos.',
    ],
  };
}
