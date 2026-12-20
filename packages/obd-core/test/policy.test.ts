import { describe, expect, it } from 'vitest';

import { CommandPolicy, CommandQueue, ForbiddenCommandError, type AllowedCommand } from '../src';
import * as CoreIndex from '../src';
import {
  FREEZE_FRAME_REQUESTS,
  MONITOR_TEST_REQUESTS,
  PROBE_COMMANDS,
  mintModuleServiceCommand,
  mintProbeCommand,
  mintServiceCommand,
  type FreezeFrameRequestId,
  type MonitorTestRequestId,
  type ProbeCommandId,
} from '../src/policy/commands';
import { ScriptedTransport, TestClock } from './support';

const hex2 = (n: number) => n.toString(16).toUpperCase().padStart(2, '0');
const ADR_0013 = [
  ...['02', '00', '04', '05', '06', '07', '0B', '0C', '0D', '0F', '11'].map((p) => `02${p}00`),
  ...[0x00, 0x20, 0x40, 0x60, 0x80, 0xa0, 0xc0, 0xe0].map((m) => `06${hex2(m)}`),
  ...Array.from({ length: 16 }, (_, i) => `06${hex2(1 + i)}`),
  ...[0x21, 0x22, 0x23, 0x24].map((m) => `06${hex2(m)}`),
  ...Array.from({ length: 13 }, (_, i) => `06${hex2(0x31 + i)}`),
  ...Array.from({ length: 8 }, (_, i) => `06${hex2(0xa1 + i)}`),
];

