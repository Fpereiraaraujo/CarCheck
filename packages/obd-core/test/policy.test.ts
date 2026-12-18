import { describe, expect, it } from 'vitest';

import { CommandPolicy, CommandQueue, ForbiddenCommandError, type AllowedCommand } from '../src';
import * as CoreIndex from '../src';
import { mintServiceCommand } from '../src/policy/commands';
import { ScriptedTransport, TestClock } from './support';

describe('CommandPolicy (ADR 0004)', () => {
  it('só cria comandos da allowlist', () => {
    expect(CommandPolicy.adapter('RESET').text).toBe('ATZ');
    expect(CommandPolicy.ecu('STORED_DTCS').text).toBe('03');
    expect(CommandPolicy.ecu('CONTROL_MODULE_VOLTAGE').text).toBe('0142');
  });

  it('a allowlist é exatamente a da ADR 0004 mais as leituras das ADRs 0009 e 0010', () => {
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
        '03',
        '07',
        '0A',
      ].sort(),
    );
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
    for (const text of ['ATSH7D1', 'ATSH7D2', 'ATCRA7DA', '1902FF', '1800FF00', 'ATSH7DF']) {
      expect(CommandPolicy.isAllowedLine(text)).toBe(false);
    }
    expect(Object.keys(CoreIndex)).not.toContain('mintProbeCommand');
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
