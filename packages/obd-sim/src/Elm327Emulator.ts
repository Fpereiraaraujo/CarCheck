import type { SimEcu, SimFault, SimScenario } from './scenario';

/**
 * ELM327 falso: recebe a mesma linha de texto que o aparelho real e devolve o texto bruto
 * (eco, \r, SEARCHING..., prompt >), conforme o estado dos comandos AT. Formatos do
 * datasheet do ELM327 (docs/hardware/elm327-comandos.md). Comando desconhecido recebe "?".
 */
export interface EmulatorReply {
  text: string;
  /** Comportamento de entrega especial pedido pelo cenário. */
  delivery: 'NORMAL' | 'SILENT' | { lateMs: number } | 'DISCONNECT';
  /** O primeiro pedido à central demora mais (procura de protocolo). */
  searching: boolean;
}

const hex2 = (n: number) => n.toString(16).toUpperCase().padStart(2, '0');

function dtcToBytes(code: string): [number, number] {
  const system = 'PCBU'.indexOf(code[0] ?? 'P');
  const first = Number.parseInt(code[1] ?? '0', 16);
  const rest = Number.parseInt(code.slice(2), 16);
  return [((system & 0x03) << 6) | ((first & 0x03) << 4) | ((rest >> 8) & 0x0f), rest & 0xff];
}

export class Elm327Emulator {
  private echo = true;
  private linefeeds = true;
  private spaces = true;
  private headers = false;
  private searched = false;
  private readonly faultUses = new Map<number, number>();
  /** Centrais que já apagaram os códigos (modo 04) nesta conexão simulada. */
  private readonly clearedModules = new Set<string>();
  private kMode = false;
  private kReady = false;
  private kTarget: string | null = null;
  private readonly cleared = new Set<string>();
  private voltageReads = 0;
  /** Cabeçalho atual (ATSH). null = padrão (pedido funcional 7DF). */
  private header: string | null = null;

  constructor(
    private readonly scenario: SimScenario,
    private readonly elapsed: () => number,
  ) {}

  handle(rawLine: string): EmulatorReply {
    const line = rawLine.trim();
    const cmd = line.toUpperCase().replace(/\s+/g, '');
    if (this.scenario.adapter.silent) return { text: '', delivery: 'SILENT', searching: false };

    const fault = this.takeFault(cmd);
    let searching = false;
    let body: string[];
    let delivery: EmulatorReply['delivery'] = 'NORMAL';

    if (cmd.startsWith('AT')) {
      body = this.at(cmd);
    } else {
      if (!this.searched && /^[0-9A-F]+$/.test(cmd)) {
        searching = true;
      }
      body = this.obd(cmd);
      if (searching) {
        body = ['SEARCHING...', ...body];
        if (this.scenario.vehicle.reachable) this.searched = true;
      }
    }

    if (fault) {
      switch (fault.kind) {
        case 'NO_DATA':
          body = ['NO DATA'];
          break;
        case 'CAN_ERROR':
          body = ['CAN ERROR'];
          break;
        case 'QUESTION':
          body = ['?'];
          break;
        case 'RAW':
          body = fault.lines;
          break;
        case 'SILENT':
          delivery = 'SILENT';
          break;
        case 'LATE':
          delivery = { lateMs: fault.delayMs };
          break;
        case 'DISCONNECT':
          delivery = 'DISCONNECT';
          break;
      }
    }

    const eol = this.linefeeds ? '\r\n' : '\r';
    const echo = this.echo ? `${line}${eol}` : '';
    const text = `${echo}${body.join(eol)}${eol}${eol}>`;
    return { text, delivery, searching };
  }

  private takeFault(cmd: string): SimFault | null {
    const faults = this.scenario.faults ?? [];
    for (let i = 0; i < faults.length; i++) {
      const f = faults[i];
      if (!f || f.command !== cmd) continue;
      const used = this.faultUses.get(i) ?? 0;
      if (f.times !== undefined && used >= f.times) continue;
      this.faultUses.set(i, used + 1);
      return f.fault;
    }
    return null;
  }

