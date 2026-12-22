# Som do motor: origem das gravações

As duas gravações são CC0 1.0 (domínio público): permitem uso comercial, sem exigir crédito. As páginas foram conferidas em 22/12/2026.

| Gravação                                          | Autor            | Página                                                       | Uso                        |
| ------------------------------------------------- | ---------------- | ------------------------------------------------------------ | -------------------------- |
| Car Starting and Accelerating                     | jackthemurray    | https://freesound.org/people/jackthemurray/sounds/433584     | Escapamento, parte grave   |
| Honda Engine Start and Rev.wav (Honda Civic 2012) | thepodcastdoctor | https://freesound.org/people/thepodcastdoctor/sounds/487553/ | Motor, parte média e aguda |

`web/engineLoops.generated.ts` guarda seis trechos (800 a 4.100 rpm) em MP3 mono de 64 kbps, feitos assim:

1. a rotação foi medida pela frequência das queimas em cada instante da gravação;
2. ciclos completos com rotação próxima foram emendados até cerca de 3,5 s, começando sempre em uma queima;
3. abaixo de 1.400 rpm, que não existe nas gravações, cada queima foi afastada da seguinte sem mudar o timbre;
4. o cilindro falhando e os três cilindros são feitos no app, sobre os mesmos trechos.
