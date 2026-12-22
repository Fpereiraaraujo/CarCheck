/**
 * Roda a campanha do carro virtual e imprime o resumo.
 *   npm run campaign -- 1 2000 saida.json
 */
import { writeFileSync } from 'node:fs';

import { CHAOS_KINDS, runCampaignSeed, type CampaignRun } from '../src';

const args = process.argv.slice(2).filter((a) => a !== '--');
const from = Number(args[0] ?? 1);
const count = Number(args[1] ?? 1000);
const runs: CampaignRun[] = [];
for (let seed = from; seed < from + count; seed++) runs.push(await runCampaignSeed(seed));

const table: Record<string, Record<string, number>> = {};
for (const kind of CHAOS_KINDS) {
  const mine = runs.filter((r) => r.kind === kind);
  const row: Record<string, number> = {
    runs: mine.length,
    bad: mine.filter((r) => r.violations.length > 0).length,
  };
  for (const v of mine.flatMap((r) => r.violations)) row[v.id] = (row[v.id] ?? 0) + 1;
  table[kind] = row;
}
console.log(JSON.stringify(table, null, 1));
const seen = new Set<string>();
for (const r of runs)
  for (const v of r.violations) {
    const key = `${r.kind}/${v.id}`;
    if (seen.has(key)) continue;
    seen.add(key);
    console.log(`semente ${r.seed} ${key}: ${v.detail}`);
  }
if (args[2]) writeFileSync(args[2], JSON.stringify(runs));
