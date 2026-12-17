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
    switch (cmd) {
      case 'ATZ':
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
        return ['OK'];
      case 'ATDP': {
        if (!a.understandsDp) return ['?'];
        const v = this.scenario.vehicle;
        return [v.reachable && this.searched ? `AUTO, ${v.description}` : 'AUTO'];
      }
      case 'ATRV':
        return a.understandsRv ? [`${a.voltage.toFixed(1)}V`] : ['?'];
      default:
        return ['?'];
    }
  }

  private obd(cmd: string): string[] {
    if (!/^[0-9A-F]+$/.test(cmd) || cmd.length % 2 !== 0) return ['?'];
    const v = this.scenario.vehicle;
    if (!v.reachable) return [v.reply];
    const service = Number.parseInt(cmd.slice(0, 2), 16);
    const responses: { ecu: SimEcu; data: number[][] }[] = [];

    for (const ecu of v.ecus) {
      let data: number[][] | null = null;
      if (service === 0x01 && cmd.length === 4)
        data = this.mode01(ecu, Number.parseInt(cmd.slice(2), 16));
      else if ((service === 0x03 || service === 0x07 || service === 0x0a) && cmd.length === 2) {
        data = this.dtcs(ecu, service, v.family);
      }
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
    if (pid === 0x01) {
      const stored = ecu.dtcs.stored.length & 0x7f;
      const [b, c, d] = ecu.readiness ?? [0x07, 0xe5, 0x00];
      return [[0x41, 0x01, (ecu.milOn ? 0x80 : 0) | stored, b, c, d]];
    }
    const raw = ecu.values[pid];
    if (raw === undefined) return null;
    const value = typeof raw === 'function' ? raw(this.elapsed()) : raw;
    const two = (n: number) => [(n >> 8) & 0xff, n & 0xff];
    switch (pid) {
      case 0x04:
      case 0x11:
        return [[0x41, pid, Math.round((value * 255) / 100) & 0xff]];
      case 0x05:
        return [[0x41, pid, (Math.round(value) + 40) & 0xff]];
      case 0x0c:
        return [[0x41, pid, ...two(Math.round(value * 4))]];
      case 0x0d:
        return [[0x41, pid, Math.round(value) & 0xff]];
      case 0x42:
        return [[0x41, pid, ...two(Math.round(value * 1000))]];
      // ADR 0010: sensores extras do Ao vivo.
      case 0x06:
      case 0x07:
        return [[0x41, pid, Math.min(Math.max(Math.round((value * 128) / 100 + 128), 0), 255)]];
      case 0x0b:
      case 0x33:
        return [[0x41, pid, Math.round(value) & 0xff]];
      case 0x0e:
        return [[0x41, pid, Math.min(Math.max(Math.round((value + 64) * 2), 0), 255)]];
      case 0x0f:
        return [[0x41, pid, (Math.round(value) + 40) & 0xff]];
      case 0x10:
        return [[0x41, pid, ...two(Math.round(value * 100))]];
      case 0x21:
      case 0x31:
      case 0x4e:
        // ADR 0009: contadores de 16 bits que param no máximo.
        return [[0x41, pid, ...two(Math.min(Math.max(Math.round(value), 0), 0xffff))]];
      default:
        return null;
    }
  }

  private dtcs(
    ecu: SimEcu,
    service: number,
    family: 'CAN11' | 'CAN29' | 'LEGACY',
  ): number[][] | null {
    const source =
      service === 0x03 ? ecu.dtcs.stored : service === 0x07 ? ecu.dtcs.pending : ecu.dtcs.permanent;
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
