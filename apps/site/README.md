# Site de vendas do RaioX Motor

A abertura (`src/components/Hero.tsx`) é uma cena só: a linha da logo corta o carro entre lataria e raio-x, atravessa ele com a rolagem, a câmera entra no motor e a linha volta trocando o código P0301 por "O cilindro 1 está falhando". Depois, o scanner em 3D abre, encaixa e acorda o carro do app (`CarStory.tsx`), o celular troca de tela com a mesma linha (`AppTour.tsx`), e vêm a comparação, o laudo, os planos, a compra por Pix e as dúvidas.

## Rodar

```bash
npm ci
npm run dev -w @carcheck/site     # http://localhost:3000
npm run build -w @carcheck/site   # versão de produção
```

## O que mudar e onde

- **Preços, frete, prazo, CNPJ, contato e homologação do scanner:** `src/lib/store.ts`.
- **Textos, planos e dúvidas:** `src/app/page.tsx`. **Capítulos do carro 3D:** `src/components/CarStory.tsx`.
- **Raio-x da abertura:** `src/lib/dive3d.ts` desenha ao vivo o mesmo modelo do app com material de radiografia. Sem WebGL, as fotos `carro-raiox` e `motor-raiox` fazem o mesmo caminho; são capturas dessa cena, em 2400 × 1350 e, com `-alto`, em 1080 × 1920.
- **Lataria e fotos do produto:** `fotos/estudio.py`, no Blender, com os modelos do comercial. A câmera da lataria é a mesma do raio-x; se uma mudar, mude a outra.
- **Scanner em 3D:** `src/lib/scanner3d.ts`, com as medidas do scanner do comercial. É uma representação, não o projeto do aparelho. `public/scanner.webp` aparece enquanto o 3D carrega ou sem WebGL.
- **Telas do app e laudo:** capturas reais com dados simulados. O laudo sai de `buildPurchaseHtml`, do app.
- **Cores:** `src/app/globals.css`. Marinho da marca sobre um marinho mais escuro. A classe `light` troca para o branco, usado só no formulário de compra. O coral fica só na linha da logo; o âmbar, só na falha.
- **Privacidade:** `/privacidade` mostra `docs/loja/politica-de-privacidade.html`, o mesmo texto do app. Não reescreva no site.
- **Comparação com o genérico:** `COMPARE` em `src/app/page.tsx`. Só entra o que o app já faz.

## Pagamento

`POST /api/pedido` confere o pedido, calcula o valor no servidor e cria o Pix na Stripe. O QR Code aparece na própria página, que pergunta à Stripe até o pagamento cair. Não há banco de dados: endereço, telefone e quantidade ficam no pagamento, no painel da Stripe.

O modo depende de `STRIPE_SECRET_KEY` (veja `.env.example`) e é fixado no build. Trocou a chave, gere o build de novo.

| Chave                    | Modo            | O que acontece                                            |
| ------------------------ | --------------- | --------------------------------------------------------- |
| nenhuma                  | Demonstração    | Nada é cobrado nem enviado                                |
| nenhuma, na Vercel no ar | Vendas fechadas | No lugar do formulário, convite para seguir no Instagram  |
| `sk_test_`               | Teste           | Usa o ambiente de teste da Stripe. CPF de teste: só zeros |
| `sk_live_`, dados vazios | Vendas fechadas | O mesmo convite, enquanto faltar algo em `store.ts`       |
| `sk_live_`, dados cheios | Real            | Cobra de verdade                                          |

Prefira uma chave restrita (`rk_`) com permissão só para PaymentIntents. O Pix precisa estar ativado em Configurações › Formas de pagamento, no painel da Stripe.

## Vercel

Projeto com a pasta raiz `apps/site`. O `vercel.json` instala só o que o site usa. Variáveis: `STRIPE_SECRET_KEY` (sem ela, as vendas aparecem como "em breve") e `SITE_URL` quando houver domínio próprio. O site só aparece no Google com as vendas abertas.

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
