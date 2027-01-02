# ADR 0034 — Histórico do carro, para aprender o normal dele

**Status:** Pedida pelo Fernando em 02/01/2027 ("pode sim"). Aguarda revisão independente. Entra numa atualização, depois da primeira publicação.

## Contexto

A ideia é avisar quando um carro começa a se comportar diferente do que é normal nele, e mostrar o prejuízo em reais quando o consumo piora. Isso exige semanas de dados do mesmo carro. O diário (ADR 0017) guarda só totais de cada viagem: não dá para separar trânsito de defeito, nem motor frio de motor quente.

## Decisão

1. **Nenhum comando novo e nenhuma leitura a mais.** O histórico aproveita as rodadas que o diário e o monitoramento já fazem (ADRs 0016, 0019 e 0028) e as do Ao vivo quando está aberto. A allowlist e o `CommandGuard.kt` não mudam.
2. **Um resumo por viagem**, separado por condição: marcha lenta, velocidade constante por faixa e o resto, com motor frio ou quente. Cada condição guarda tempo, distância, combustível estimado e, por leitura, quantidade, média, desvio, mínimo e máximo. As leituras uma a uma não são guardadas.
3. **Só dado de scanner real.** Simulação e pré-compra não entram no normal de nenhum carro.
4. **Só no celular**, numa tabela própria do banco local, até 1.000 viagens por carro. Nada vai ao servidor nem à IA. Sem localização. Entra na cópia de segurança. Apagar a viagem ou o carro apaga o resumo.
5. **Formato separado do cálculo.** `packages/car-history` tem o contrato. O cálculo que compara (em desenvolvimento pelo Codex) é uma função pura no mesmo pacote, sem tela, banco ou scanner.
6. O relatório devolve códigos e números, com outras explicações possíveis. Sem nota de saúde e sem dizer que o carro está bom ou seguro.

## Alternativas

- **Guardar todas as leituras:** rejeitado. Ocupa muito mais espaço, e a comparação usa resumos de qualquer jeito.
- **Só aumentar o diário:** rejeitado. Ele é uma lista única regravada a cada viagem; o histórico precisa de muito mais viagens.

## Limites

- O app não sabe se o ar-condicionado estava ligado, nem a mistura real no tanque de um flex.
- O carro considerado é o que está em uso na Garagem. Com o scanner em outro carro, a viagem entra no carro errado, como já acontece no diário.
- Temperatura e tensão só são lidas com o monitoramento ligado (padrão) ou com o Ao vivo aberto.
- Falta observar numa viagem real.
