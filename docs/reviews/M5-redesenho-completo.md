# Relatório: redesenho completo do app a partir dos concorrentes

Data: 2026-12-24 · Base: `a33d1ed` (versão instalada no S24) · Autor: Claude

## 1. Objetivo da etapa

Pedido do Fernando em 24/12/2026, 18:41: juntar o melhor dos concorrentes num app bonito, moderno e o mais completo possível, com leitura e diagnóstico, mantendo os diferenciais (IA, FIPE, laudo) e sem funções boas escondidas. Ele deu liberdade para mudar layout, desenho e funções.

## 2. O que os concorrentes têm e o que mudou aqui

| Função                             | Quem tem                     | RaioX Motor antes            | Agora                                                               |
| ---------------------------------- | ---------------------------- | ---------------------------- | ------------------------------------------------------------------- |
| Situação por sistema no Início     | FIXD, Infocar, OBDeleven     | Só depois de rolar           | 4 sistemas com valor e estado, logo abaixo do carro                 |
| Resposta "posso rodar?"            | FIXD (gravidade)             | Não tinha                    | Primeiro cartão do Diagnóstico, só com o que foi lido               |
| Causas comuns de cada falha        | FIXD, BlueDriver, Carly      | Dentro do detalhe            | No próprio resultado, em lista, sem percentual inventado            |
| O que dizer na oficina             | FIXD, BlueDriver (relatório) | Não tinha                    | Texto pronto e botão "Enviar para o mecânico"                       |
| Onde fica a peça em 3D             | Nenhum dos 8                 | Em outra tela                | Botão "Ver no carro" em cada falha                                  |
| Painel ao vivo com velocidade      | Car Scanner, OBD Fusion      | Giro grande, velocidade fora | Velocidade e giro juntos, 6 indicadores, faixa de referência        |
| HUD, 0 a 100, viagens, consumo     | Car Scanner, Infocar         | Em Recursos                  | No Início e no Ao vivo                                              |
| Compra de usado                    | Carly                        | Um atalho                    | Destaque no Início, com as 4 etapas: vistoria, scanner, FIPE, laudo |
| Tabela FIPE                        | Nenhum dos 8                 | Um atalho                    | Início, Comprar usado e "Quanto vale o meu carro" em Meu carro      |
| IA                                 | FIXD, Carista                | Aba                          | Aba, Início e resultado, com perguntas prontas                      |
| Manutenção, gastos e documentos    | FIXD, Infocar (parte)        | Lista de atalhos             | Blocos em Meu carro que já mostram o estado de cada um              |
| Programação e codificação do carro | Carly, OBDeleven, Carista    | Não tem                      | Fora de propósito: o app é somente leitura                          |
| Nota de saúde 0 a 100              | Alguns                       | Não tem                      | Fora de propósito: não há método validado                           |

**Alguém pagaria?** Nos concorrentes, a leitura simples de código é gratuita. O que se cobra é saber o que consertar, avaliar um usado, ler todos os módulos e programar funções. O app tem os dois primeiros, e o laudo de compra com FIPE, em português, é a parte mais difícil de achar pronta em outro lugar. É uma conclusão a partir dos preços publicados, não de teste com clientes.

## 3. Arquivos criados

- `features/result`: `SystemTiles`, `driveAdvice`, `workshopText`, `ResultCards`
- `features/home/Highlights`, `features/purchase/ReportSteps`, `features/ai/QuestionList`
- `features/live/LiveTile`, `features/live/SpeedCluster`, `features/garage/NowTile`, `features/garage/carNowText`, `vehicle/useCarNow`
- Testes: `driveAdvice`, `driveAdviceCard`, `carNow`, `liveTile` e `speedCluster`

## 4. Arquivos modificados

Telas Início, Diagnóstico, Falha, Histórico (detalhe), Ao vivo, Meu carro, Comprar usado, Tabela FIPE e RaioX AI; grade de atalhos; textos em `copy/pt-BR.ts`. Testes de navegação, Início e luzes do painel ajustados à nova posição das informações.

## 5. Decisões

- **Nenhum comando novo ao carro.** Allowlist, `CommandGuard.kt`, travas de carro parado e formato dos dados salvos não mudaram. Não foi preciso ADR.
- **A leitura expandida real (ADR 0104) não está aqui.** Ela continua aguardando a decisão do Fernando.
- **"Posso rodar?"** só diz "não" com temperatura a partir de 112 °C ou com luz de óleo, temperatura ou freio marcada pela pessoa. Com código, luz da injeção ou tensão fora da faixa, pede cuidado. Sem leitura completa, diz que não dá para saber. Nunca afirma que o carro está seguro. Só responde por uma verificação recente: no histórico, depois de apagar os códigos ou passada 1 hora, pede para verificar de novo (um "não rode" continua até a próxima verificação).
- **Gravidade por código continua fora** (ADR 0006): o catálogo ainda não foi revisado por um mecânico.
- **O Painel lê até 2 sensores a mais** que o modo padrão anterior, entre os já liberados pela ADR 0010 e só se o carro tiver.

## 6. Dependências adicionadas

Nenhuma.

## 7 a 9. Comandos, testes e resultados

As partes do `npm run check` foram executadas separadamente, com Node 24: formatação, versões do Expo, lint, tipos e testes. Todas passaram.

| Pacote             | Testes aprovados |
| ------------------ | ---------------- |
| App                | 779              |
| `obd-core`         | 241              |
| `obd-sim`          | 266              |
| `car-xray`         | 63               |
| `intelligence-api` | 19               |
| `site`             | 22               |

Numa revisão interna do código (outra sessão do Claude, não é a revisão independente) apareceram dois pontos, corrigidos com testes: a velocidade antiga podia parecer atual no Painel, e "Posso rodar?" respondia no presente no histórico. A suíte do app foi repetida inteira depois disso. A campanha do carro virtual não foi repetida porque o núcleo OBD não mudou.

## 10. Evidências visuais

Telas conferidas na versão web com dados simulados: com falha, sem falhas, tema escuro, tema claro e letra ampliada em 1,5 vez. Isso não substitui a conferência no Android.

## 11. Limitações

- Nada foi testado no carro real nem com o scanner real.
- FIPE e IA respondem só quando o celular alcança o servidor do computador.
- As causas e o texto para a oficina vêm do catálogo do app, ainda sem revisão de um mecânico.

## 12. Riscos

- P2: o Painel com 6 indicadores pode atualizar cada um um pouco mais devagar em scanners lentos. Conferir no próximo teste com o carro parado.

## 13 e 14. Pendências e débitos

- Gerar o APK, conferir no emulador e instalar no S24.
- Ideias com fonte ainda não definida: recalls, custo de conserto e histórico do veículo.

## 15 e 16. Execução e referência

`npm ci`, `npm run check`. Mudanças: `git diff a33d1ed..claude/project-thread-utjri5`.

## 17 e 18. Critérios de aceite

- Atendidos: checagem completa, textos em `pt-BR.ts`, somente leitura, origem dos dados à vista.
- Ainda não atendido: **entrega**, que depende da instalação confirmada no S24.