  private at(cmd: string): string[] {
    const a = this.scenario.adapter;
    if (cmd.startsWith('ATSH')) {
      const h = cmd.slice(4);
      // Linha K: cabeçalho de 3 bytes (formato, destino, origem).
      if (/^[0-9A-F]{6}$/.test(h)) {
        this.kTarget = h.slice(2, 4);
        return ['OK'];
      }
      if (!/^[0-9A-F]{3}$/.test(h)) return ['?'];
      this.header = h === '7DF' ? null : h;
      return ['OK'];
    }
    if (cmd.startsWith('ATCRA')) return /^([0-9A-F]{3})?$/.test(cmd.slice(5)) ? ['OK'] : ['?'];
    switch (cmd) {
      case 'ATZ':
        this.kMode = false;
        this.kReady = false;
        this.header = null;
        this.echo = true;
        this.linefeeds = true;
        this.spaces = true;
        this.headers = false;
        this.searched = false;
        return ['', a.identity];
      case 'ATI':
        return [a.identity];
      case 'ATE0':
      case 'ATE1':
        this.echo = cmd === 'ATE1';
        return ['OK'];
      case 'ATL0':
      case 'ATL1':
        this.linefeeds = cmd === 'ATL1';
        return ['OK'];
      case 'ATS0':
      case 'ATS1':
        this.spaces = cmd === 'ATS1';
        return ['OK'];
      case 'ATH0':
      case 'ATH1':
        if (!a.understandsHeaders) return ['?'];
        this.headers = cmd === 'ATH1';
        return ['OK'];
      case 'ATSP0':
        this.kMode = false;
        this.kReady = false;
        return ['OK'];
      case 'ATSP5':
        this.kMode = true;
        this.kReady = false;
        return ['OK'];
      case 'ATFI': {
        if (!this.kMode) return ['?'];
        const v = this.scenario.vehicle;
        const found = v.reachable && v.kline?.some((m) => m.address === this.kTarget);
        this.kReady = Boolean(found);
        return [found ? 'BUS INIT: ...OK' : 'BUS INIT: ...ERROR'];
      }
      case 'ATDP': {
        if (!a.understandsDp) return ['?'];
        const v = this.scenario.vehicle;
        return [v.reachable && this.searched ? `AUTO, ${v.description}` : 'AUTO'];
      }
      case 'ATRV': {
        if (!a.understandsRv) return ['?'];
        const seq = a.voltageSequence;
        const v = seq?.length
          ? (seq[Math.min(this.voltageReads++, seq.length - 1)] ?? a.voltage)
          : a.voltage;
        return [`${v.toFixed(1)}V`];
      }
      default:
        return ['?'];
    }
  }

  private obd(cmd: string): string[] {
    if (!/^[0-9A-F]+$/.test(cmd) || cmd.length % 2 !== 0) return ['?'];
    const v = this.scenario.vehicle;
    if (!v.reachable) return [v.reply];
    if (v.offAfterMs !== undefined && this.elapsed() >= v.offAfterMs) return ['NO DATA'];
    const service = Number.parseInt(cmd.slice(0, 2), 16);
    if (this.kMode) return this.kLineRequest(cmd);
    if (this.header !== null) return this.moduleRequest(cmd, v.family);
    const responses: { ecu: SimEcu; data: number[][] }[] = [];

    for (const ecu of v.ecus) {
      let data: number[][] | null = null;
      if (service === 0x01 && cmd.length === 4)
        data = this.mode01(ecu, Number.parseInt(cmd.slice(2), 16));
      else if ((service === 0x03 || service === 0x07 || service === 0x0a) && cmd.length === 2) {
        data = this.dtcs(ecu, service, v.family);
      } else if (service === 0x04 && cmd.length === 2) data = this.clear(ecu);
      else if (service === 0x02 && cmd.length === 6 && cmd.endsWith('00'))
        data = this.mode02(ecu, Number.parseInt(cmd.slice(2, 4), 16));
      else if (service === 0x06 && cmd.length === 4)
        data = this.mode06(ecu, Number.parseInt(cmd.slice(2), 16));
      if (data) responses.push({ ecu, data });
    }
    if (responses.length === 0) return ['NO DATA'];
    return responses.flatMap(({ ecu, data }) =>
      data.flatMap((d) => this.format(ecu.address, d, v.family)),
    );
  }

