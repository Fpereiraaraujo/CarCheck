import { copy } from '@/copy/pt-BR';

/** Percorre todos os textos, chamando funções com argumentos de exemplo. */
function collectStrings(value: unknown, out: string[] = []): string[] {
  if (typeof value === 'string') out.push(value);
  else if (typeof value === 'function')
    collectStrings((value as (...a: unknown[]) => unknown)('X', 1), out);
  else if (Array.isArray(value)) value.forEach((v) => collectStrings(v, out));
  else if (value && typeof value === 'object')
    Object.values(value).forEach((v) => collectStrings(v, out));
  return out;
}

const all = collectStrings(copy);

describe('textos do app', () => {
  it('existem textos para revisar', () => {
    expect(all.length).toBeGreaterThan(100);
  });

  it.each([
    /100\s*%\s*saud/i,
    /seguro para dirigir/i,
    /pode dirigir/i,
    /tudo certo/i,
    /carro (est[aá] )?saud[aá]vel/i,
    /sem nenhum problema/i,
    /nota de sa[uú]de/i,
    /\b\d{1,3}\s*\/\s*100\b/,
  ])('nenhum texto contém %s', (pattern) => {
    expect(all.filter((s) => pattern.test(s))).toEqual([]);
  });

  it.each([/apagar (os )?c[oó]digos/i, /limpar (os )?c[oó]digos/i])(
    'ADR 0011: só a tela de apagar fala em %s',
    (pattern) => {
      const { clearCodes, ...rest } = copy;
      void clearCodes;
      expect(collectStrings(rest).filter((s) => pattern.test(s))).toEqual([]);
    },
  );

  it('ADR 0011: a tela de apagar avisa que não conserta e que a luz pode voltar', () => {
    const text = collectStrings(copy.clearCodes).join(' ');
    expect(text).toMatch(/não conserta/);
    expect(text).toMatch(/acende de novo|luz voltar/);
    expect(text).toMatch(/Nada foi apagado/);
  });

  it('não usa siglas técnicas fora dos detalhes técnicos', () => {
    const { fault, ...rest } = copy;
    void fault;
    const visible = collectStrings(rest).filter((s) => /\b(DTC|PID|ECU|ELM|CAN|MIL)\b/.test(s));
    expect(visible).toEqual([]);
  });

  it('cobre as 12 situações da seção 11, o cancelamento o build sem scanner e o bloqueio de segurança', () => {
    const entries = Object.entries(copy.problems);
    expect(entries).toHaveLength(15);
    for (const [, m] of entries) {
      expect(m.title.trim()).not.toBe('');
      expect(m.body.trim()).not.toBe('');
      expect(m.action.trim()).not.toBe('');
    }
  });

  it('o resultado sem códigos sempre avisa que não é garantia', () => {
    expect(copy.severity.NO_CODES_DETECTED.title).toMatch(/nos sistemas consultados/);
    expect(copy.severity.NO_CODES_DETECTED.summary).toMatch(/não garante/);
  });

  it('gravidade desconhecida deixa claro que ausência de resposta não é ausência de falhas', () => {
    expect(copy.severity.UNKNOWN.summary).toMatch(
      /Ausência de resposta não quer dizer ausência de falhas/,
    );
  });

  it('todo resultado tem próximos passos', () => {
    for (const steps of Object.values(copy.nextSteps)) expect(steps.length).toBeGreaterThan(0);
  });
});
