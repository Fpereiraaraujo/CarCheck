import { DTC_SOURCE, systemOf, type PartId } from '@carcheck/car-xray';

import { copy } from '@/copy/pt-BR';
import { formatDateTime, formatReading } from '@/design-system/format';

import type { Finding } from './findings';
import { partReadings, type PartState, type XrayCode, type XrayReadings } from './model';

const x = copy.xray;
const lowerFirst = (text: string) => text.charAt(0).toLowerCase() + text.slice(1);

export const QUESTIONS = ['cause', 'urgent', 'investigate', 'mechanic', 'cost', 'data'] as const;
export type QuestionId = (typeof QUESTIONS)[number];

export interface AnswerInput {
  part: PartId;
  state: PartState;
  /** Códigos ligados à peça. */
  codes: readonly XrayCode[];
  /** Outros achados do app nesta peça, do mais grave para o menos. */
  findings?: readonly Finding[];
  /** Quando os códigos foram lidos. */
  checkedAt: number | null;
  readings: XrayReadings;
}

/**
 * Respostas prontas para as perguntas mais comuns, montadas no celular a partir do catálogo e
 * dos dados na tela. Sem internet e sem custo: a CarCheck AI só entra quando a pessoa pede.
 */
export function localAnswer(question: QuestionId, input: AnswerInput): string[] {
  const { part, state, codes, findings = [], checkedAt, readings } = input;
  const check = x.checks[systemOf(part)];
  const when = checkedAt === null ? '' : formatDateTime(checkedAt);
  switch (question) {
    case 'cause': {
      const causes = [
        ...new Set([
          ...findings.flatMap((f) => f.causes),
          ...codes.flatMap((c) => copy.fault.explain(c.code)?.causes ?? []),
        ]),
      ];
      return causes.length ? causes.slice(0, 6) : [x.ask.signsLead(x.parts[part].signs)];
    }
    case 'urgent':
      if (state !== 'serious' && findings.length)
        return [
          ...new Set([
            ...findings.map((f) => f.urgent),
            ...(codes.length ? [x.ask.urgentCode] : []),
          ]),
        ];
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
          : findings[0]
            ? x.ask.mechanicFinding(
                lowerFirst(findings[0].title),
                lowerFirst(findings[0].evidence),
                formatDateTime(findings[0].at),
                check,
              )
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
      lines.unshift(
        ...findings.map((f) => x.ask.dataFinding(f.title, f.evidence, formatDateTime(f.at))),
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
