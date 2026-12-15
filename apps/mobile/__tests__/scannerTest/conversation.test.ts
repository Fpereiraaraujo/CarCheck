import { ConversationRecorder, ObdSession, summarizeTrace, type Trace } from '@carcheck/obd-core';
import { MockTransport, VirtualClock, findScenario } from '@carcheck/obd-sim';
import { Share } from 'react-native';

import { copy } from '@/copy/pt-BR';
import { buildConversationText, summaryLines } from '@/features/scannerTest/conversationReport';
import type { ObdViewState } from '@/obd/ObdService';
import { SessionObdService } from '@/obd/SessionObdService';

const t = copy.scannerTest;

function build(withRecorder: boolean) {
  const clock = new VirtualClock();
  const transport = new MockTransport(findScenario('sem-falhas'), clock);
  const recorder = new ConversationRecorder(transport, clock);
  const service = new SessionObdService(
    new ObdSession(withRecorder ? recorder : transport, clock),
    'DEMO',
    withRecorder ? { clock, recorder } : { clock },
  );
  const until = async (done: (s: ObdViewState) => boolean) => {
    for (let ms = 0; ms <= 60_000; ms += 50) {
      if (done(service.getState())) return service.getState();
      await clock.advance(50);
    }
    throw new Error('condição não atingida');
  };
  return { service, until };
}

async function connect(h: ReturnType<typeof build>) {
  h.service.startScan();
  await h.until((s) => s.connection.step === 'DEVICE_FOUND');
  h.service.connect('sim-obdii');
  return h.until((s) => s.connection.step === 'READY');
}

describe('gravação da conversa no serviço', () => {
  it('guarda o perfil do adaptador e exporta a conversa sem o endereço do scanner', async () => {
    const h = build(true);
    expect(h.service.exportConversation()).toBeNull();
    const s = await connect(h);
    expect(s.adapter).toMatchObject({ headersEnabled: expect.any(Boolean) });
    const trace = h.service.exportConversation();
    expect(trace).toMatchObject({
      format: 'carcheck-trace',
      origin: 'SIMULATED',
      device: { id: 'scanner' },
    });
    expect(trace?.steps[0]?.tx).toBe('ATZ');
    // Só comandos permitidos (a fila já garante; aqui a gravação confirma).
    expect(trace?.steps.every((st) => /^(AT[A-Z0-9]+|0[0-9A-F]+)$/.test(st.tx))).toBe(true);
    expect(JSON.stringify(trace)).not.toContain('sim-obdii');
    expect(summarizeTrace(trace!).ecuRequests).toBeGreaterThan(0);
  });

  it('sem gravador não há o que exportar', async () => {
    const h = build(false);
    await connect(h);
    expect(h.service.exportConversation()).toBeNull();
  });
});

describe('texto da gravação para compartilhar', () => {
  const trace: Trace = {
    format: 'carcheck-trace',
    version: 1,
    origin: 'REAL',
    device: { id: 'scanner', name: 'OBDII' },
    note: 'Gravação do CarCheck 2026-12-15',
    steps: [
      { tx: 'ATZ', rx: [{ afterMs: 800, data: 'ELM327 v1.5\r\r>' }] },
      { tx: '0100', rx: [{ afterMs: 2100, data: 'SEARCHING...\r41 00 BE 3E B8 11\r\r>' }] },
      { tx: '0142', rx: [{ afterMs: 90, data: 'NO DATA\r\r>' }] },
    ],
  };

  it('resumo legível em cima e a gravação completa em JSON embaixo', () => {
    const text = buildConversationText({
      trace,
      summary: summarizeTrace(trace),
      adapter: {
        reportedId: 'ELM327 v1.5',
        supportsVoltage: true,
        voltage: 12.43,
        headersEnabled: true,
        supportsProtocolDescription: true,
      },
      capabilities: {
        protocol: 'ISO 15765-4 (CAN 11/500)',
        supportedRequests: ['PIDS_01_20', 'ENGINE_RPM'],
      },
      appVersion: '0.1.0',
    });
    expect(text).toContain(t.reportHeader);
    expect(text).toContain(t.voltageValue('12.4'));
    expect(text).toContain(`${t.requests.ENGINE_RPM}: ${t.supported}`);
    expect(text).toContain(`${t.requests.COOLANT_TEMP}: ${t.notSupported}`);
    expect(text).toContain(t.firstReply('2,1 s'));
    expect(text).toContain(t.noDataCount(1));
    const json = text.slice(text.indexOf(t.reportJson) + t.reportJson.length).trim();
    expect(JSON.parse(json)).toEqual(trace);
  });

  it('resumo só com o que houver', () => {
    expect(summaryLines(summarizeTrace({ steps: [] }))).toEqual([t.conversationStats(0, 0)]);
    expect(t.ms(950)).toBe('950 ms');
    expect(t.ms(10_000)).toBe('10,0 s');
  });
});

type ShareModule = typeof import('@/features/scannerTest/shareConversation');
function load(): ShareModule {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  return require('@/features/scannerTest/shareConversation') as ShareModule;
}

describe('compartilhar a gravação', () => {
  afterEach(() => {
    jest.resetModules();
    jest.restoreAllMocks();
  });

  it('grava um .txt no cache e abre o compartilhar', async () => {
    const write = jest.fn(() => Promise.resolve());
    const create = jest.fn();
    const shareAsync = jest.fn(() => Promise.resolve());
    jest.doMock('expo-file-system', () => ({
      Paths: { cache: 'cache-dir' },
      File: jest.fn((dir: string, name: string) => ({
        uri: `file:///${dir}/${name}`,
        create,
        write,
      })),
    }));
    jest.doMock('expo-sharing', () => ({
      isAvailableAsync: () => Promise.resolve(true),
      shareAsync,
    }));
    expect(await load().shareConversation('conteúdo', 'g.txt', 'Gravação')).toBe('FILE');
    expect(create).toHaveBeenCalledWith({ overwrite: true });
    expect(write).toHaveBeenCalledWith('conteúdo');
    expect(shareAsync).toHaveBeenCalledWith('file:///cache-dir/g.txt', {
      mimeType: 'text/plain',
      dialogTitle: 'Gravação',
    });
  });

  it('sem os módulos nativos: compartilha como texto', async () => {
    jest.doMock('expo-file-system', () => {
      throw new Error("Cannot find native module 'FileSystem'");
    });
    const spy = jest
      .spyOn(Share, 'share')
      .mockResolvedValue({ action: 'sharedAction', activityType: undefined });
    expect(await load().shareConversation('conteúdo', 'g.txt', 'Gravação')).toBe('TEXT_FALLBACK');
    expect(spy).toHaveBeenCalledWith({ message: 'conteúdo' });
  });
});
