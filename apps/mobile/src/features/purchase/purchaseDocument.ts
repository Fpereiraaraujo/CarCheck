import { copy } from '@/copy/pt-BR';
import { formatDateTime } from '@/design-system/format';
import {
  comparePrice,
  formatBrlMinor,
  referenceFreshness,
  yearLabel,
  type FipeReference,
} from './marketPrice';

import {
  carName,
  formatKm,
  PURCHASE_CHECKS,
  purchaseSummary,
  purchaseReadingDetails,
  type FindingTone,
  type PurchaseReport,
} from './purchaseReport';
import { historyReportLines } from './vehicleHistory';

/** Escapa texto para HTML: tudo o que entra no PDF passa por aqui (inclusive o que o usuário digitou). */
export function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

const p = copy.purchase;
const maskIdentifiers = (text: string) =>
  text
    .replace(/\b[A-Z]{3}[- ]?\d[A-Z0-9]\d{2}\b/gi, '•••••••')
    .replace(/\b[A-HJ-NPR-Z0-9]{17}\b/gi, '•••••••••••••••••')
    .replace(/\b\d{3}\.\d{3}\.\d{3}-\d{2}\b/g, '•••.•••.•••-••')
    .replace(/\b[\w.+-]+@[\w.-]+\.[A-Z]{2,}\b/gi, '••••');

function historyLines(report: PurchaseReport): string[] {
  const history = report.car.history;
  return historyReportLines(history, history ? formatDateTime(history.queriedAt) : '');
}

function quoteLines(ref: FipeReference, generatedAt: number): string[] {
  const freshness = referenceFreshness(ref.referenceMonth, generatedAt);
  return [
    `${ref.description} · ${yearLabel(ref.modelYear)} · ${ref.fuel}`,
    `${p.fipeCode(ref.fipeCode)} · ${ref.referenceMonth} · ${formatBrlMinor(ref.valueMinor)}`,
    `${p.fipeSource} · ${p.fipeLast} ${formatDateTime(ref.retrievedAt)}`,
    ...(freshness === 'OLDER'
      ? [p.fipeStale]
      : freshness === 'UNKNOWN'
        ? [p.fipeCompetenceUnknown]
        : []),
  ];
}

function marketLines(report: PurchaseReport, generatedAt: number): string[] {
  const ref = report.car.fipeReference;
  const declared = report.car.declaredReferenceMinor;
  if (!ref && declared === undefined) return [p.fipeMissing];
  const comparison =
    report.car.askingPriceMinor != null
      ? comparePrice(report.car.askingPriceMinor, ref?.valueMinor ?? declared ?? 0)
      : null;
  return [
    ...(ref ? quoteLines(ref, generatedAt) : [p.fipeDeclared(formatBrlMinor(declared ?? 0))]),
    ...(comparison
      ? [
          p.fipeRelative[comparison.relative] +
            ' · ' +
            p.fipeDifference(
              formatBrlMinor(comparison.differenceMinor),
              `${comparison.differencePercent.toFixed(2).replace('.', ',')}%`,
            ),
        ]
      : []),
    p.fipeLimit,
  ];
}

function dtcStates(states: readonly string[]): string {
  return states
    .map((s) => copy.dtcStates[s as keyof typeof copy.dtcStates].label.toLowerCase())
    .join(', ');
}

function answerLabel(report: PurchaseReport, id: (typeof PURCHASE_CHECKS)[number]): string {
  const a = report.answers[id];
  return a === 'GOOD'
    ? p.checks[id].good
    : a === 'BAD'
      ? p.checks[id].bad
      : a === 'NA'
        ? p.notApplicable
        : p.notChecked;
}

