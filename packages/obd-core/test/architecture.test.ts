import { fileURLToPath } from 'node:url';

import { ESLint } from 'eslint';
import { describe, expect, it } from 'vitest';

const repoRoot = fileURLToPath(new URL('../../../', import.meta.url));
const fakeCoreFile = fileURLToPath(new URL('../src/__lint_probe__.ts', import.meta.url));

async function lint(code: string) {
  const eslint = new ESLint({ cwd: repoRoot });
  const [result] = await eslint.lintText(code, { filePath: fakeCoreFile });
  return result?.messages.map((m) => m.ruleId) ?? [];
}

describe('regras de arquitetura do obd-core (ADR 0003)', () => {
  it.each(['react', 'react-native', 'expo', 'expo-router', '@expo/vector-icons'])(
    'proíbe importar %s',
    async (pkg) => {
      const rules = await lint(`import x from '${pkg}';\nexport default x;\n`);
      expect(rules).toContain('no-restricted-imports');
    },
  );

  it('proíbe any explícito', async () => {
    const rules = await lint('export const x: any = 1;\n');
    expect(rules).toContain('@typescript-eslint/no-explicit-any');
  });

  it('aceita código TypeScript puro', async () => {
    const rules = await lint('export const x = 1;\n');
    expect(rules).toEqual([]);
  });
});
