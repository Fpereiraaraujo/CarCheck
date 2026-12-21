import { CommandPolicy } from '@carcheck/obd-core';

// O Kotlin só compila no build nativo do PC. Esta checagem estática impede que volte uma
// chamada que exige BLUETOOTH_SCAN sem a verificação (parecer M2–M4, P2; ADR 0008).
// eslint-disable-next-line @typescript-eslint/no-require-imports
const fs = require('fs') as { readFileSync(path: string, encoding: 'utf8'): string };
const testPath = expect.getState().testPath ?? '';
const source = fs.readFileSync(
  testPath.replace(
    /__tests__[\\/]obd[\\/]classic[\\/][^\\/]+$/,
    'modules/classic-serial/android/src/main/java/expo/modules/classicserial/ClassicSerialModule.kt',
  ),
  'utf8',
);

/** Corpo da função Kotlin `name` (do `{` até a chave que fecha). */
function body(name: string): string {
  const start = source.indexOf(`private fun ${name}(`);
  if (start < 0) return '';
  const open = source.indexOf('{', start);
  let depth = 0;
  for (let i = open; i < source.length; i++) {
    if (source[i] === '{') depth++;
    if (source[i] === '}' && --depth === 0) return source.slice(open, i + 1);
  }
  return '';
}

describe('módulo Bluetooth clássico: permissões', () => {
  it('piloto experimental aceita somente as linhas exatas da allowlist TypeScript', () => {
    const list = source.match(/experimentalReadLines = setOf\(([^)]*)\)/)?.[1] ?? '';
    const nativeLines = [...list.matchAll(/"([A-Z0-9]+)"/g)].map((match) => match[1]);
    expect(nativeLines.sort()).toEqual([...CommandPolicy.allowedTexts()].sort());
    expect(source).toMatch(/line !in experimentalReadLines/);
    expect(source.match(/!BuildConfig\.CERATO_EXPERIMENTAL/g)).toHaveLength(2);
    expect(nativeLines).not.toContain('04');
  });
  it('P0: a ponte nativa bloqueia abertura e escrita diretamente', () => {
    expect(body('requireValidatedPhysicalAdapter')).toContain('throw SafetyBlockedException()');
    expect(source).toMatch(
      /AsyncFunction\("connect"\)\s*\{[^}]*requireValidatedPhysicalAdapter\(\)/,
    );
    expect(source).toMatch(/AsyncFunction\("write"\)\s*\{[^}]*requireValidatedPhysicalAdapter\(\)/);
  });
  it('cancelDiscovery só dentro do guarda que confere BLUETOOTH_SCAN', () => {
    const guard = body('cancelDiscoveryIfAllowed');
    expect(guard).toContain('BLUETOOTH_SCAN');
    expect(guard).toContain('SecurityException');
    const calls = source.split('cancelDiscovery()').length - 1;
    const guarded = guard.split('cancelDiscovery()').length - 1;
    expect(guarded).toBe(1);
    expect(calls).toBe(guarded + 1); // a outra ocorrência é o comentário do guarda
  });

  it('não inicia descoberta (só aparelhos pareados)', () => {
    expect(source).not.toContain('startDiscovery');
  });
});
