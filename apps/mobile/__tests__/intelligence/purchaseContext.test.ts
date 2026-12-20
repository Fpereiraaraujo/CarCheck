import { buildPurchaseContext } from '@/intelligence/purchaseContext';
import { buildPurchaseReport } from '@/features/purchase/purchaseReport';

test('contexto sem scanner exclui observações livres e mantém checklist declarado', () => {
  const report = buildPurchaseReport(
    null,
    { make: 'ABC1D23', model: 'nome privado', year: 2019, odometerKm: 50000 },
    { TIRES: 'BAD' },
    null,
    [],
    'ABC1D23 dado privado',
  );
  const context = buildPurchaseContext(report);
  expect(context.checkedAt).toBeNull();
  expect(context.evidence.find((item) => item.id === 'check:TIRES')?.source).toBe('USER');
  expect(context.evidence.find((item) => item.id === 'scope:history')?.value).toBeNull();
  expect(JSON.stringify(context)).not.toContain('ABC1D23');
  expect(JSON.stringify(context)).not.toContain('nome privado');
  expect(JSON.stringify(context)).not.toContain('dado privado');
});
