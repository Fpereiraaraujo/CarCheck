import { DTC_SOURCE, systemOf, type PartId } from '@carcheck/car-xray';

import { copy } from '@/copy/pt-BR';
import { formatDateTime, formatReading } from '@/design-system/format';

import { partReadings, type PartState, type XrayCode, type XrayReadings } from './model';

const x = copy.xray;

export const QUESTIONS = ['cause', 'urgent', 'investigate', 'mechanic', 'cost', 'data'] as const;
export type QuestionId = (typeof QUESTIONS)[number];

export interface AnswerInput {
  part: PartId;
  state: PartState;
  /** Códigos ligados à peça. */
  codes: readonly XrayCode[];
  /** Quando os códigos foram lidos. */
  checkedAt: number | null;
  readings: XrayReadings;
}

/**
 * Respostas prontas para as perguntas mais comuns, montadas no celular a partir do catálogo e
 * dos dados na tela. Sem internet e sem custo: a CarCheck AI só entra quando a pessoa pede.
 */
export function localAnswer(question: QuestionId, input: AnswerInput): string[] {
  const { part, state, codes, checkedAt, readings } = input;
  const check = x.checks[systemOf(part)];
  const when = checkedAt === null ? '' : formatDateTime(checkedAt);
  switch (question) {
    case 'cause': {
      const causes = [...new Set(codes.flatMap((c) => copy.fault.explain(c.code)?.causes ?? []))];
      return causes.length ? causes.slice(0, 6) : [x.ask.signsLead(x.parts[part].signs)];
    }
    case 'urgent':
      return [
        state === 'serious'
          ? x.ask.urgentSerious
          : codes.length
            ? x.ask.urgentCode
            : state === 'clear'
              ? x.ask.urgentNone
              : x.ask.urgentUnknown,
      ];
    case 'investigate':
      return [check];
    case 'mechanic':
      return [
        codes.length && when
          ? x.ask.mechanicCode(codes.map((c) => c.code).join(', '), when, check)
          : x.ask.mechanicNone(x.parts[part].name, check),
      ];
    case 'cost':
      return [x.ask.cost];
    case 'data': {
      const lines = codes.map((c) =>
        x.ask.dataCode(
          c.code,
          c.states.map((s) => copy.dtcStates[s].label.toLowerCase()).join(', '),
          when,
        ),
      );
      for (const id of partReadings(part)) {
        const r = readings[id];
        if (r?.status === 'OK')
          lines.push(
            `${x.readings[id]}: ${formatReading(r).text}. ${x.live.readAt(formatDateTime(r.at))}`,
          );
      }
      if (codes.length) lines.push(x.ask.dataSource(DTC_SOURCE));
      return lines.length ? lines : [x.ask.dataNone];
    }
  }
}
