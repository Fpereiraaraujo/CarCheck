import { copy } from '@/copy/pt-BR';
import type { DriveRecord } from '@/drives/driveStore';
import { carNowText, dueSoon } from '@/features/garage/carNowText';
import { summarizeFuel } from '@/fuelups/fuelups';
import type { CarNow } from '@/vehicle/useCarNow';

const t = copy.garageHub.now;
const empty: CarNow = {
  maintenance: { overdue: 0, soon: 0, tracked: 0 },
  document: null,
  monthCents: null,
  fuel: summarizeFuel([]),
  lastDrive: null,
  lastBattery: null,
};
const doc = (status: 'OK' | 'SOON' | 'OVERDUE', remainingDays: number): CarNow['document'] => ({
  document: 'IPVA',
  status,
  dueAt: 1,
  remainingDays,
});

describe('blocos do Meu carro', () => {
  it('sem nada registrado mostra o próximo passo, nunca zero nem "Em dia"', () => {
    const x = carNowText(empty, 0);
    expect(x.maintenance.text).toBe(t.maintenanceStart);
    expect(x.expenses.text).toBe(t.expensesStart);
    expect(x.fuelups.text).toBe(t.fuelStart);
    expect(Object.values(x).some((v) => /\b0\b/.test(v.text))).toBe(false);
  });

  it('vencido vem antes de chegando, e viagem simulada sai marcada', () => {
    const now: CarNow = {
      ...empty,
      maintenance: { overdue: 2, soon: 1, tracked: 5 },
      document: doc('SOON', 0),
      lastDrive: { km: 12.34, startedAt: 1, origin: 'SIMULATED' } as DriveRecord,
    };
    const x = carNowText(now, 3);
    expect(x.maintenance).toEqual({ text: '2 itens vencidos', tone: 'attention' });
    expect(x.documents.text).toBe('IPVA vence hoje');
    expect(x.drives.text).toMatch(/^12,3 km .*\(simulado\)$/);
    expect(x.history.text).toBe('3 verificações');
  });

  it('Início: só avisa o que venceu ou está perto', () => {
    expect(dueSoon(empty)).toBeNull();
    expect(dueSoon({ ...empty, document: doc('OK', 90) })).toBeNull();
    expect(dueSoon({ ...empty, document: doc('SOON', 12) })).toMatchObject({
      href: '/documentos',
      detail: 'IPVA em 12 dias',
    });
    expect(
      dueSoon({
        ...empty,
        maintenance: { overdue: 1, soon: 0, tracked: 1 },
        document: doc('OVERDUE', -2),
      }),
    ).toMatchObject({ href: '/manutencao', detail: '1 item vencido · IPVA vencido' });
  });
});
