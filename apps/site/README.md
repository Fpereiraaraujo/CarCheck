# Site de vendas do CarCheck

Uma página: o carro 3D do app (`packages/car-xray`) acompanha a rolagem, depois vêm telas, planos, laudo, compra por Pix e dúvidas.

## Rodar

```bash
npm ci
npm run dev -w @carcheck/site     # http://localhost:3000
npm run build -w @carcheck/site   # versão de produção
```

## O que mudar e onde

- **Preços, frete, prazo, CNPJ, contato e homologação do scanner:** `src/lib/store.ts`.
- **Textos, planos e dúvidas:** `src/app/page.tsx`. **Capítulos do carro 3D:** `src/components/CarStory.tsx`.
- **Foto do scanner:** `public/scanner.webp`. Hoje é um desenho ilustrativo.

## Pagamento

`POST /api/pedido` confere o pedido, calcula o valor no servidor e cria o Pix na Stripe. O QR Code aparece na própria página, que pergunta à Stripe até o pagamento cair. Não há banco de dados: endereço, telefone e quantidade ficam no pagamento, no painel da Stripe.

O modo depende de `STRIPE_SECRET_KEY` (veja `.env.example`) e é fixado no build. Trocou a chave, gere o build de novo.

| Chave                    | Modo            | O que acontece                                            |
| ------------------------ | --------------- | --------------------------------------------------------- |
| nenhuma                  | Demonstração    | Nada é cobrado nem enviado                                |
| `sk_test_`               | Teste           | Usa o ambiente de teste da Stripe. CPF de teste: só zeros |
| `sk_live_`, dados vazios | Vendas fechadas | O botão fica desligado enquanto faltar algo em `store.ts` |
| `sk_live_`, dados cheios | Real            | Cobra de verdade                                          |

Prefira uma chave restrita (`rk_`) com permissão só para PaymentIntents. O Pix precisa estar ativado em Configurações › Formas de pagamento, no painel da Stripe.

## Dependências

- `next`: site e a rota de pagamento no mesmo projeto. `tailwindcss`: estilo. As duas já estavam previstas no plano para a web.
- `stripe`: biblioteca oficial, só no servidor.
- CEP: `viacep.com.br`, direto do navegador. Se falhar, a pessoa digita o endereço.

## Falta antes de vender

- Testar o Pix no ambiente de teste da Stripe com uma chave de verdade.
- Preencher `store.ts` e trocar a imagem do scanner pela foto do aparelho vendido.
- Link do app para baixar.
- Assinatura da CarCheck AI: depende do servidor da IA publicado e de conta de usuário.
