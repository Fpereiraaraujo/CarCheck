# Backend mínimo do CarCheck (ADR 0019)

Só duas coisas: guardar o token de notificação de cada instalação do app e enviar avisos do
CarCheck pelo Firebase Cloud Messaging. **Não recebe telemetria do carro.** Roda no seu PC, na
rede local; não há deploy.

## Rodar no Windows

Pré-requisito: JDK 21 (o mesmo do Android Studio serve: `C:\Program Files\Android\Android Studio\jbr`).

```powershell
cd C:\dev\CarCheck\apps\backend
$env:CARCHECK_API_KEY = "uma-chave-do-app"        # opcional; o app manda em X-CarCheck-Key
$env:CARCHECK_ADMIN_KEY = "uma-chave-sua"          # obrigatória para enviar avisos
$env:CARCHECK_FIREBASE_CREDENTIALS = "C:\dev\carcheck-secrets\firebase-adminsdk.json"  # sem ela: modo simulado (só log)
.\gradlew.bat bootRun
```

Confira em `http://localhost:8080/v1/health`. O Windows pode pedir para liberar a porta 8080 no
firewall (rede privada) para o celular alcançar o PC.

## Firebase (grátis, plano Spark)

1. Em https://console.firebase.google.com crie o projeto "CarCheck" (sem Google Analytics).
2. Adicione um app Android com o pacote `br.carcheck.app` e baixe o `google-services.json`.
   Coloque em `C:\dev\CarCheck\apps\mobile\google-services.json` (o `.gitignore` já ignora).
3. Em Configurações do projeto → Contas de serviço → "Gerar nova chave privada". Guarde fora do
   repositório (ex.: `C:\dev\carcheck-secrets\`) e aponte `CARCHECK_FIREBASE_CREDENTIALS` para ela.

## Build do app apontando para o backend

No PowerShell, antes do build (troque pelo IP do PC na rede Wi-Fi, `ipconfig`):

```powershell
$env:EXPO_PUBLIC_CARCHECK_API_URL = "http://192.168.0.10:8080"
$env:EXPO_PUBLIC_CARCHECK_API_KEY = "uma-chave-do-app"
npx expo run:android --variant release
```

Sem `EXPO_PUBLIC_CARCHECK_API_URL`, o app mostra "Servidor do CarCheck não configurado" e o resto
funciona igual. Com um endereço `http://`, o plugin `withLocalBackend` libera http só para esse
host (o Android bloqueia http em release); qualquer outro endereço continua bloqueado.

## Enviar um aviso de teste

```powershell
curl.exe -X POST http://localhost:8080/v1/admin/notices `
  -H "X-CarCheck-Admin-Key: uma-chave-sua" -H "Content-Type: application/json" `
  -d '{"title":"Teste do CarCheck","body":"Aviso pelo FCM","url":"/alertas"}'
```

A resposta diz quantos aparelhos receberam e quantos tokens inválidos saíram do registro.

## Testes

`.\gradlew.bat test` (3 testes: registro/atualização/remoção, chaves e envio com limpeza de
tokens inválidos).
