// O Kotlin e o Swift só compilam no build nativo. Aqui se confere que as listas deles não se
// afastam da allowlist do núcleo (ADR 0026 e 0027).
// eslint-disable-next-line @typescript-eslint/no-require-imports
const fs = require('fs') as { readFileSync(path: string, encoding: 'utf8'): string };
const app = (expect.getState().testPath ?? '').replace(/__tests__[\\/]obd[\\/][^\\/]+$/, '');

/** Todos os textos entre aspas de um trecho. */
const quoted = (text: string, quote: string) =>
  [...text.matchAll(new RegExp(`${quote}([0-9A-Z]+)${quote}`, 'g'))].map((m) => m[1]!);

const KOTLIN =
  'modules/classic-serial/android/src/main/java/expo/modules/classicserial/CommandGuard.kt';
const SWIFT = 'modules/ble-serial/ios/CommandGuard.swift';

it.each([
  ['Android', KOTLIN, /setOf\((.*?)\n {2}\)/s],
  ['iPhone', SWIFT, /Set<String> = \[(.*?)\n {2}\]/s],
])('a allowlist nativa do %s é exatamente a mesma do núcleo', (_system, file, block) => {
  const core = fs.readFileSync(`${app}../../packages/obd-core/src/policy/commands.ts`, 'utf8');
  const blocks = [...core.matchAll(/export const ([A-Z_]+) = \{(.*?)\n\} as const/gs)];
  // 7 da allowlist operacional + o diagnóstico expandido (ADR 0104).
  expect(blocks).toHaveLength(8);
  const expanded = blocks.filter((b) => b[1] === 'EXPANDED_REQUESTS');
  expect(quoted(expanded[0]![2]!, "'")).toHaveLength(17);
  const expected = blocks.flatMap((b) => quoted(b[2]!, "'"));

  const source = fs.readFileSync(`${app}${file}`, 'utf8');
  const native = quoted(block.exec(source)?.[1] ?? '', '"');

  expect(expected.length).toBeGreaterThan(90);
  expect([...native].sort()).toEqual([...expected].sort());
});