/** Texto do laudo para WhatsApp ou e-mail (o mesmo conteúdo do PDF, sem formatação). */
export function buildPurchaseText(report: PurchaseReport, generatedAt: number): string {
  const lines: string[] = [p.reportTitle];
  if (report.origin === 'SIMULATED' || report.origin === 'REPLAY') lines.push(p.simulated);
  lines.push(maskIdentifiers(carName(report.car) ?? p.carUnknown));
  const details = [report.car.version, report.car.fuel, report.car.transmission]
    .filter(Boolean)
    .join(' · ');
  if (details) lines.push(maskIdentifiers(details));
  if (report.car.odometerKm !== null) lines.push(p.odometerValue(formatKm(report.car.odometerKm)));
  if (report.car.askingPriceMinor != null)
    lines.push(p.declaredPrice(formatBrlMinor(report.car.askingPriceMinor)));
  lines.push(
    report.checkedAt === null ? p.electronicNotDone : p.checkAt(formatDateTime(report.checkedAt)),
    p.electronicState[report.electronic],
    p.generatedAt(formatDateTime(generatedAt)),
  );

  lines.push('', `${p.summaryTitle}: ${purchaseSummary(report)}`);
  if (report.findings.length > 0) {
    lines.push('', `${p.findingsTitle}:`);
    for (const f of report.findings)
      lines.push(
        `- [${p.tones[f.tone]} · ${f.source === 'SCANNER' ? p.sourceScanner : p.sourceBuyer}] ${f.text}`,
      );
  }

  lines.push('', `${p.codesTitle}:`);
  for (const query of report.codeQueries) lines.push(`- ${query.label}: ${query.status}`);
  if (report.codes.length === 0)
    lines.push(
      report.codeQueries.some((query) => query.status === copy.queryStatus.ANSWERED)
        ? p.noCodes
        : p.noReadCodes,
    );
  for (const dtc of report.codes)
    lines.push(
      `- ${dtc.code} (${dtcStates(dtc.states)})${dtc.ecu ? ` · ${copy.fault.technicalEcu} ${dtc.ecu}` : ''}`,
    );

  if (report.readiness && report.readiness.total > 0) {
    lines.push(
      '',
      `${p.readinessTitle}: ${copy.readiness.summary(report.readiness.done, report.readiness.total)}`,
    );
  }
  if (report.freezeFrame) lines.push(report.freezeFrame);

  if (report.systems.length) {
    lines.push('', `${p.systemsTitle}:`);
    for (const s of report.systems)
      lines.push(`- ${s.name}: ${s.label}${s.check ? `. ${s.check}` : ''}`);
  }

  lines.push('', `${p.readingsTitle}:`);
  for (const r of report.readings)
    lines.push(`- ${r.label}: ${r.text} · ${purchaseReadingDetails(r)}`);
  if (!report.readings.length) lines.push(p.electronicNotDone);

  lines.push('', `${p.checksReportTitle} (${p.checksReportHint})`);
  for (const id of PURCHASE_CHECKS)
    lines.push(`- ${p.checks[id].question} ${answerLabel(report, id)}`);

  if (report.notes) lines.push('', p.notes, maskIdentifiers(report.notes));
  lines.push(
    '',
    `${p.historyTitle}:`,
    ...historyLines(report),
    '',
    ...marketLines(report, generatedAt),
    p.scope,
    p.disclaimer,
    report.resultId ? p.footer(report.resultId) : `RaioX Motor · ${report.ruleVersion}`,
  );
  return lines.join('\n');
}

/** Pedido e tabela lado a lado, para mostrar na negociação. */
function priceBox(report: PurchaseReport): string {
  const asking = report.car.askingPriceMinor;
  const reference = report.car.fipeReference?.valueMinor ?? report.car.declaredReferenceMinor;
  const cell = (label: string, value: string) =>
    `<td class="price"><span class="hint">${escapeHtml(label)}</span><br><b>${escapeHtml(value)}</b></td>`;
  const cells = [
    ...(asking ? [cell(p.askingShort, formatBrlMinor(asking))] : []),
    ...(reference ? [cell(p.referenceShort, formatBrlMinor(reference))] : []),
  ];
  return cells.length
    ? `<table class="prices"><tbody><tr>${cells.join('')}</tr></tbody></table>`
    : '';
}

const TONE_COLOR: Record<FindingTone, { bg: string; fg: string }> = {
  serious: { bg: '#FDECEC', fg: '#A11B1B' },
  attention: { bg: '#FFF4E0', fg: '#8A4B00' },
  info: { bg: '#EAF1FF', fg: '#1D4ED8' },
};