  private mode01(ecu: SimEcu, pid: number): number[][] | null {
    if (pid === 0x00 || pid === 0x20 || pid === 0x40) {
      const all = [...ecu.supportedPids];
      // A tabela anuncia a próxima tabela se houver PID acima dela.
      if (all.some((p) => p > 0x20)) all.push(0x20);
      if (all.some((p) => p > 0x40)) all.push(0x40);
      const bytes = [0, 0, 0, 0];
      for (const p of all) {
        const offset = p - pid - 1;
        if (offset < 0 || offset >= 32) continue;
        bytes[offset >> 3] = (bytes[offset >> 3] ?? 0) | (0x80 >> (offset & 7));
      }
      if (pid !== 0x00 && bytes.every((b) => b === 0)) return null;
      return [[0x41, pid, ...bytes]];
    }
    if (ecu.negativePids?.includes(pid)) return [[0x7f, 0x01, 0x12]];
    if (!ecu.supportedPids.includes(pid)) return null;
    const wasCleared = this.cleared.has(ecu.address);
    if (pid === 0x01) {
      const stored = wasCleared ? 0 : ecu.dtcs.stored.length & 0x7f;
      const [b, c, d] = ecu.readiness ?? [0x07, 0xe5, 0x00];
      // Depois do modo 04, todo monitor suportado volta a "não concluído".
      const after = wasCleared ? [b | ((b & 0x07) << 4), c, c] : [b, c, d];
      const mil = ecu.milOn && !wasCleared ? 0x80 : 0;
      return [[0x41, 0x01, mil | stored, ...after]];
    }
    if (wasCleared && (pid === 0x21 || pid === 0x31 || pid === 0x4e)) {
      return [[0x41, pid, 0, 0]];
    }
    const raw = ecu.values[pid];
    if (raw === undefined) return null;
    const value = typeof raw === 'function' ? raw(this.elapsed()) : raw;
    const bytes = encodePid(pid, value);
    return bytes ? [[0x41, pid, ...bytes]] : null;
  }

  private dtcs(
    ecu: SimEcu,
    service: number,
    family: 'CAN11' | 'CAN29' | 'LEGACY',
  ): number[][] | null {
    const wasCleared = this.cleared.has(ecu.address);
    const source =
      service === 0x03
        ? wasCleared
          ? []
          : ecu.dtcs.stored
        : service === 0x07
          ? wasCleared
            ? []
            : ecu.dtcs.pending
          : ecu.dtcs.permanent;
    if (source === 'NO_DATA') return null;
    if (source === 'NEGATIVE') return [[0x7f, service, 0x11]];
    const pairs = source.flatMap(dtcToBytes);
    const response = service + 0x40;
    if (family !== 'LEGACY') return [[response, source.length, ...pairs]];
    // Legado: 3 códigos por mensagem, completados com 0000.
    const messages: number[][] = [];
    for (let i = 0; i < Math.max(pairs.length, 1); i += 6) {
      const chunk = pairs.slice(i, i + 6);
      while (chunk.length < 6) chunk.push(0);
      messages.push([response, ...chunk]);
    }
    return messages;
  }

  /** Pedido com cabeçalho trocado (ADR 0012): só módulos do cenário, só leitura de códigos. */
  private moduleRequest(cmd: string, family: 'CAN11' | 'CAN29' | 'LEGACY'): string[] {
    const v = this.scenario.vehicle;
    if (!v.reachable) return [v.reply];
    const m = v.modules?.find((x) => x.request === this.header);
    if (!m) return ['NO DATA'];
    const code = this.clearedModules.has(m.request) && !m.faultPresent ? undefined : m.dtcs[0];
    // ADR 0018: apagar os códigos do módulo, no protocolo dele.
    if (cmd === '14FFFFFF' || cmd === '14FF00') {
      const mine = (cmd === '14FFFFFF') === (m.protocol === 'UDS');
      if (!mine) return this.format(m.response, [0x7f, 0x14, 0x11], family);
      if (m.clearReply === 'NEGATIVE_22')
        return this.format(m.response, [0x7f, 0x14, 0x22], family);
      this.clearedModules.add(m.request);
      return this.format(m.response, [0x54, ...(m.protocol === 'KWP' ? [0xff, 0x00] : [])], family);
    }
    if (cmd === '1902FF') {
      if (m.protocol !== 'UDS') return this.format(m.response, [0x7f, 0x19, 0x11], family);
      const dtc = code ? [...dtcToBytes(code), 0x00, 0x09] : [];
      return this.format(m.response, [0x59, 0x02, 0xff, ...dtc], family);
    }
    if (cmd === '1800FF00') {
      if (m.protocol !== 'KWP') return this.format(m.response, [0x7f, 0x18, 0x11], family);
      const dtc = code ? [...dtcToBytes(code), 0x60] : [];
      return this.format(m.response, [0x58, code ? 1 : 0, ...dtc], family);
    }
    return ['NO DATA'];
  }

