// O Kotlin só compila no build nativo do PC. Aqui se confere que a lista dele não se afasta da
// allowlist do núcleo (ADR 0026).
// eslint-disable-next-line @typescript-eslint/no-require-imports
const fs = require('fs') as { readFileSync(path: string, encoding: 'utf8'): string };
const app = (expect.getState().testPath ?? '').replace(/__tests__[\\/]obd[\\/][^\\/]+$/, '');

/** Todos os textos entre aspas de um trecho. */
const quoted = (text: string, quote: string) =>
  [...text.matchAll(new RegExp(`${quote}([0-9A-Z]+)${quote}`, 'g'))].map((m) => m[1]!);

it('a allowlist nativa é exatamente a mesma do núcleo', () => {
  const core = fs.readFileSync(`${app}../../packages/obd-core/src/policy/commands.ts`, 'utf8');
  const blocks = [...core.matchAll(/export const [A-Z_]+ = \{(.*?)\n\} as const/gs)];
  expect(blocks).toHaveLength(7);
  const expected = blocks.flatMap((b) => quoted(b[1]!, "'"));

  const kotlin = fs.readFileSync(
    `${app}modules/classic-serial/android/src/main/java/expo/modules/classicserial/CommandGuard.kt`,
    'utf8',
  );
  const native = quoted(/setOf\((.*?)\n {2}\)/s.exec(kotlin)?.[1] ?? '', '"');

  expect(expected.length).toBeGreaterThan(90);
  expect([...native].sort()).toEqual([...expected].sort());
});
