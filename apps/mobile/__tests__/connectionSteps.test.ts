import { stepsFor } from '@/features/connection/ConnectionScreen';

const device = { id: 'd', name: 'OBDII' };

describe('etapas da conexão', () => {
  it('nenhuma etapa aparece concluída antes de acontecer', () => {
    expect(
      stepsFor({
        step: 'ADAPTER_RESPONDING',
        device,
        adapter: {
          reportedId: null,
          supportsVoltage: false,
          voltage: null,
          headersEnabled: true,
          supportsProtocolDescription: true,
        },
      }).map((s) => s.state),
    ).toEqual(['done', 'done', 'done', 'current', 'pending']);
  });

  it('pronto marca todas como concluídas', () => {
    expect(
      stepsFor({
        step: 'READY',
        device,
        capabilities: { protocol: null, supportedRequests: [] },
      }).every((s) => s.state === 'done'),
    ).toBe(true);
  });

  it('logo após escolher o aparelho, Bluetooth fica em andamento', () => {
    expect(stepsFor({ step: 'DEVICE_FOUND', devices: [device] }).map((s) => s.state)).toEqual([
      'done',
      'current',
      'pending',
      'pending',
      'pending',
    ]);
  });
});
