# Testar no iPhone

## Sem Mac, pelo Windows

O workflow `iPhone` do GitHub gera o arquivo `RaioXMotor-teste-<commit>.ipa`, sem assinatura. Um programa de terceiros, como o Sideloadly, assina com um Apple ID comum e instala pelo cabo. Use um Apple ID criado só para teste, porque o programa pede a senha dele. O app **vence em 7 dias**; instalar de novo por cima mantém os dados.

O iPhone precisa do Modo Desenvolvedor ligado e da confiança no Apple ID (passo 5 abaixo).

## Com o Mac

Não precisa da conta paga da Apple. Com um Apple ID comum, o app instalado **vence em 7 dias**; depois é só repetir o passo 4.

### O que precisa

- Mac com macOS 15.6 ou mais novo e o **Xcode 26 ou mais novo**, da App Store. Abra o Xcode uma vez para ele terminar a instalação.
- iPhone com iOS 16.4 ou mais novo e o cabo.
- Scanner ELM327 **BLE** ("Bluetooth 4.0", compatível com iOS). O modelo que pede senha não aparece no iPhone.
- Node 24 e CocoaPods no Mac.

### Passos

1. No Xcode, em **Settings > Accounts**, entre com o Apple ID.
2. No Terminal, dentro da pasta do projeto:

   ```sh
   npm ci
   cd apps/mobile
   export CARCHECK_IOS_BUNDLE_ID=br.carcheck.app.teste
   npx expo prebuild -p ios
   open ios/RaioXMotor.xcworkspace
   ```

3. No Xcode, escolha o projeto **RaioXMotor > Signing & Capabilities**, marque **Automatically manage signing** e escolha o seu nome em **Team**.
4. Ligue o iPhone no cabo e rode com ele escolhido como destino:

   ```sh
   npx expo run:ios --configuration Release --device
   ```

5. No iPhone, ligue **Ajustes > Privacidade e Segurança > Modo Desenvolvedor** e, em **Ajustes > Geral > VPN e Gerenciamento de Dispositivo**, confie no seu Apple ID.

O identificador `.teste` deixa o `br.carcheck.app` livre para a conta definitiva.

## Conferir com o scanner

Carro estacionado, freio de mão puxado, câmbio em P e local ventilado.

1. O iPhone pede o Bluetooth na primeira busca e o scanner aparece na lista.
2. A conexão chega até "pronto" e a verificação termina.
3. O Ao vivo atualiza os números por 2 minutos, com o motor ligado.
4. Sair do app por 30 segundos: ao voltar, ele mostra que o scanner desconectou.
5. Tirar o scanner da tomada com o app aberto: o app avisa a queda.
6. "Testar o scanner": compartilhe o arquivo da conversa.
