/**
 * Pacote SÓ PARA TESTES. Nomes e especificações aqui não vêm de fonte nenhuma e não servem como
 * dado real: o app nunca embute este arquivo.
 */
export const testPack = {
  schema: 1,
  id: 'test-pack',
  version: 2026121901,
  sources: [
    {
      name: 'Pacote de teste',
      url: 'https://example.invalid',
      license: 'teste',
      retrievedAt: '2026-12-19',
    },
  ],
  makes: [
    {
      id: 'kia',
      name: 'Kia',
      logo: null,
      models: [
        {
          id: 'kia-cerato',
          name: 'Cerato',
          years: [
            {
              year: 2011,
              versions: [
                {
                  id: 'v-cerato-a',
                  name: 'Versão A',
                  engine: '1.6',
                  transmission: 'AUTOMATIC',
                  fuel: null,
                },
                {
                  id: 'v-cerato-b',
                  name: 'Versão B',
                  engine: null,
                  transmission: null,
                  fuel: null,
                },
              ],
            },
            { year: 2012, versions: [{ id: 'v-cerato-c', name: 'Versão C' }] },
          ],
        },
        {
          id: 'kia-soul',
          name: 'Soul',
          years: [{ year: 2011, versions: [{ id: 'v-soul', name: 'Única' }] }],
        },
      ],
    },
    {
      id: 'citroen',
      name: 'Citroën',
      logo: 'nao-autorizado',
      models: [
        {
          id: 'c3',
          name: 'C3',
          years: [{ year: 2015, versions: [{ id: 'v-c3', name: 'Tendance' }] }],
        },
      ],
    },
  ],
};