/**
 * HTML do laudo para o expo-print (A4). Sem imagens nem fontes externas: o PDF é gerado
 * sem internet. Todo texto passa por `escapeHtml`.
 */
export function buildPurchaseHtml(report: PurchaseReport, generatedAt: number): string {
  const e = escapeHtml;
  const car = maskIdentifiers(carName(report.car) ?? p.carUnknown);
  const details = [report.car.version, report.car.fuel, report.car.transmission]
    .filter(Boolean)
    .join(' · ');
  const scope =
    report.checkedAt === null ? p.electronicNotDone : p.checkAt(formatDateTime(report.checkedAt));
  const electronic = report.electronic !== 'NOT_PERFORMED';
  const queryRows = report.codeQueries
    .map((query) => `<p class="meta">${e(query.label)} · ${e(query.status)}</p>`)
    .join('');
  const findings = report.findings
    .map((f) => {
      const c = TONE_COLOR[f.tone];
      return `<li class="finding" style="background:${c.bg}"><span class="tag" style="color:${c.fg}">${e(p.tones[f.tone])}</span> ${e(f.source === 'SCANNER' ? p.sourceScanner : p.sourceBuyer)} · ${e(f.text)}</li>`;
    })
    .join('');
  const codes =
    report.codes.length === 0
      ? `<p>${e(report.codeQueries.some((query) => query.status === copy.queryStatus.ANSWERED) ? p.noCodes : p.noReadCodes)}</p>`
      : `<table><tbody>${report.codes
          .map((d) => {
            const title = copy.fault.explain(d.code)?.title;
            return `<tr><td class="code">${e(d.code)}${d.ecu ? `<p class="hint">${e(copy.fault.technicalEcu)} ${e(d.ecu)}</p>` : ''}</td><td>${e(title ?? '')}</td><td>${e(dtcStates(d.states))}</td></tr>`;
          })
          .join('')}</tbody></table>`;
  const systems = report.systems.length
    ? `<h2>${e(p.systemsTitle)}</h2><p class="hint">${e(p.systemsHint)}</p><table><tbody>${report.systems
        .map(
          (s) =>
            `<tr><td>${e(s.name)}</td><td>${e(s.label)}${s.check ? `<p class="hint">${e(s.check)}</p>` : ''}</td></tr>`,
        )
        .join('')}</tbody></table>`
    : '';
  const readiness =
    report.readiness && report.readiness.total > 0
      ? `<h2>${e(p.readinessTitle)}</h2><p>${e(copy.readiness.summary(report.readiness.done, report.readiness.total))}</p><table><tbody>${report.readiness.monitors
          .map(
            (m) =>
              `<tr><td>${e(copy.readiness.monitors[m.id])}</td><td>${e(m.complete ? copy.readiness.complete : copy.readiness.incomplete)}</td></tr>`,
          )
          .join('')}</tbody></table>`
      : '';
  const readings = report.readings
    .map(
      (r) =>
        `<tr><td>${e(r.label)}<p class="hint">${e(purchaseReadingDetails(r))}</p></td><td>${e(r.text)}</td></tr>`,
    )
    .join('');
  const checks = PURCHASE_CHECKS.map(
    (id) =>
      `<tr><td>${e(p.checks[id].question)}</td><td class="answer">${e(answerLabel(report, id))}</td></tr>`,
  ).join('');

  return `<!DOCTYPE html>
<html lang="pt-BR"><head><meta charset="utf-8"><title>${e(p.reportTitle)}</title>
<style>
  @page { size: A4; margin: 16mm 14mm; }
  body { font-family: -apple-system, Roboto, "Segoe UI", Arial, sans-serif; color: #111827; font-size: 11pt; line-height: 1.4; }
  .brand { background: #0E1235; color: #fff; padding: 14px 16px; border-radius: 10px; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
  .brand p { margin: 0 0 2px; color: #FF5A65; font-weight: 700; }
  h1 { font-size: 18pt; margin: 0; }
  .prices { margin-bottom: 6px; }
  .price { width: 50%; background: #F3F4F8; padding: 10px 12px; border: 4px solid #fff; }
  .price b { font-size: 16pt; }
  h2 { font-size: 13pt; margin: 18px 0 6px; border-bottom: 1px solid #E5E7EB; padding-bottom: 3px; }
  .meta { color: #4B5563; margin: 0; }
  .car { font-size: 13pt; font-weight: 700; margin: 8px 0 2px; }
  .simulated { background: #111827; color: #fff; font-weight: 700; padding: 8px 10px; border-radius: 6px; margin: 10px 0; }
  .summary { font-weight: 700; font-size: 12pt; }
  ul { list-style: none; padding: 0; margin: 0; }
  .finding { padding: 8px 10px; border-radius: 6px; margin-bottom: 6px; }
  .tag { font-weight: 700; }
  table { width: 100%; border-collapse: collapse; }
  tr, .finding, .disclaimer { page-break-inside: avoid; break-inside: avoid; }
  h2 { page-break-after: avoid; break-after: avoid; }
  td { border-bottom: 1px solid #F0F0F0; padding: 5px 4px; vertical-align: top; }
  .code { font-weight: 700; white-space: nowrap; }
  .answer { white-space: nowrap; font-weight: 600; }
  .hint { color: #4B5563; font-size: 9.5pt; margin: 0 0 4px; }
  .disclaimer { margin-top: 18px; padding: 10px; border: 1px solid #D1D5DB; border-radius: 6px; font-size: 9.5pt; color: #374151; }
  .footer { margin-top: 10px; font-size: 8.5pt; color: #6B7280; }
</style></head><body>
<div class="brand"><p>RaioX Motor</p><h1>${e(p.reportTitle)}</h1></div>
${report.origin === 'SIMULATED' || report.origin === 'REPLAY' ? `<div class="simulated">${e(p.simulated)}</div>` : ''}
<p class="car">${e(car)}</p>
${details ? `<p class="meta">${e(maskIdentifiers(details))}</p>` : ''}
${report.car.odometerKm !== null ? `<p class="meta">${e(p.odometerValue(formatKm(report.car.odometerKm)))}</p>` : ''}
${report.car.askingPriceMinor != null ? `<p class="meta">${e(p.declaredPrice(formatBrlMinor(report.car.askingPriceMinor)))}</p>` : ''}
<p class="meta">${e(scope)} · ${e(p.generatedAt(formatDateTime(generatedAt)))}</p>
${electronic ? `<p class="meta">${e(p.electronicState[report.electronic])}</p>\n` : ''}<h2>${e(p.summaryTitle)}</h2>
<p class="summary">${e(purchaseSummary(report))}</p>
${findings ? `<h2>${e(p.findingsTitle)}</h2><ul>${findings}</ul>` : ''}
<h2>${e(p.priceStep)}</h2>
${priceBox(report)}${marketLines(report, generatedAt)
    .map((line) => `<p class="meta">${e(line)}</p>`)
    .join('')}
${
  electronic
    ? `<h2>${e(p.codesTitle)}</h2>
${queryRows}
${codes}
${readiness}
${report.freezeFrame ? `<p>${e(report.freezeFrame)}</p>` : ''}
${systems}
<h2>${e(p.readingsTitle)}</h2>
<table><tbody>${readings}</tbody></table>`
    : ''
}
<h2>${e(p.checksReportTitle)}</h2>
<p class="hint">${e(p.checksReportHint)}</p>
<table><tbody>${checks}</tbody></table>
${report.notes ? `<h2>${e(p.notes)}</h2><p>${e(maskIdentifiers(report.notes))}</p>` : ''}
<h2>${e(p.historyTitle)}</h2>${historyLines(report)
    .map((line) => `<p>${e(line)}</p>`)
    .join('')}
<div class="disclaimer">${electronic ? `<p>${e(p.scope)}</p>` : ''}<p>${e(electronic ? p.disclaimer : p.disclaimerNoScanner)}</p></div>
<p class="footer">${e(report.resultId ? p.footer(report.resultId) : `RaioX Motor · ${report.ruleVersion}`)}</p>
</body></html>`;
}
