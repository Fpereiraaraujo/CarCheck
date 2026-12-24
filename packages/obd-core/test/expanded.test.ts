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
import { EXPANDED_REQUESTS, mintExpandedCommand } from '../src/policy/commands';
import { ScriptedTransport, TestClock } from './support';
import { buildExpandedPilotEvidence, matchingPilotReply } from '../src/diagnostic/expandedPilot';
import { validatedPidSupportMap } from '../src/diagnostic/expandedCatalog';
import type { EcuMessage } from '../src/decoder/frames';

describe('ADR 0101: catálogo e isolamento do laboratório', () => {
  it('mantém os 17 candidatos fora da allowlist operacional', () => {
    expect(EXPANDED_PID_IDS).toHaveLength(17);
    for (const id of EXPANDED_PID_IDS) {
      const text = EXPANDED_REQUESTS[id];
      expect(Number.parseInt(text.slice(2), 16)).toBe(EXPANDED_PID_SPECS[id].pid);
      expect(CommandPolicy.isAllowedLine(text)).toBe(false);
      expect(() => CommandPolicy.assertSendable(mintExpandedCommand(id))).toThrow(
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
      for (const id of EXPANDED_PID_IDS) {
        await expect(queue.send(mintExpandedCommand(id), { timeoutMs: 100 })).rejects.toThrow(
          ForbiddenCommandError,
        );
      }
      expect(scripted.written).toEqual([]);
      queue.close();
    },
  );

  it('ADR 0104: liberada, a fila real aceita só o comando cunhado, e a loja continua fechada', async () => {
    for (const store of [false, true]) {
      const clock = new TestClock();
      const scripted = new ScriptedTransport(clock, () => null);
      const real = Object.create(scripted, { origin: { value: 'REAL' } }) as Transport;
      const queue = new CommandQueue(real, clock);
      queue.allowExpandedReal();
      if (store) queue.blockModules();
      await expect(
        queue.send({ text: '015C' } as AllowedCommand, { timeoutMs: 100 }),
      ).rejects.toThrow(ForbiddenCommandError);
      const minted = queue.send(mintExpandedCommand('ENGINE_OIL_TEMP'), { timeoutMs: 100 });
      if (store) await expect(minted).rejects.toThrow(ForbiddenCommandError);
      else {
        void minted.catch(() => undefined);
        for (let i = 0; i < 5; i++) await Promise.resolve();
      }
      expect(scripted.written).toHaveLength(store ? 0 : 1);
      queue.close();
    }
  });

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

const map = (base: number, pids: number[], ecu: string | null = '7E8'): EcuMessage => {
  const values = [0, 0, 0, 0];
  for (const pid of pids) {
    const bit = pid - base - 1;
    const index = Math.floor(bit / 8);
    values[index] = (values[index] ?? 0) | (0x80 >> (bit % 8));
  }
  return { ecu, data: [0x41, base, ...values] };
};
describe('pré-validação independente da allowlist', () => {
  const first = { base: 0, messages: [map(0, [0x0d, 0x0a, 0x20])] };
  const second = { base: 0x20, messages: [map(0x20, [0x22, 0x40])] };
  const third = { base: 0x40, messages: [map(0x40, [0x5c])] };
  it('só anuncia candidatos da mesma central em mapas encadeados', () => {
    expect(buildExpandedPilotEvidence(true, 'CAN11', [first, second, third]).readiness).toEqual({
      status: 'MAP_VERIFIED',
      candidateIds: ['ENGINE_OIL_TEMP', 'FUEL_PRESSURE_GAUGE', 'FUEL_RAIL_RELATIVE'],
    });
    expect(buildExpandedPilotEvidence(true, 'CAN11', [first]).readiness.candidateIds).toEqual([
      'FUEL_PRESSURE_GAUGE',
    ]);
    expect(buildExpandedPilotEvidence(true, 'CAN11', [first, third]).readiness.status).toBe(
      'RESPONDER_UNVERIFIED',
    );
  });
  it('bloqueia cabeçalho desconhecido, legado, resposta repetida ou sem dono, troca de central e mapa inválido', () => {
    expect(buildExpandedPilotEvidence(false, 'CAN11', [first]).readiness.status).toBe(
      'HEADERS_REQUIRED',
    );
    expect(buildExpandedPilotEvidence(true, 'LEGACY', [first]).readiness.status).toBe(
      'PROTOCOL_UNVERIFIED',
    );
    expect(buildExpandedPilotEvidence(true, null, [first]).readiness.status).toBe(
      'PROTOCOL_UNVERIFIED',
    );
    expect(
      buildExpandedPilotEvidence(true, 'CAN11', [
        { base: 0, messages: [...first.messages, ...first.messages] },
      ]).readiness.status,
    ).toBe('RESPONDER_UNVERIFIED');
    expect(
      buildExpandedPilotEvidence(true, 'CAN11', [
        { base: 0, messages: [...first.messages, map(0, [0x0d], null)] },
      ]).readiness.status,
    ).toBe('RESPONDER_UNVERIFIED');
    expect(
      buildExpandedPilotEvidence(true, 'CAN11', [
        first,
        { base: 0x20, messages: [map(0x20, [0x22], '7E9')] },
      ]).readiness.status,
    ).toBe('RESPONDER_UNVERIFIED');
    expect(
      buildExpandedPilotEvidence(true, 'CAN11', [
        { base: 0, messages: [{ ecu: '7E8', data: [0x41, 0, 255] }] },
      ]).readiness.status,
    ).toBe('RESPONDER_UNVERIFIED');
    expect(
      buildExpandedPilotEvidence(true, 'CAN11', [{ base: 0, messages: [map(0, [0x0a])] }]).readiness
        .status,
    ).toBe('SPEED_UNVERIFIED');
  });
  it('ADR 0104: com o câmbio respondendo junto, só vale o que a central do motor oferece', () => {
    expect(
      buildExpandedPilotEvidence(true, 'CAN11', [
        { base: 0, messages: [map(0, [0x0d, 0x14], '7E9'), ...first.messages] },
      ]).readiness,
    ).toEqual({ status: 'MAP_VERIFIED', candidateIds: ['FUEL_PRESSURE_GAUGE'] });
    const engine = { ecu: '7E8', data: [0x41, 0x0d, 0] };
    const gearbox = { ecu: '7E9', data: [0x41, 0x0d, 0] };
    expect(matchingPilotReply([gearbox, engine], '7E8')).toBe(engine);
    expect(matchingPilotReply([engine, engine], '7E8')).toBeNull();
    expect(matchingPilotReply([engine, { ...gearbox, ecu: null }], '7E8')).toBeNull();
  });
  it('não considera mapas contraditórios ou misturados evidência', () => {
    expect(validatedPidSupportMap([map(0, [0x0d]), map(0, [0x0a])], 0)).toBeNull();
    expect(
      validatedPidSupportMap([map(0, [0x0d]), { ecu: '7E9', data: [0x7f, 1, 0x12] }], 0),
    ).toBeNull();
    expect(
      decodeExpandedPid('ENGINE_OIL_TEMP', [
        { ecu: '7E8', data: [0x41, 0x5c, 100] },
        { ecu: '7E9', data: [0x7f, 1, 0x12] },
      ]).status,
    ).toBe('INVALID');
    expect(matchingPilotReply([{ ecu: '7E9', data: [0x41, 0x0d, 0] }], '7E8')).toBeNull();
    expect(matchingPilotReply([{ ecu: null, data: [0x41, 0x0d, 0] }], '7E8')).toBeNull();
    expect(matchingPilotReply([{ ecu: '7E8', data: [0x41, 0x0d, -1] }], '7E8')).toBeNull();
  });
});