  /** Linha K (ISO 14230): só módulos do cenário, depois do ATFI, leitura e apagar (KWP). */
  private kLineRequest(cmd: string): string[] {
    const v = this.scenario.vehicle;
    if (!v.reachable || !this.kReady) return ['NO DATA'];
    const m = v.kline?.find((x) => x.address === this.kTarget);
    if (!m) return ['NO DATA'];
    const key = `K${m.address}`;
    const line = (bytes: number[]) => [bytes.map(hex2).join(this.spaces ? ' ' : '')];
    if (cmd === '1800FF00' || cmd === '1802FF00') {
      const codes = this.clearedModules.has(key) && !m.faultPresent ? [] : m.dtcs;
      return line([0x58, codes.length, ...codes.flatMap((c) => [...dtcToBytes(c), 0x60])]);
    }
    if (cmd === '14FF00') {
      this.clearedModules.add(key);
      return line([0x54, 0xff, 0x00]);
    }
    return line([0x7f, Number.parseInt(cmd.slice(0, 2), 16), 0x11]);
  }

  /** Modo 02, quadro 00 (ADR 0013): foto da falha; some depois do modo 04. */
  private mode02(ecu: SimEcu, pid: number): number[][] | null {
    if (ecu.freezeFrame === undefined) return null;
    const ff = this.cleared.has(ecu.address) ? null : ecu.freezeFrame;
    if (pid === 0x02) return [[0x42, 0x02, 0x00, ...(ff ? dtcToBytes(ff.dtc) : [0, 0])]];
    if (pid === 0x00) {
      const bytes = [0, 0, 0, 0];
      for (const p of [0x02, ...Object.keys(ff?.values ?? {}).map(Number)]) {
        const o = p - 1;
        if (o >= 0 && o < 32) bytes[o >> 3] = (bytes[o >> 3] ?? 0) | (0x80 >> (o & 7));
      }
      return [[0x42, 0x00, 0x00, ...bytes]];
    }
    const value = ff?.values[pid];
    if (value === undefined) return null;
    const bytes = encodePid(pid, value);
    return bytes ? [[0x42, pid, 0x00, ...bytes]] : null;
  }

  /** Modo 06 em formato CAN (ADR 0013): mapas de suporte e registros de 9 bytes por teste. */
  private mode06(ecu: SimEcu, mid: number): number[][] | null {
    const tests = ecu.monitorTests;
    if (!tests) return null;
    const mids = [...new Set(tests.map((t) => t.mid))];
    if (mid % 0x20 === 0) {
      const all = [...mids];
      for (let b = 0x20; b <= 0xe0; b += 0x20) if (mids.some((m) => m > b)) all.push(b);
      const bytes = [0, 0, 0, 0];
      for (const m of all) {
        const o = m - mid - 1;
        if (o < 0 || o >= 32) continue;
        bytes[o >> 3] = (bytes[o >> 3] ?? 0) | (0x80 >> (o & 7));
      }
      if (mid !== 0 && bytes.every((b) => b === 0)) return null;
      return [[0x46, mid, ...bytes]];
    }
    const mine = tests.filter((t) => t.mid === mid);
    if (mine.length === 0) return null;
    const two = (n: number) => [(n >> 8) & 0xff, n & 0xff];
    return [
      [
        0x46,
        ...mine.flatMap((t) => [
          t.mid,
          t.tid,
          t.uasid,
          ...two(t.value),
          ...two(t.min),
          ...two(t.max),
        ]),
      ],
    ];
  }

  /** Modo 04 (ADR 0011): apaga só o estado desta conexão simulada; o cenário não muda. */
  private clear(ecu: SimEcu): number[][] | null {
    const reply = ecu.clearReply ?? 'POSITIVE';
    if (reply === 'NO_DATA') return null;
    if (reply === 'NEGATIVE_22') return [[0x7f, 0x04, 0x22]];
    this.cleared.add(ecu.address);
    return [[0x44]];
  }

