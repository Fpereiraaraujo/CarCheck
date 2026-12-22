import { CancelToken, ObdSession } from '@carcheck/obd-core';
import { describe, expect, it } from 'vitest';

import {
  CHAOS_KINDS,
  ChaosTransport,
  findScenario,
  runCampaignSeed,
  VirtualClock,
  type CampaignRun,
} from '../src';

/**
 * Carro virtual (ADR 0024): amostra fixa da campanha, para nenhuma mudança trazer de volta uma
 * falha já corrigida. A campanha completa roda com `npm run campaign`.
 */
const SAMPLE = 600;

/** Falhas encontradas em 22/12/2026, uma semente de cada tipo. */
const FOUND: [number, string][] = [
  [2241, 'mandava apagar códigos com o motor ligado (rotação lida errada)'],
  [62, 'dizia "nenhum código" quando a resposta do câmbio se perdia'],
  [2373, 'dizia "nenhum código" com a resposta cortada'],
  [1121, 'dizia "nenhum código" num adaptador sem cabeçalhos'],
  [2332, 'idem, com duas centrais'],
  [91, 'mostrava código que o carro não tem'],
  [1001, 'mostrava rotação errada como válida'],
  [110, 'dizia que apagou quando a central do motor recusou'],
  [5, 'continuava perguntando com a rede em erro'],
  [6, 'continuava perguntando depois de o adaptador reiniciar'],
  [9, 'continuava perguntando com o carro desligado'],
  [8, 'deixava o Bluetooth aberto depois do erro'],
];

describe('carro virtual', () => {
  it.each(FOUND)('semente %i: %s', async (seed) => {
    expect((await runCampaignSeed(seed)).violations).toEqual([]);
  });

  it(`${SAMPLE} situações sorteadas sem nenhuma afirmação falsa`, async () => {
    const runs: CampaignRun[] = [];
    // Faixa própria, longe das sementes usadas para achar e corrigir as falhas.
    for (let i = 0; i < SAMPLE; i++) runs.push(await runCampaignSeed(500_000 + i));
    // Perda dupla ainda pode deixar um código de fora de uma lista (ver a ADR 0024). Nesta
    // amostra, só em leitura que já aparece como parcial.
    const bad = runs.filter((r) =>
      r.violations.some((v) => v.id !== 'MISSING_CODE' || v.detail.includes('COMPLETE')),
    );
    expect(bad.map((r) => ({ seed: r.seed, violations: r.violations }))).toEqual([]);
    expect(runs.filter((r) => r.violations.length > 0).length).toBeLessThanOrEqual(3);
    for (const kind of CHAOS_KINDS)
      if (kind !== 'NONE') expect(runs.some((r) => r.kind === kind && r.injected > 0)).toBe(true);
    // A proteção não pode cegar o app: sem defeito, toda verificação termina completa.
    const clean = runs.filter((r) => r.kind === 'NONE');
    expect(clean.every((r) => r.connected && r.completeDiagnostics === r.diagnostics)).toBe(true);
  });

  it('depois de o adaptador reiniciar, reconectar volta a funcionar', async () => {
    const clock = new VirtualClock();
    const transport = new ChaosTransport(findScenario('sem-falhas'), clock, {
      kind: 'ADAPTER_RESET',
      seed: 3,
      rate: 0,
      startAt: 1,
    });
    const session = new ObdSession(transport, clock);
    await clock.drive(session.scan());
    await clock.drive(session.connect('sim-obdii', new CancelToken()));
    transport.arm();
    const out = await clock.drive(session.readLive(new CancelToken()));
    expect(out?.stop).toBe('CONNECTION_LOST');
    expect(session.state()).toMatchObject({ step: 'ERROR', code: 'ADAPTER_RESET' });
    expect(transport.linkOpen).toBe(false);
    await clock.drive(session.scan());
    await clock.drive(session.connect('sim-obdii', new CancelToken()));
    expect(session.state().step).toBe('READY');
    const again = await clock.drive(session.readLive(new CancelToken()));
    expect(again?.snapshot.readings.ENGINE_RPM?.status).toBe('OK');
  });
});
