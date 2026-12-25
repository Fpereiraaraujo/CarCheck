# Site de vendas do RaioX Motor

A abertura mostra o carro metade lataria, metade raio-x, cortado pela linha da logo, que segue o mouse e a rolagem (`src/components/Hero.tsx`). Depois, o scanner em 3D abre, encaixa e acorda o carro 3D do app (`packages/car-xray`) conforme a rolagem. Depois vêm a comparação com o scanner genérico, telas, planos, laudo, compra por Pix e dúvidas.

## Rodar

```bash
npm ci
npm run dev -w @carcheck/site     # http://localhost:3000
npm run build -w @carcheck/site   # versão de produção
```

## O que mudar e onde

- **Preços, frete, prazo, CNPJ, contato e homologação do scanner:** `src/lib/store.ts`.
- **Textos, planos e dúvidas:** `src/app/page.tsx`. **Capítulos do carro 3D:** `src/components/CarStory.tsx`.
- **Scanner em 3D:** `src/lib/scanner3d.ts`. É uma representação, não o projeto do aparelho. `public/scanner.webp` aparece enquanto o 3D carrega ou sem WebGL.
- **Carro da abertura:** `public/carro-lataria.webp` e `public/carro-raiox.webp`, o mesmo recorte do modelo 3D do projeto. Saem da receita de `apps/mobile/scripts/home-images`, com `__yaw` 0,97, `__pitch` 0,1 e pintura `0xb4bbd2`, em 2600 × 1500.
- **Cores:** `src/app/globals.css`. Marinho por padrão, como o app. A classe `light` troca para o branco, usado só no lado da lataria na abertura e no formulário de compra. O coral fica só na linha da logo.
- **Privacidade:** `/privacidade` mostra `docs/loja/politica-de-privacidade.html`, o mesmo texto do app. Não reescreva no site.
- **Comparação com o genérico:** `COMPARE` em `src/app/page.tsx`. Só entra o que o app já faz.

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

## Vercel

Projeto com a pasta raiz `apps/site`. O `vercel.json` instala só o que o site usa. Variáveis: `STRIPE_SECRET_KEY` (sem ela, a compra é demonstração) e `SITE_URL` quando houver domínio próprio. O site só aparece no Google com as vendas abertas.

## Dependências

- `next`: site e a rota de pagamento no mesmo projeto. `tailwindcss`: estilo. As duas já estavam previstas no plano para a web.
- `three`: scanner em 3D, na mesma versão do `packages/car-xray`.
- `stripe`: biblioteca oficial, só no servidor.
- CEP: `viacep.com.br`, direto do navegador. Se falhar, a pessoa digita o endereço.

## Falta antes de vender

- Testar o Pix no ambiente de teste da Stripe com uma chave de verdade.
- Preencher `store.ts` e trocar o scanner ilustrativo pelo aparelho vendido.
- Link do app para baixar.
- Assinatura da RaioX AI: depende do servidor da IA publicado e de conta de usuário.
