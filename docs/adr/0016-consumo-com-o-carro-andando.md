# ADR 0016 — Consumo (km/l) lido com o carro andando, tela sem números

**Status:** Aprovada pelo Fernando em 19/12/2026 (card "Sim, sem números na tela"). Falta a revisão independente antes do merge.

## Contexto

O Ao vivo para de ler quando o carro passa de 3 km/h (só segue lendo a velocidade para retomar ao parar). Consumo em km/l só existe com o carro andando: sem ler em movimento, o recurso não existe. O Car Scanner mostra consumo instantâneo com números na tela, o que convida a olhar o celular dirigindo.

## Decisão

1. Novo caminho `ObdSession.readTripSample`, separado do Ao vivo, que lê com o carro andando: velocidade, rotação, fluxo de ar (MAF) ou, sem ele, pressão e temperatura de admissão, e as correções de combustível. **Todos esses comandos já estão na allowlist de leitura** (ADRs 0004 e 0010); nenhum comando novo.
2. A tela "Medir consumo" não mostra número nenhum enquanto mede: só "Medindo" e o botão de encerrar. O resultado (km, litros, km/l) aparece quando a pessoa encerra. A tela fica acesa durante a medição.
3. O Ao vivo continua pausando com o carro andando. O HUD continua mostrando só a velocidade em movimento.
4. Cálculo (estimativa, e a tela diz isso): combustível = ar ÷ razão estequiométrica × (1 + correções/100). Ar vem do MAF; sem MAF, de densidade do ar (MAP, temperatura, rotação, cilindrada do cadastro, eficiência volumétrica fixa de 85%). Gasolina comum brasileira (E27): 13,2:1 e 750 g/L; etanol: 9,0:1 e 789 g/L. Carro flex: a pessoa escolhe o que está no tanque. Diesel: não suportado.
5. Intervalo sem leitura maior que 10 s não entra na conta (não inventa trecho). Rotação 0 = motor desligado, sem consumo.
6. Fica guardado só no celular (pref `trip.history`, até 20 por carro), sem localização.

## Alternativas

- **Consumo instantâneo com números (como o Car Scanner):** rejeitado por segurança.
- **Só parado:** não mede nada. Rejeitado.

## Consequências

- Precisão de ±15% sem MAF (eficiência volumétrica fixa e corte de injeção na desaceleração não aparecem). A tela chama de "estimado" e sugere comparar com uma medição de tanque cheio.
- Testes: núcleo/simulador (amostra com o carro andando só da allowlist) e app (cálculo, intervalos, histórico, tela sem números durante a medição).
