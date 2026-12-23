import { describe, expect, it } from 'vitest';
import {
  CommandPolicy,
  CommandQueue,
  ForbiddenCommandError,
  EXPANDED_PID_IDS,
  EXPANDED_PID_SPECS,
  decodeExpandedPid,
  expandedSupport,
  type AllowedCommand,
  type ExpandedPidId,
  type Transport,
} from '../src';
import {
  EXPANDED_SIMULATION_REQUESTS,
  mintExpandedSimulationCommand,
} from '../src/policy/commands';
import { ScriptedTransport, TestClock } from './support';

describe('ADR 0026: catálogo e isolamento do laboratório', () => {
  it('mantém os 17 candidatos fora da allowlist operacional', () => {
    expect(EXPANDED_PID_IDS).toHaveLength(17);
    for (const id of EXPANDED_PID_IDS) {
      const text = EXPANDED_SIMULATION_REQUESTS[id];
      expect(Number.parseInt(text.slice(2), 16)).toBe(EXPANDED_PID_SPECS[id].pid);
      expect(CommandPolicy.isAllowedLine(text)).toBe(false);
      expect(() => CommandPolicy.assertSendable(mintExpandedSimulationCommand(id))).toThrow(
        ForbiddenCommandError,
      );
    }
  });

  it.each<[ExpandedPidId, number[], number]>([
    ['ENGINE_OIL_TEMP', [128], 88],
    ['FUEL_PRESSURE_GAUGE', [100], 300],
    ['FUEL_RAIL_RELATIVE', [0, 100], 7.9],
    ['FUEL_RAIL_GAUGE', [1, 0], 2560],
    ['OXYGEN_VOLTAGE_1', [90, 255], 0.45],
    ['OXYGEN_VOLTAGE_2', [0, 0], 0],
    ['OXYGEN_WIDE_VOLTAGE_RATIO_1', [128, 0, 0, 0], 1],
    ['OXYGEN_WIDE_VOLTAGE_RATIO_2', [64, 0, 0, 0], 0.5],
    ['OXYGEN_WIDE_CURRENT_RATIO_1', [128, 0, 128, 0], 1],
    ['OXYGEN_WIDE_CURRENT_RATIO_2', [32, 0, 0, 0], 0.25],
    ['CATALYST_B1S1_TEMP', [18, 0], 420.8],
    ['CATALYST_B2S1_TEMP', [0, 0], -40],
    ['CATALYST_B1S2_TEMP', [0, 10], -39],
    ['CATALYST_B2S2_TEMP', [0, 100], -30],
    ['ETHANOL_PERCENT', [255], 100],
    ['HYBRID_REMAINING_LIFE', [0], 0],
    ['ENGINE_FUEL_RATE', [0, 25], 1.25],
  ])('decodifica %s sem confundir o PID', (id, bytes, expected) => {
    const spec = EXPANDED_PID_SPECS[id];
    const result = decodeExpandedPid(id, [{ ecu: '7E8', data: [0x41, spec.pid, ...bytes] }]);
    expect(result.status).toBe('OK');
    if (result.status === 'OK') expect(result.value).toBeCloseTo(expected, 6);
    expect(decodeExpandedPid(id, [{ ecu: '7E8', data: [0x41, spec.pid] }]).status).toBe('INVALID');
    expect(
      decodeExpandedPid(id, [{ ecu: '7E8', data: [0x41, spec.pid, ...bytes, 0] }]).status,
    ).toBe('INVALID');
  });

  it('rejeita divergência entre centrais e distingue mapa ausente de PID ausente', () => {
    expect(
      decodeExpandedPid('ENGINE_OIL_TEMP', [
        { ecu: '7E8', data: [0x41, 0x5c, 128] },
        { ecu: '7E9', data: [0x41, 0x5c, 200] },
      ]).status,
    ).toBe('INVALID');
    expect(expandedSupport('ENGINE_OIL_TEMP', { queriedBases: [0], advertised: [] })).toBe(
      'UNKNOWN',
    );
    expect(expandedSupport('ENGINE_OIL_TEMP', { queriedBases: [0, 32, 64], advertised: [] })).toBe(
      'NOT_ADVERTISED',
    );
    expect(
      expandedSupport('ENGINE_OIL_TEMP', { queriedBases: [0, 32, 64], advertised: [92] }),
    ).toBe('ADVERTISED');
  });

  it.each(['REAL', 'REPLAY'] as const)(
    'a fila recusa mesmo o comando cunhado em %s sem enviar bytes',
    async (origin) => {
      const clock = new TestClock();
      const scripted = new ScriptedTransport(clock, () => null);
      const transport: Transport = {
        origin,
        scan: () => scripted.scan(),
        connect: () => scripted.connect(),
        write: (bytes) => scripted.write(bytes),
        onData: (cb) => scripted.onData(cb),
        onStateChange: (cb) => scripted.onStateChange(cb),
        disconnect: () => scripted.disconnect(),
      };
      const queue = new CommandQueue(transport, clock);
      await expect(
        queue.send(mintExpandedSimulationCommand('ENGINE_OIL_TEMP'), { timeoutMs: 100 }),
      ).rejects.toThrow(ForbiddenCommandError);
      expect(scripted.written).toEqual([]);
      queue.close();
    },
  );

  it('o simulador também recusa comando falsificado com o mesmo texto', async () => {
    const clock = new TestClock();
    const transport = new ScriptedTransport(clock, () => null);
    const queue = new CommandQueue(transport, clock);
    await expect(
      queue.send({ text: '015C' } as AllowedCommand, { timeoutMs: 100 }),
    ).rejects.toThrow(ForbiddenCommandError);
    expect(transport.written).toEqual([]);
    queue.close();
  });
});
