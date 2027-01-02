import { copy } from '@/copy/pt-BR';
import { formatDate, formatDateTime } from '@/design-system/format';
import { momentSentence } from '@/features/moment/moment';
import { escapeHtml } from '@/features/purchase/purchaseDocument';
import { freezeRows } from '@/features/shared/FreezeFrameValues';
import type { Repair, RepairProof } from '@/repair/repairs';

const c = copy.repair;

const codeLine = (code: string) => {
  const title = copy.fault.explain(code)?.title;
  return title ? `${code}: ${title}` : code;
};

export const afterText = (states: RepairProof['codes'][number]['states']): string =>
  states.length
    ? c.present(states.map((s) => copy.dtcStates[s].label.toLowerCase()).join(', '))
    : c.absent;

/** Antes e depois da oficina, para guardar com a nota. Não diz que o carro está bom. */
export function repairDocument(
  repair: Repair,
  proof: RepairProof,
  carName: string | null,
  now: number,
): { html: string; text: string } {
  const e = escapeHtml;
  const { after } = proof;
  const sentence = repair.freeze ? momentSentence(repair.freeze.values) : null;
  const before = [
    ...repair.codes.map(codeLine),
    ...(sentence ? [sentence] : []),
    ...(repair.freeze ? freezeRows(repair.freeze.values).map((r) => `${r.label}: ${r.text}`) : []),
  ];
  const afterRows = after
    ? [
        ...proof.codes.map((x) => `${x.code}: ${afterText(x.states)}`),
        proof.tests ? c.tests(proof.tests.done, proof.tests.total) : c.testsUnknown,
        after.mil.status !== 'OK'
          ? copy.result.milUnknown
          : after.mil.value.on
            ? copy.result.milOn
            : copy.result.milOff,
        ...(proof.newCodes.length ? [c.newCodes(proof.newCodes.join(', '))] : []),
      ]
    : [c.noCheckAfter];
  const sections: [string, string[]][] = [
    [c.beforeTitle(formatDateTime(repair.beforeAt)), before],
    [
      repair.doneAt === null ? c.serviceTitle : c.serviceAt(formatDate(repair.doneAt)),
      [repair.service.trim() || c.noService],
    ],
    [after ? c.afterTitle(formatDateTime(after.finishedAt)) : c.afterNone, afterRows],
    [c.resultTitle, [c.status[proof.status].title, c.status[proof.status].body]],
  ];
  const simulated = repair.origin === 'REAL' ? [] : [copy.share.simulated];
  const text = [
    c.documentTitle,
    ...simulated,
    ...(carName ? [carName] : []),
    c.generated(formatDateTime(now)),
    ...sections.flatMap(([title, rows]) => ['', `${title}:`, ...rows.map((r) => `- ${r}`)]),
    '',
    c.disclaimer,
  ].join('\n');
  const html = `<!DOCTYPE html>
<html lang="pt-BR"><head><meta charset="utf-8"><title>${e(c.documentTitle)}</title>
<style>
  @page { size: A4; margin: 16mm 14mm; }
  body { font-family: Roboto, Arial, sans-serif; color: #111827; font-size: 11pt; line-height: 1.4; }
  h1 { font-size: 18pt; margin: 0 0 4px; color: #0E1235; }
  h2 { font-size: 13pt; margin: 18px 0 6px; border-bottom: 2px solid #FF5A66; padding-bottom: 3px; page-break-after: avoid; }
  .car { font-size: 13pt; font-weight: 700; margin: 8px 0 2px; }
  .meta { color: #4B5563; margin: 0; }
  .warn { font-weight: 700; color: #B42318; }
  ul { margin: 0; padding-left: 18px; }
  li { overflow-wrap: anywhere; }
  .disclaimer { margin-top: 18px; padding: 10px; border: 1px solid #D1D5DB; border-radius: 6px; font-size: 9.5pt; color: #374151; page-break-inside: avoid; }
</style></head><body>
<h1>${e(c.documentTitle)}</h1>
${simulated.map((s) => `<p class="warn">${e(s)}</p>`).join('')}
${carName ? `<p class="car">${e(carName)}</p>` : ''}
<p class="meta">${e(c.generated(formatDateTime(now)))}</p>
${sections
  .map(
    ([title, rows]) =>
      `<h2>${e(title)}</h2><ul>${rows.map((r) => `<li>${e(r)}</li>`).join('')}</ul>`,
  )
  .join('\n')}
<div class="disclaimer">${e(c.disclaimer)}</div>
</body></html>`;
  return { html, text };
}
