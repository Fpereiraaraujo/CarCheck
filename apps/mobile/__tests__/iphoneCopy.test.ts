type Copy = typeof import('@/copy/pt-BR').copy;

/** Todos os textos fixos (os que são função dependem de valores e não citam o sistema). */
function texts(value: unknown): string[] {
  if (typeof value === 'string') return [value];
  if (value && typeof value === 'object') return Object.values(value).flatMap(texts);
  return [];
}

function copyFor(os: 'android' | 'ios'): Copy {
  let copy: Copy | undefined;
  jest.isolateModules(() => {
    jest.doMock('react-native', () => ({ Platform: { OS: os } }));
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    copy = (require('@/copy/pt-BR') as { copy: Copy }).copy;
  });
  return copy!;
}

it('nenhum texto do iPhone fala do Android, nem o contrário', () => {
  const iphone = texts(copyFor('ios'));
  const android = texts(copyFor('android'));
  expect(iphone.length).toBeGreaterThan(500);
  expect(iphone.filter((t) => /android|backup automático do google/i.test(t))).toEqual([]);
  expect(android.filter((t) => /iphone|icloud/i.test(t))).toEqual([]);
});
