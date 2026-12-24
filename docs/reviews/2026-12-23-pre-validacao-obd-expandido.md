# Relatório técnico - Pré-validação OBD expandido (ADR 0030)

Data: 2026-12-23 · Autor: ChatGPT (implementação e verificação técnica próprias; não constitui revisão independente).

1. **Objetivo:** preparar a homologação dos 17 PIDs de leitura padronizada sem liberar nenhum comando adicional no transporte REAL/REPLAY.
2. **Funcionalidades:** pré-requisitos separados da evidência genérica, restrição conservadora a uma central CAN identificável e velocidade anunciada, verificação do mesmo respondente antes/depois do ensaio, UX de candidatos e bloqueios.
3. **Arquivos criados:** `expandedPilot.ts`, ADR 0030 e testes da tela.
4. **Arquivos modificados:** catálogo, sessão, leitura expandida, tipo de capacidades, interface e testes de core/sim.
5. **Decisão:** [ADR 0030](../adr/0030-pre-validacao-leituras-expandidas.md). Nenhuma alteração da allowlist, serviços de escrita/limpeza ou cabeçalhos.
6. **Dependências:** nenhuma nova.
7. **Comandos:** `npm run test --workspace @carcheck/obd-core`, `npm run test --workspace @carcheck/obd-sim`, `npm run campaign --workspace @carcheck/obd-sim -- 1 1000`, `tsc --noEmit` nos três workspaces relevantes.
8. **Testes:** 221 core, 258 simulador; campanha de 1.000 seeds. Cobertura específica inclui mapas contraditórios, ausência de cabeçalhos, múltiplas centrais, troca de central, movimento antes e depois e recusa de todos os candidatos em REAL/REPLAY.
9. **Resultados:** 479 testes automatizados aprovados, 1.000 seeds sem violações detectadas; TypeScript de core, sim e mobile aprovado. Seis testes de interface/persistência aprovados após corrigir a comparação de texto composto; lint dos arquivos alterados e build Android release também aprovados. A cópia Windows de validação exigiu mapeamento local do Jest para os pacotes do monorepo. O check integral do monorepo segue bloqueado pelas dependências locais ausentes do site (Next.js, Stripe); CI do upstream 0990eb5 aprovado. Isso não equivale a CI desta alteração.
10. **Evidência visual:** tela de diagnóstico expandido informa a pré-validação quando conectada; sem confirmação física das leituras. O telefone recebeu um APK mais recente de outro trabalho em 24/12; este build anterior não deve sobrescrevê-lo.
11. **Limitações:** nenhuma leitura real dos novos PIDs, nenhum perfil OEM validado; o piloto exclui múltiplas ECUs, cabeçalhos indisponíveis, linha K e protocolos não identificados. Zero km/h não garante imobilização real.
12. **Riscos:** ELM327/clones podem informar incorretamente protocolo e dados; reconhecimento de resposta não certifica sensor. Interromper em comportamento inesperado.
13. **Pendências P1:** revisão independente, autorização explícita de ativação real, comparação com scanner de referência e teste físico imobilizado. Até lá, manter os bloqueios no ponto de envio.
14. **Dívida técnica:** homologação progressiva da frota e validação OEM por ECU/versão.
15. **Execução:** Ao vivo > Diagnóstico expandido; conectar scanner apenas conforme as regras de segurança do projeto. A pré-validação usa mapas existentes, não dispara novas consultas.
16. **Referência:** alterações da ADR 0030 na branch `codex/raiox-diagnostico-expandido`.
17. **Aceite atendido:** evidência sem promover suposições a suporte confirmado, isolação de transporte e verificação simulada.
18. **Aceite não atendido:** validação física, revisão independente, ativação REAL, check integral/CI da branch de trabalho.