describe('CommandPolicy (ADR 0004)', () => {
  it('só cria comandos da allowlist', () => {
    expect(CommandPolicy.adapter('RESET').text).toBe('ATZ');
    expect(CommandPolicy.ecu('STORED_DTCS').text).toBe('03');
    expect(CommandPolicy.ecu('CONTROL_MODULE_VOLTAGE').text).toBe('0142');
  });

  it('a allowlist é exatamente a da ADR 0004 mais as leituras das ADRs 0009, 0010, 0013 e 0014', () => {
    expect([...CommandPolicy.allowedTexts()].sort()).toEqual(
      [
        'ATZ',
        'ATI',
        'ATE0',
        'ATL0',
        'ATS0',
        'ATH0',
        'ATH1',
        'ATSP0',
        'ATDP',
        'ATRV',
        '0100',
        '0120',
        '0140',
        '0101',
        '0104',
        '0105',
        '010C',
        '010D',
        '0111',
        '0142',
        '0121',
        '0131',
        '014E',
        '010B',
        '010F',
        '0110',
        '010E',
        '0106',
        '0107',
        '0133',
        '012F',
        '03',
        '07',
        '0A',
        ...ADR_0013,
      ].sort(),
    );
  });

  it('ADR 0013: modo 02 só no quadro 00 e modo 06 só na lista fechada', () => {
    for (const id of Object.keys(FREEZE_FRAME_REQUESTS) as FreezeFrameRequestId[]) {
      const command = CommandPolicy.freezeFrame(id);
      expect(command.text).toBe(FREEZE_FRAME_REQUESTS[id]);
      expect(() => CommandPolicy.assertSendable(command)).not.toThrow();
      expect(() => CommandPolicy.assertAllowedLine(command.text)).not.toThrow();
    }
    for (const id of Object.keys(MONITOR_TEST_REQUESTS) as MonitorTestRequestId[]) {
      const command = CommandPolicy.monitorTest(id);
      expect(command.text).toBe(MONITOR_TEST_REQUESTS[id]);
      expect(() => CommandPolicy.assertSendable(command)).not.toThrow();
    }
    for (const text of ['020200', '020C00', '020000', '0600', '0601', '0621', '06A2', '06E0']) {
      expect(CommandPolicy.isAllowedLine(text)).toBe(true);
    }
    for (const text of ['020C01', '0202', '02', '0242', '06', '0611', '0640A', '06A9', '0650']) {
      expect(CommandPolicy.isAllowedLine(text)).toBe(false);
    }
  });

  it.each([
    '04',
    '08',
    '0902',
    '09',
    'ATMA',
    'ATSH 7E0',
    'ATSH7E0',
    'ATCRA',
    'ATCF',
    'ATCM',
    'ATPP',
    'ATWM',
    '1003',
    '2701',
    '14FF00',
    'apague os códigos',
    '',
    '03 ',
    ' 03',
    '0100\r04',
    'atz',
  ])('rejeita %j', (text) => {
    expect(CommandPolicy.isAllowedLine(text)).toBe(false);
    expect(() => CommandPolicy.assertAllowedLine(text)).toThrow(ForbiddenCommandError);
  });

  it('texto livre não compila como comando', () => {
    const clock = new TestClock();
    const queue = new CommandQueue(new ScriptedTransport(clock, () => null), clock);
    // @ts-expect-error string não é AllowedCommand
    const forged: AllowedCommand = '04';
    // @ts-expect-error objeto com o mesmo formato também não é AllowedCommand
    const forged2: AllowedCommand = { text: '04' };
    // @ts-expect-error identificador inexistente
    CommandPolicy.ecu('CLEAR_DTCS');
    void forged;
    void forged2;
    queue.close();
  });

  it('ADR 0011: o modo 04 fica fora da allowlist de leitura e não tem fábrica pública', () => {
    expect(CommandPolicy.allowedTexts()).not.toContain('04');
    expect(CommandPolicy.isAllowedLine('04')).toBe(false);
    expect('clearDtcs' in CommandPolicy).toBe(false);
    expect(Object.keys(CoreIndex)).not.toContain('mintServiceCommand');
  });

  it('ADR 0012: comandos da descoberta ficam fora da allowlist de leitura', () => {
    for (const id of Object.keys(PROBE_COMMANDS) as ProbeCommandId[]) {
      const command = mintProbeCommand(id);
      expect(command.text).toBe(PROBE_COMMANDS[id]);
      expect(() => CommandPolicy.assertSendable(command)).not.toThrow();
      expect(() => CommandPolicy.assertSendable({ ...command })).toThrow(ForbiddenCommandError);
    }
    for (const text of ['ATSH7D1', 'ATSH7D2', 'ATCRA7DA', '1902FF', '1800FF00', 'ATSH7DF']) {
      expect(CommandPolicy.isAllowedLine(text)).toBe(false);
    }
    expect(Object.keys(CoreIndex)).not.toContain('mintProbeCommand');
  });

  it('ADR 0013: fábricas dos modos 02 e 06 dão comandos da allowlist', () => {
    expect(CommandPolicy.freezeFrame('ENGINE_RPM').text).toBe('020C00');
    expect(CommandPolicy.monitorTest('MID_A2').text).toBe('06A2');
    expect(() => CommandPolicy.assertSendable(CommandPolicy.monitorTest('MID_21'))).not.toThrow();
  });

  it('ADR 0012/0018: comandos de módulo só passam como o objeto criado, nunca uma cópia', () => {
    for (const real of [
      mintProbeCommand('HEADER_SRS_K'),
      mintProbeCommand('PROTOCOL_KWP_FAST'),
      mintModuleServiceCommand('CLEAR_DTC_KWP'),
      mintModuleServiceCommand('CLEAR_DTC_UDS'),
    ]) {
      expect(() => CommandPolicy.assertSendable(real)).not.toThrow();
      expect(() => CommandPolicy.assertSendable({ ...real } as AllowedCommand)).toThrow(
        ForbiddenCommandError,
      );
    }
  });

  it('ADR 0018: apagar de módulos fica fora da allowlist e sem fábrica pública', () => {
    for (const text of ['14FFFFFF', '14FF00'])
      expect(CommandPolicy.isAllowedLine(text)).toBe(false);
    expect(Object.keys(CoreIndex)).not.toContain('mintModuleServiceCommand');
  });

  it('ADR 0011: a fila aceita o 04 só do caminho protegido, nunca uma cópia', async () => {
    const clock = new TestClock();
    const transport = new ScriptedTransport(clock, () => '44\r>');
    const queue = new CommandQueue(transport, clock);
    const real = mintServiceCommand('CLEAR_DTCS');
    const copyOf = { ...real } as AllowedCommand;
    await expect(queue.send(copyOf, { timeoutMs: 100 })).rejects.toThrow(ForbiddenCommandError);
    expect(transport.written).toEqual([]);
    const sent = queue.send(real, { timeoutMs: 100 });
    await clock.advance(10);
    await expect(sent).resolves.toMatchObject({ status: 'FRAME' });
    expect(transport.written).toEqual(['04']);
    queue.close();
  });

  it('a fila recusa em execução um comando forjado, sem escrever nada', async () => {
    const clock = new TestClock();
    const transport = new ScriptedTransport(clock, () => 'OK\r>');
    const queue = new CommandQueue(transport, clock);
    const forged = { text: '04' } as unknown as AllowedCommand;
    await expect(queue.send(forged, { timeoutMs: 100 })).rejects.toThrow(ForbiddenCommandError);
    expect(transport.written).toEqual([]);
  });
});
