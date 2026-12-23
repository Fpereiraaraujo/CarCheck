# Relatório — Raio-X Inteligente 2.0

Data: 2026-12-22 · Commit: 5400619 · Autor: Claude · Branch: `claude/project-thread-wspivu`

1. **Objetivo da etapa.** Transformar o Raio-X em um recurso de diagnóstico: ver o carro, entender cada região, ler ao vivo, aprender e simular, sem escrever nada no carro.

2. **Funcionalidades implementadas**
   - Quatro modos separados: Diagnóstico, Ao vivo, Explorar (sem scanner) e Simulação (nove situações, faixa fixa de dados fictícios).
   - Catálogo com 8 sistemas e 61 peças, com função, sinais comuns, o que conferir e leituras ligadas.
   - Código → regiões, de muitos para muitos, só com faixas genéricas. O que não tem lugar aparece como "Não mapeado".
   - Estados verde, amarelo, vermelho e cinza, sempre com texto (regras na ADR 0023).
   - Desenho com 5 carrocerias, 3 ou 4 cilindros, turbo, sistema isolado, motor desmontado, lataria em três níveis e três qualidades.
   - Desenho simples em 2D e lista de peças com as mesmas informações.
   - Perguntas rápidas respondidas no celular e "Analisar com CarCheck AI" por peça.
   - Alerta abre a região no Raio-X. O laudo de compra ganhou o mapa dos sistemas (tela, texto e PDF) e abre o carro avaliado no Raio-X.
   - Som do motor com gravações reais em domínio público, no lugar da síntese.

3. **Arquivos criados.** `packages/car-xray/src/{systems,dtcMap,vehicle,simulation}.ts`, `packages/car-xray/web/{kit,bodies,chassis}.ts`, `apps/mobile/src/features/xray/{model,answers,settings,controls,useSimulation,XrayFlat,PartPanel,SettingsPanel}`, `apps/mobile/__tests__/xray/model.test.ts`.

4. **Arquivos modificados.** Tela do Raio-X, cena 3D e som; `intelligence/context.ts` e `AiScreen`; `AlertDetailScreen`; `PurchaseScreen`, `purchaseReport.ts` e `purchaseDocument.ts`; `sensorLog.ts` e `ObdProvider.tsx`; `apps/intelligence-api` (`server.mjs`, `provider.mjs`).

5. **Decisões arquiteturais.** [ADR 0023](../adr/0023-raio-x-em-3d.md), atualizada. A branch também traz a [ADR 0024](../adr/0024-protecao-da-sessao.md) (PR 2).

6. **Dependências adicionadas.** Nenhuma.

7. **Comandos executados.** `npm run format:check`, `check:expo-versions`, `lint`, `typecheck` e `test`, com Node 24, já com o PR 2 junto.

8. **Testes executados.** Código ↔ peças, vários códigos, não mapeado, sistema não coberto, desconectado e reconexão, leitura antiga ou inválida, isolamento da simulação, alertas de outro carro, carro de compra, carro andando, pedidos extras só da peça aberta, nenhuma chamada direta ao scanner pela tela, 20 configurações do desenho, liberação de memória, 2D, ajustes guardados, contexto da IA e limites por conta.

9. **Resultados dos testes.** App 567 de 567; `car-xray` 61 de 61; as outras duas suítes, 196 de 196 e 253 de 253; servidor da IA 4 de 4 (rodado à parte). Lint e tipos sem erro.

10. **Evidências visuais.** Conferência no S24 FE: ver a seção "Aparelho" no fim.

11. **Limitações**
    - Posições e formato são genéricos. Sem V6, V8, híbridos e elétricos.
    - Freios, airbag, suspensão e câmbio aparecem no desenho, mas a verificação do motor não os lê.
    - Preços não aparecem: não há fonte confiável por região.
    - O som foi conferido por medição do sinal, não por ouvido.

12. **Riscos.** O mapa de códigos e os textos das peças ainda não foram revisados por um mecânico (P1 antes de público geral).

13. **Pendências**
    - Pressão do combustível, sonda lambda e tempo de motor ligado exigem ADR, aprovação do Fernando e revisão, porque mudam a allowlist.
    - A IA por peça depende do servidor do piloto ligado.
    - Teste com scanner no Cerato parado.
    - Parecer do ChatGPT.

14. **Possíveis débitos técnicos.** O HTML gerado (867 KB) fica versionado; um teste acusa se estiver velho.

15. **Instruções de execução.** `npm run build -w @carcheck/car-xray` depois de mudar o desenho; no app, Início → Raio-X do carro.

16. **Diff ou referência do commit.** `git diff 50ae6c9...5400619`.

17. **Critérios de aceite atendidos.** Modos separados, simulação isolada, estados honestos, somente leitura, sessão única, IA sob demanda, alternativa em 2D, integração com alertas e compra.

18. **Critérios ainda não atendidos.** Leitura real no carro, revisão de mecânico e revisão independente.

**Custo e desempenho.** Nenhum serviço pago novo. A IA só gasta no toque, repete resposta igual pelo cache e aceita limite por conta.

## Aparelho

Galaxy S24 FE, em 22/12/2026, sem conexão com o carro. Cada medida vale para o build indicado.

| Build     | O que foi visto                                                                                                                                                                                                    |
| --------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `5400619` | 60 quadros por segundo nas qualidades Média e Alta, e 30 na Baixa.                                                                                                                                                 |
| `1e94149` | 831 quadros medidos, 4 atrasados (0,5%). Memória do app: 565 MB com o Raio-X aberto e 503 MB cinco segundos depois de sair. Som sem erro de 780 a 4260 rpm. Centralizar e os cinco botões funcionam.               |
| `9d8fa8f` | Ao desligar o som, o canal de áudio fecha em cerca de 2 segundos e volta ao religar. Etiqueta de estado alinhada no Diagnóstico. Cartão Falhas do Início sem corte. Aba Geral e fim da página da análise corretos. |

Do PR 5, no `9d8fa8f`, abriram sem texto cortado: Bateria, Gastos, Detalhes da verificação e a comparação em Comprar usado.

Não verificado no aparelho:

- leitura real com o scanner e o Ao vivo com o carro andando;
- gráfico da tendência da bateria (pede três medições em repouso do mesmo carro);
- exportação de viagens e Detalhe da gravação (não havia viagem nem gravação);
- geração do PDF e dos arquivos CSV, que não foi acionada.
