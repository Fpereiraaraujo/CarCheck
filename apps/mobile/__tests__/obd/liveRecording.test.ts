import type { LiveSnapshot, Reading } from '@carcheck/obd-core';

import {
  deleteRecording,
  feedRecording,
  forgetCarRecordings,
  getRecordingState,
  MAX_RECORDINGS,
  parseRecordings,
  RECORDING_MAX_MS,
  recordingCsv,
  resetRecordingForTests,
  startRecording,
  stopRecording,
  type LiveRecording,
} from '@/obd/liveRecording';
import { MemoryPreferences, preferences, setPreferencesForTests } from '@/preferences/preferences';

const ok = (value: number, at: number, unit: 'rpm' | 'volt' = 'rpm'): Reading<number> => ({
  status: 'OK',
  value,
  unit,
  kind: 'MEASURED',
  at,
  origin: 'REAL',
  ecu: '7E8',
  raw: '',
});
const snap = (at: number, readings: LiveSnapshot['readings']): LiveSnapshot => ({ at, readings });
const stored = () => parseRecordings(preferences().get('live.recordings'));
const start = (now: number, carId: string | null = 'car-a') =>
  startRecording({ origin: 'REAL', carId, carName: 'Kia Cerato 2011', now });

describe('gravação de sessão do Ao vivo', () => {
  beforeEach(() => {
    setPreferencesForTests(new MemoryPreferences());
    resetRecordingForTests();
  });

  it('grava só depois de começar, guarda ao parar e mantém lacunas', () => {
    feedRecording(snap(500, { ENGINE_RPM: ok(700, 500) }));
    start(1000);
    // Leitura antiga (de antes do início) que ainda está no retrato não entra.
    feedRecording(snap(1100, { ENGINE_RPM: ok(800, 1100), COOLANT_TEMP: ok(80, 900) }));
    feedRecording(snap(1500, { ENGINE_RPM: { status: 'TIMEOUT', at: 1500, origin: 'REAL' } }));
    feedRecording(snap(1900, { ENGINE_RPM: ok(820, 1900) }));
    expect(getRecordingState().active?.samples).toBe(4);
    const id = stopRecording('USER', 2000);
    expect(id).not.toBeNull();
    const [rec] = stored();
    expect(rec?.id).toBe(id);
    expect(rec?.samples.ENGINE_RPM).toEqual([
      { at: 1100, value: 800 },
      { at: 1500, value: null },
      { at: 1900, value: 820 },
    ]);
    expect(rec?.samples.COOLANT_TEMP).toBeUndefined();
    expect(rec).toMatchObject({ startedAt: 1000, endedAt: 2000, origin: 'REAL', end: 'USER' });
    expect(getRecordingState()).toEqual({ active: null, lastSaved: id });
  });

  it('sem nenhuma leitura não guarda nada', () => {
    start(1000);
    expect(stopRecording('USER', 5000)).toBeNull();
    expect(stored()).toEqual([]);
  });

  it('para sozinha no limite de tempo', () => {
    start(0);
    feedRecording(snap(1000, { ENGINE_RPM: ok(800, 1000) }));
    feedRecording(snap(RECORDING_MAX_MS + 1, { ENGINE_RPM: ok(900, RECORDING_MAX_MS + 1) }));
    expect(getRecordingState().active).toBeNull();
    expect(stored()[0]).toMatchObject({ end: 'LIMIT', endedAt: RECORDING_MAX_MS });
  });

  it('scanner rápido: a gravação não perde o começo', () => {
    start(0, 'car-a');
    // 5 leituras por segundo durante 15 minutos.
    for (let at = 200; at <= 15 * 60_000; at += 200)
      feedRecording(snap(at, { ENGINE_RPM: ok(800, at) }));
    stopRecording('USER', 15 * 60_000);
    const rpm = stored()[0]?.samples.ENGINE_RPM;
    expect(rpm).toHaveLength(4500);
    expect(rpm?.[0]?.at).toBe(200);
  });

  it('guarda no máximo as mais recentes, apaga uma e as do carro removido', () => {
    for (let i = 0; i < MAX_RECORDINGS + 2; i++) {
      start(i * 10_000, i % 2 ? 'car-b' : 'car-a');
      feedRecording(snap(i * 10_000 + 1, { ENGINE_RPM: ok(800, i * 10_000 + 1) }));
      stopRecording('USER', i * 10_000 + 2);
    }
    expect(stored()).toHaveLength(MAX_RECORDINGS);
    expect(stored()[0]?.startedAt).toBe((MAX_RECORDINGS + 1) * 10_000);
    deleteRecording(stored()[0]!.id);
    expect(stored()).toHaveLength(MAX_RECORDINGS - 1);
    forgetCarRecordings('car-a');
    expect(stored().every((r) => r.carId === 'car-b')).toBe(true);
    expect(parseRecordings('{quebrado')).toEqual([]);
    expect(parseRecordings(JSON.stringify({ v: 99, items: [] }))).toEqual([]);
  });

  it('carro removido no meio da gravação: a sessão em curso não é guardada', () => {
    start(0, 'car-a');
    feedRecording(snap(1, { ENGINE_RPM: ok(800, 1) }));
    forgetCarRecordings('car-b');
    expect(getRecordingState().active).not.toBeNull();
    forgetCarRecordings('car-a');
    expect(getRecordingState().active).toBeNull();
    expect(stopRecording('USER', 2)).toBeNull();
    expect(stored()).toEqual([]);
  });

  it('CSV: uma linha por leitura, origem, lacuna vazia, vírgula decimal', () => {
    const rec: LiveRecording = {
      id: 'r',
      startedAt: Date.UTC(2026, 11, 17, 12, 0, 0),
      endedAt: Date.UTC(2026, 11, 17, 12, 0, 5),
      origin: 'SIMULATED',
      carId: null,
      carName: null,
      end: 'USER',
      samples: {
        ENGINE_RPM: [
          { at: Date.UTC(2026, 11, 17, 12, 0, 1), value: 850 },
          { at: Date.UTC(2026, 11, 17, 12, 0, 2), value: null },
        ],
        CONTROL_MODULE_VOLTAGE: [{ at: Date.UTC(2026, 11, 17, 12, 0, 1, 500), value: 14.2 }],
      },
    };
    expect(recordingCsv(rec).trim().split('\n')).toEqual([
      'origem;sensor;unidade;horario;segundos_desde_inicio;valor;estado',
      'SIMULADO;ENGINE_RPM;rpm;2026-12-17T12:00:01.000Z;1,000;850;ok',
      'SIMULADO;ENGINE_RPM;rpm;2026-12-17T12:00:02.000Z;2,000;;sem_resposta',
      'SIMULADO;CONTROL_MODULE_VOLTAGE;V;2026-12-17T12:00:01.500Z;1,500;14,2;ok',
    ]);
  });
});