  private format(address: string, data: number[], family: 'CAN11' | 'CAN29' | 'LEGACY'): string[] {
    const join = (bytes: string[]) => bytes.join(this.spaces ? ' ' : '');
    if (family === 'LEGACY') {
      if (!this.headers) return [join(data.map(hex2))];
      const frame = [0x48, 0x6b, Number.parseInt(address, 16), ...data];
      const checksum = frame.reduce((s, b) => (s + b) & 0xff, 0);
      return [join([...frame, checksum].map(hex2))];
    }
    if (!this.headers) {
      if (data.length <= 7) return [join(data.map(hex2))];
      const lines = [data.length.toString(16).toUpperCase().padStart(3, '0')];
      lines.push(`0:${this.spaces ? ' ' : ''}${join(data.slice(0, 6).map(hex2))}`);
      for (let i = 6, seq = 1; i < data.length; i += 7, seq++) {
        lines.push(
          `${(seq % 16).toString(16).toUpperCase()}:${this.spaces ? ' ' : ''}${join(data.slice(i, i + 7).map(hex2))}`,
        );
      }
      return lines;
    }
    const pad = (bytes: number[]) => {
      while (bytes.length < 8) bytes.push(address === '7E9' ? 0xaa : 0x00);
      return bytes;
    };
    if (data.length <= 7) return [join([address, ...pad([data.length, ...data]).map(hex2)])];
    const lines = [
      join([
        address,
        ...[0x10 | ((data.length >> 8) & 0x0f), data.length & 0xff, ...data.slice(0, 6)].map(hex2),
      ]),
    ];
    for (let i = 6, seq = 1; i < data.length; i += 7, seq++) {
      lines.push(join([address, ...pad([0x20 | (seq % 16), ...data.slice(i, i + 7)]).map(hex2)]));
    }
    return lines;
  }
}

/** Bytes de dados de um PID do modo 01 (também usados pela foto da falha do modo 02). */
function encodePid(pid: number, value: number): number[] | null {
  const two = (n: number) => [(n >> 8) & 0xff, n & 0xff];
  switch (pid) {
    case 0x04:
    case 0x11:
    case 0x2f:
      return [Math.round((value * 255) / 100) & 0xff];
    case 0x05:
      return [(Math.round(value) + 40) & 0xff];
    case 0x0c:
      return [...two(Math.round(value * 4))];
    case 0x0d:
      return [Math.round(value) & 0xff];
    case 0x42:
      return [...two(Math.round(value * 1000))];
    // ADR 0010: sensores extras do Ao vivo.
    case 0x06:
    case 0x07:
      return [Math.min(Math.max(Math.round((value * 128) / 100 + 128), 0), 255)];
    case 0x0b:
    case 0x33:
      return [Math.round(value) & 0xff];
    case 0x0e:
      return [Math.min(Math.max(Math.round((value + 64) * 2), 0), 255)];
    case 0x0f:
      return [(Math.round(value) + 40) & 0xff];
    case 0x10:
      return [...two(Math.round(value * 100))];
    case 0x21:
    case 0x31:
    case 0x4e:
      // ADR 0009: contadores de 16 bits que param no máximo.
      return [...two(Math.min(Math.max(Math.round(value), 0), 0xffff))];
    // ADR 0026: valores fictícios para ensaiar os decodificadores do laboratório.
    case 0x5c:
      return [Math.round(value + 40)];
    case 0x0a:
      return [Math.round(value / 3)];
    case 0x22:
      return two(Math.round(value / 0.079));
    case 0x23:
      return two(Math.round(value / 10));
    case 0x14:
    case 0x15:
      return [Math.round(value * 200), 0xff];
    case 0x24:
    case 0x25:
    case 0x34:
    case 0x35:
      return [...two(Math.round(value * 32768)), 0x80, 0x00];
    case 0x3c:
    case 0x3d:
    case 0x3e:
    case 0x3f:
      return two(Math.round((value + 40) * 10));
    case 0x52:
    case 0x5b:
      return [Math.round((value * 255) / 100)];
    case 0x5e:
      return two(Math.round(value / 0.05));
    default:
      return null;
  }
}
