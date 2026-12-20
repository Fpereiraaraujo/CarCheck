import { describe, expect, it } from 'vitest';

import { SCENARIOS, findScenario } from '../src';
import { assertAllWritesAllowed, runScenario } from './helpers';

describe('sessão + simulador: todos os cenários', () => {
  it.each(SCENARIOS.map((s) => [s.id, s] as const))('%s', async (_id, scenario) => {
    const run = await runScenario(scenario);
    const { expected } = scenario;

    // Toda linha escrita pertence à allowlist (ADR 0004).
    assertAllWritesAllowed(run.transport.writtenLines);

    if (expected.connection !== 'READY') {
      expect(run.connection).toMatchObject({ step: 'ERROR', code: expected.connection });
      expect(run.result).toBeNull();
      return;
    }
    expect(run.connection.step).toBe('READY');
    expect(run.result).not.toBeNull();
    const result = run.result!;
    expect(result.origin).toBe('SIMULATED');
    expect(result.assessment).toMatchObject({
      severity: expected.severity,
      completeness: expected.completeness,
      execution: expected.execution,
    });
    if (expected.diagnosticError) {
      expect(run.finalState).toMatchObject({ step: 'ERROR', code: expected.diagnosticError });
    }
    // Toda leitura carrega a origem do transporte.
    for (const reading of Object.values(result.readings)) expect(reading?.origin).toBe('SIMULATED');
  });
});

