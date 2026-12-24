# Relatório — diagnóstico expandido, etapa 1

Data: 2026-12-22 · Base: a578063 · Autor: ChatGPT

1. **Objetivo:** ampliar a cobertura do catálogo OBD2 e estabelecer compatibilidade observada por veículo sem liberar comandos não revisados.
2. **Funcionalidades:** 17 decodificadores SAE; mapa de suporte já recebido; tela Diagnóstico expandido; registro local de marca/modelo/ano/motor/protocolo indicado por sessão real confirmada; cenário de laboratório; consultas selecionadas e protegidas em simulação; acesso a resultados já existentes de autotestes.
3. **Arquivos criados:** módulos expandedCatalog/expandedRead no núcleo, ExpandedScreen/compatibility e rota no app, testes de núcleo, integração do simulador e persistência, ADR 0101, este relatório.
4. **Arquivos modificados:** tipos, sessão, política, fila e SessionGuard; emulador e cenário; serviço, preferências, formatação, copy, navegação do Ao vivo, CI.
5. **Decisões:** ADR 0101 proposta para revisão; ADRs 0004, 0005, 0013 e 0024 preservadas. A allowlist operacional não muda. A fila bloqueia os comandos de laboratório em REAL e REPLAY, inclusive objetos cunhados. Nunca usar histórico para autorizar leitura.
6. **Dependências adicionadas:** nenhuma.
7. **Comandos executados:** Prettier nos arquivos alterados, TypeScript do núcleo (somente src), git diff --check. CI preparado para npm ci, format:check, check:expo-versions, lint, typecheck, test e campanha.
8. **Testes:** vetores dos 17 PIDs, mensagens truncadas ou divergentes, mapa não obtido, comando falsificado, bloqueio de origem real/replay; integração virtual parado/andando e suporte ausente; isolamento da persistência por carro e origem.
9. **Resultados locais (23/12/2026):** 218/218 testes do núcleo (inclusive as regras de arquitetura, cobertura de decoder 94,11%, elm327 92,56% e policy 97,91%); 255/255 testes do simulador; campanha determinística de 1.000 carros virtuais, sem violações detectadas; ensaio dos 17 PIDs e bloqueios de movimento/suporte; 4/4 testes Jest de compatibilidade local. Executados em cópia de validação com dependências já disponíveis. CI integral e verificação Android continuam pendentes; não declarar APK aprovado.
10. **Evidências visuais:** pendentes, sem teste em dispositivo.
11. **Limitações:** leituras dos 17 PIDs somente no laboratório SIMULATED. No carro real, apenas mapa de suporte preexistente. Não há matriz OEM homologada nem novas consultas de câmbio, TPMS, diesel avançado ou BMS. Modo 06 informa autotestes, não contador ao vivo.
12. **Riscos:** P0 se a trava de origem for contornada; P1 se suporte declarado for interpretado como leitura comprovada. Travas no serviço, sessão e fila; UI distingue as evidências. Revisão independente obrigatória antes de qualquer ativação.
13. **Pendências:** revisão independente da ADR/política, CI integral, validação estacionada por protocolo/veículo e expansão por fabricante com fonte documentada. A campanha local já foi executada; ausência de violações simuladas não prova segurança em veículo físico.
14. **Possíveis débitos:** catálogo OEM e coleta de evidências por geração/módulo; UX de grupos e cobertura de UI em dispositivo; parâmetros multivalorados secundários; mapa SAE acima de 0x60.
15. **Instruções:** abrir Ao vivo > Diagnóstico expandido. Connect real para visualizar mapas; confirmar carro selecionado para registrar. Em ambiente de desenvolvimento escolher cenário Laboratório OBD2 expandido para testar um sensor por vez, em repouso.
16. **Referência:** branch local de diagnóstico expandido derivada de a578063. Publicação e PR de revisão pendentes de autorização do proprietário.
17. **Critérios atendidos na implementação:** origem preservada, nenhuma nova escrita real, mapas conhecidos/desconhecidos, decodificadores fechados e perfil histórico local.
18. **Critérios ainda não atendidos:** homologação de leituras reais e OEM, revisão independente, verificação em veículo real, aprovação final dos testes integrais e validação visual.
