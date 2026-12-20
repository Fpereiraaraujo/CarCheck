# Roteiro histórico do primeiro teste com o scanner (Kia Cerato 2011)

> **Roteiro substituído pelo Safety Engine.** Não execute os passos abaixo com um scanner sem validação. Siga o [plano G2/G3](validacao-fisica-scanner-cerato.md). A comunicação física continua bloqueada no aplicativo.

Objetivo: confirmar que o scanner conecta, que o Cerato responde e gravar a conversa para análise. O app só lê; nenhum comando muda nada no carro (allowlist da ADR 0004 e ADR 0009).

## Segurança (obrigatório)

- Carro parado, em local plano, freio de mão puxado, câmbio em P.
- Primeiro com a chave só na ignição (motor desligado). Motor ligado só em local aberto e ventilado, nunca em garagem fechada.
- Nenhum teste com o carro em movimento. Ninguém olha o celular dirigindo.
- Não provocar defeito (não desligar sensor, não soltar conector).

## Antes de ir ao carro

1. Celular carregado, Bluetooth ligado e com a **versão que funciona sem o PC** (release). A versão de desenvolvimento só abre ligada ao PC e, nela, a conexão usa o scanner simulado até escolher "Scanner real (Bluetooth)" em Ajuda > Cenários.
2. Se o scanner for Bluetooth comum (pede senha), parear antes em Configurações > Bluetooth. Senha comum: 1234 ou 0000.
3. Anotar o nome do scanner e de onde ele veio (marca, loja).

## No carro

1. Encaixar o scanner na porta OBD2 (embaixo do painel, lado do motorista). A luz do scanner deve acender.
2. Chave na posição de ignição (painel aceso, motor desligado). Esperar 10 segundos.
3. No app: Ajuda > **Testar o scanner** > Conectar ao scanner. Escolher o scanner na lista.
4. Quando aparecer "Ver resultado do teste", tocar e conferir:
   - Versão informada (clones costumam dizer "v1.5" ou "v2.1").
   - Bateria: com motor desligado, algo entre 12,0 e 12,8 V.
   - Protocolo: no Cerato 2011 a expectativa é CAN (ISO 15765-4). Se aparecer outro, anotar.
   - O que o carro informa: rotação e temperatura devem aparecer como "Informa".
5. Tocar em **Fazer uma verificação completa** e esperar o resultado.
6. Opcional, em local aberto: ligar o motor, abrir **Dados ao vivo** por 1 minuto, parado, e sair.
7. Voltar ao teste (Ajuda > Testar o scanner) e tocar em **Compartilhar gravação**. Mandar o arquivo para você mesmo (WhatsApp ou e-mail) e anexar na conversa com o Claude.

## Se der errado

- Não aparece na lista: conferir o pareamento (Bluetooth comum) e se a luz do scanner acendeu.
- Conecta mas "o carro não respondeu": confirmar a chave na ignição e tentar de novo uma vez.
- Qualquer erro: compartilhar a gravação mesmo assim. Ela mostra em que ponto parou.

## O que a gravação contém

Só os comandos de leitura enviados e as respostas do scanner, com o tempo de cada uma. Não tem placa, chassi (o modo 09 não está na allowlist), localização nem o endereço Bluetooth do scanner. A última gravação também fica salva no celular (sobrevive se o Android fechar o app) até a próxima conexão.