describe('detalhes dos cenários', () => {
  it('sem-falhas: valores de referência', async () => {
    const { result } = await runScenario(findScenario('sem-falhas'));
    expect(result?.readings.ENGINE_RPM).toMatchObject({
      status: 'OK',
      value: 850,
      unit: 'rpm',
      ecu: '7E8',
    });
    expect(result?.readings.COOLANT_TEMP).toMatchObject({ status: 'OK', value: 92 });
    expect(result?.readings.VEHICLE_SPEED).toMatchObject({
      status: 'OK',
      value: 0,
      kind: 'MEASURED',
    });
    expect(result?.readings.CONTROL_MODULE_VOLTAGE).toMatchObject({ status: 'OK', value: 14.1 });
    expect(result?.batteryVoltage).toMatchObject({ status: 'OK', value: 14.1, ecu: null });
    expect(result?.mil).toMatchObject({ status: 'OK', value: { on: false, dtcCount: 0 } });
  });

  it('multiplos-codigos: remonta resposta CAN de vários quadros', async () => {
    const { result } = await runScenario(findScenario('multiplos-codigos'));
    expect(result?.dtcs.map((d) => d.code)).toEqual(['P0300', 'P0171', 'P0420']);
  });

  it('codigos-apagados: monitores de prontidão incompletos, com origem e sem mudar a gravidade', async () => {
    const { result } = await runScenario(findScenario('codigos-apagados'));
    expect(result?.readiness.status).toBe('OK');
    if (result?.readiness.status !== 'OK') return;
    expect(result.readiness.origin).toBe('SIMULATED');
    const incomplete = result.readiness.value.monitors.filter((m) => !m.complete).map((m) => m.id);
    expect(incomplete).toEqual([
      'CATALYST',
      'EVAP_SYSTEM',
      'OXYGEN_SENSOR',
      'OXYGEN_SENSOR_HEATER',
      'EGR_SYSTEM',
    ]);
    expect(result.assessment.severity).toBe('NO_CODES_DETECTED');
  });

  it('sem-falhas: todos os monitores concluídos', async () => {
    const { result } = await runScenario(findScenario('sem-falhas'));
    expect(result?.readiness.status === 'OK' && result.readiness.value.monitors).toHaveLength(8);
    expect(
      result?.readiness.status === 'OK' && result.readiness.value.monitors.every((m) => m.complete),
    ).toBe(true);
  });

  it('permanente: o mesmo código aparece com os dois estados', async () => {
    const { result } = await runScenario(findScenario('permanente'));
    expect(result?.dtcs).toEqual([
      { code: 'P0420', system: 'P', states: ['STORED', 'PERMANENT'], ecu: '7E8' },
    ]);
  });

  it('sem-modo-0a: limitação registrada', async () => {
    const { result } = await runScenario(findScenario('sem-modo-0a'));
    expect(result?.limitations).toContain('PERMANENT_DTCS_UNSUPPORTED');
    expect(result?.queries.find((q) => q.request === 'PERMANENT_DTCS')?.status).toBe('UNSUPPORTED');
  });

  it('sensores-indisponiveis: UNSUPPORTED, nunca zero, e o PID nem é enviado', async () => {
    const { result, transport } = await runScenario(findScenario('sensores-indisponiveis'));
    expect(result?.readings.CONTROL_MODULE_VOLTAGE?.status).toBe('UNSUPPORTED');
    expect(result?.readings.THROTTLE_POS?.status).toBe('UNSUPPORTED');
    expect(transport.writtenLines).not.toContain('0142');
    expect(transport.writtenLines).not.toContain('0111');
  });

  it('duas-ecus: códigos separados por central', async () => {
    const { result } = await runScenario(findScenario('duas-ecus'));
    expect(result?.dtcs).toEqual([
      { code: 'P0301', system: 'P', states: ['STORED'], ecu: '7E8' },
      { code: 'P0700', system: 'P', states: ['STORED'], ecu: '7E9' },
    ]);
    // A leitura vem da central do motor, mesmo com o câmbio respondendo.
    expect(result?.readings.COOLANT_TEMP).toMatchObject({ value: 92, ecu: '7E8' });
  });

  it('legado-iso9141: formato não CAN com preenchimento 0000', async () => {
    const { result } = await runScenario(findScenario('legado-iso9141'));
    expect(result?.dtcs.map((d) => d.code)).toEqual(['P0171', 'P0420']);
    expect(result?.dtcs[0]?.ecu).toBe('10');
    // Sem o modo 0A, a central fica em silêncio: não deixa a leitura incompleta (03 e 07 ok),
    // mas a limitação aparece no resultado.
    expect(result?.queries).toContainEqual({ request: 'PERMANENT_DTCS', status: 'NO_DATA' });
    expect(result?.assessment.incomplete).toEqual([]);
    expect(result?.assessment.completeness).toBe('COMPLETE');
    expect(result?.limitations).toContain('PERMANENT_DTCS_NO_REPLY');
  });

  it('can-error: a consulta com erro aparece como BUS_ERROR', async () => {
    const { result } = await runScenario(findScenario('can-error'));
    expect(result?.assessment.incomplete).toEqual([
      { request: 'PENDING_DTCS', status: 'BUS_ERROR' },
    ]);
  });

  it('malformado: leituras INVALID, nunca valor inventado', async () => {
    const { result } = await runScenario(findScenario('malformado'));
    expect(result?.readings.ENGINE_RPM?.status).toBe('INVALID');
    expect(result?.readings.COOLANT_TEMP?.status).toBe('INVALID');
    expect(result?.readings.ENGINE_LOAD?.status).toBe('INVALID');
    expect(result?.readings.VEHICLE_SPEED).toMatchObject({ status: 'OK', value: 0 });
  });

  it('timeout-e-atraso: TIMEOUT e a resposta atrasada não contamina o comando seguinte', async () => {
    const { result } = await runScenario(findScenario('timeout-e-atraso'));
    expect(result?.readings.COOLANT_TEMP?.status).toBe('TIMEOUT');
    expect(result?.readings.ENGINE_RPM).toMatchObject({ status: 'OK', value: 850 });
    expect(result?.readings.VEHICLE_SPEED).toMatchObject({ status: 'OK', value: 0 });
  });

  it('desconexao: guarda o que foi lido antes da queda', async () => {
    const { result } = await runScenario(findScenario('desconexao'));
    expect(result?.readings.ENGINE_RPM).toMatchObject({ status: 'OK', value: 850 });
    expect(result?.queries.find((q) => q.request === 'STORED_DTCS')?.status).toBe('NOT_RUN');
  });

  it('cancelamento: nenhuma escrita depois do cancelamento', async () => {
    const run = await runScenario(findScenario('cancelamento'));
    expect(run.result?.assessment.execution).toBe('CANCELLED');
    expect(run.writesAfterCancel).toBe(0);
    // O único timer restante é o encerramento da sessão ociosa, não polling.
    const writes = run.transport.writtenLines.length;
    await run.clock.advance(60_000);
    expect(run.transport.writtenLines).toHaveLength(writes);
    expect(run.clock.pendingTasks).toBe(0);
  });

  it('clone-limitado: perfil registra as limitações e a sessão segue', async () => {
    const run = await runScenario(findScenario('clone-limitado'));
    expect(run.result?.batteryVoltage.status).toBe('UNSUPPORTED');
    expect(run.result?.dtcs.map((d) => d.code)).toEqual(['P0301']);
    expect(run.result?.dtcs[0]?.ecu).toBeNull();
  });

  it('negativa: 7F 01 12 vira UNSUPPORTED', async () => {
    const { result } = await runScenario(findScenario('negativa'));
    expect(result?.readings.VEHICLE_SPEED?.status).toBe('UNSUPPORTED');
  });

  it('fragmentado: mesmo resultado do sem-falhas', async () => {
    const a = await runScenario(findScenario('sem-falhas'));
    const b = await runScenario(findScenario('fragmentado'));
    expect(stripTimes(b.result)).toEqual(stripTimes(a.result));
  });
});

/** Remove carimbos de tempo e id para comparar conteúdo. */
export function stripTimes(value: unknown): unknown {
  return JSON.parse(
    JSON.stringify(value, (key, v: unknown) =>
      ['at', 'startedAt', 'finishedAt', 'lastAt', 'id'].includes(key) ? undefined : v,
    ),
  );
}
