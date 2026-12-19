# ADR 0014 — Catálogo de veículos e cadastro em passos

**Status:** Aceita (19/12/2026). Fonte escolhida pelo Fernando em card: tabelas do Inmetro (PBE Veicular). A Tabela FIPE foi descartada porque o site oficial diz que não oferece API nem download e reserva todos os direitos.

## Contexto

O cadastro do carro era só digitado (marca, modelo, ano, motor). O Fernando pediu um primeiro acesso que leve a pessoa a escolher marca, modelo, ano-modelo e versão em listas pesquisáveis, sem digitar, com base abrangente e autorizada de carros vendidos no Brasil, guardada no celular e atualizável, e com cadastro manual quando o carro não estiver na lista. Regras: não inventar especificação, versão ou compatibilidade OBD2; sem conta; preservar o scanner.

## Decisão

1. **Pacote de catálogo** (`src/catalog/catalog.ts`): JSON versionado `{ schema, id, version, sources[], makes[ models[ years[ versions[] ] ] ] }`. Cada versão traz nome, motor, câmbio, combustível e o código de câmbio da fonte (`gearbox`), todos **opcionais**: o que a fonte não diz fica `null` e o app mostra "Não informado pela fonte". O catálogo **não** tem campo de compatibilidade OBD2.
2. **Leitura defensiva:** `parseCatalogPack` descarta item sem id/nome, id repetido, ano fora de 1900–2200, ano sem versão e valor de câmbio/combustível fora da lista. Pacote de outro `schema` é recusado inteiro.
3. **No celular** (`src/catalog/store.ts`): um pacote embutido (`assets/catalog/catalog.json`) e, opcionalmente, um pacote instalado depois (preferência `catalog.pack`). Vale o de `version` maior. `installCatalogPack` só aceita pacote válido, com veículos e mais novo. Não há download automático nem servidor (nada pago); a entrega de pacotes novos por rede fica para quando houver backend.
4. **Fonte atual:** tabelas anuais do PBE Veicular (2009–2026), PDFs públicos do Inmetro em gov.br. Pipeline reprodutível em `apps/mobile/scripts/catalog/`:
   - `pbe_extract.py` (Python + pdfplumber, só no computador de quem gera o pacote) lê as tabelas e grava `data/pbe-veicular.csv` com as colunas como estão no PDF (o CSV fica no repositório para auditoria).
   - `build_pack.py` monta o pacote: une grafias da mesma marca (lista `ALIASES`, ex.: VW → VOLKSWAGEN), usa a grafia de modelo do ano mais recente, mapeia câmbio M/A/CVT para os tipos do app (automatizado, dupla embreagem e DHT ficam `null`, com o código da tabela em `gearbox`) e combustível pela legenda **de cada ano** (a letra E é etanol até 2019 e elétrico depois; nesses anos fica `null`).
   - Ids estáveis derivados do texto, para um carro salvo continuar achando sua versão no próximo pacote.
5. **Ano:** é o da tabela anual do PBE em que a versão aparece; a tela diz isso. Limitação: carros fora do programa de etiquetagem, e os anos antigos (2009–2012 têm poucas marcas), não estão no catálogo: vão pelo cadastro manual.
6. **Licença:** o conteúdo do gov.br está sob CC BY-ND 3.0. Usamos só fatos (marca, modelo, versão, motor, câmbio, combustível), não reproduzimos as tabelas, e citamos a fonte e a data da coleta no app (conferência do cadastro e Ajuda).
7. **Logotipos:** marcas registradas. Só entram com autorização escrita da fabricante, em `src/catalog/brandLogos.ts` (hoje vazio). Sem logotipo, o app mostra as iniciais da marca num selo roxo. O app nunca baixa logotipo da internet.
8. **Cadastro em passos** (`src/features/vehicleSetup/`): boas-vindas (só no primeiro acesso) → marca → modelo → ano → versão → conferência, com barra de progresso, busca sem acento em cada lista e "Não encontrei meu carro" em todos os passos (leva o que já foi escolhido para o formulário manual). Sem catálogo, abre direto no manual.
9. **Primeiro acesso:** o Início manda para `/boas-vindas` só se as boas-vindas nunca foram vistas **e** não há carro. "Agora não" marca como visto. Depois, o app abre no último carro usado (`garage.activeId`, já persistido).
10. **Vários carros:** `Vehicle` ganha `version` e `catalog` (referência ao item do catálogo), ambos opcionais e omitidos quando vazios, então carros já salvos continuam válidos sem migração. Trocar de carro (`CarSwitcher`) fica em Meu carro e na Garagem; Diagnóstico, Ao vivo e Mecânico IA mostram o carro em uso (`ActiveCarChip`). Editar pelo catálogo ou à mão mantém id e quilometragem; vínculo e versão antigos saem se o novo cadastro não os tiver.
11. **Verificações por carro:** a preferência `checks.car` guarda qual carro estava em uso em cada verificação (sem mudar o formato do histórico). Início, Garagem e Diagnóstico mostram a última verificação **do carro em uso**; verificações antigas, sem marcação, aparecem para qualquer carro. O Histórico mostra todas, com o nome do carro quando há mais de um.

## O que não muda

- Nenhum comando novo ao scanner; allowlist (ADR 0004) intacta. O catálogo não decide nada sobre OBD2.
- Nenhum dado pessoal novo: continua sem placa, chassi, VIN ou nome. Sem conta.

## Alternativas

- **Tabela FIPE:** cobertura maior, mas a FIPE diz que não oferece download nem API e reserva os direitos. Rejeitada sem licença.
- **Base licenciada paga:** fica possível no mesmo formato de pacote; exige aprovação de custo.
- **Baixar logotipos de sites de terceiros:** rejeitado (marca registrada).

## Como atualizar o catálogo

1. Baixar os PDFs novos da página do PBE Veicular para uma pasta.
2. `python3 -I apps/mobile/scripts/catalog/pbe_extract.py <pasta> apps/mobile/scripts/catalog/data/pbe-veicular.csv`
3. `python3 -I apps/mobile/scripts/catalog/build_pack.py apps/mobile/scripts/catalog/data/pbe-veicular.csv apps/mobile/assets/catalog/catalog.json <AAAAMMDDNN> <AAAA-MM-DD>` com versão maior que a atual.
4. Conferir algumas linhas contra o PDF e rodar `npm run check`.
