# Gera o arquivo .aab assinado para a Google Play. Rode na raiz do projeto, no PC.
# A chave de envio e a senha ficam só no PC: nunca no git, no chat ou em print.
# Guarde uma cópia da chave fora do PC antes de publicar.
param(
    [string]$Keystore = (Join-Path $env:USERPROFILE 'raiox-loja\raiox-upload.jks'),
    [string]$Alias = 'raiox'
)
$ErrorActionPreference = 'Stop'
$root = Split-Path $PSScriptRoot -Parent
$mobile = Join-Path $root 'apps\mobile'
$release = Get-Content (Join-Path $mobile 'store\release.json') -Raw | ConvertFrom-Json
$keytool = if ($env:JAVA_HOME) { Join-Path $env:JAVA_HOME 'bin\keytool.exe' } else { 'keytool' }

if (-not (Test-Path $Keystore)) {
    Write-Host "Criando a chave de envio em $Keystore" -ForegroundColor Cyan
    Write-Host 'Escolha uma senha forte e guarde. Use a mesma senha se ele perguntar duas vezes.'
    New-Item -ItemType Directory -Force (Split-Path $Keystore) | Out-Null
    & $keytool -genkeypair -v -storetype PKCS12 -keystore $Keystore -alias $Alias -keyalg RSA -keysize 2048 -validity 10000
    if ($LASTEXITCODE -ne 0) { throw 'A chave não foi criada.' }
}

$secure = Read-Host 'Senha da chave de envio' -AsSecureString
$pointer = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($secure)
try {
    $env:CARCHECK_KEYSTORE_PASSWORD = [Runtime.InteropServices.Marshal]::PtrToStringBSTR($pointer)
    $env:CARCHECK_KEYSTORE = (Resolve-Path $Keystore).Path
    $env:CARCHECK_KEY_ALIAS = $Alias
    $env:EXPO_PUBLIC_CARCHECK_STORE = '1'
    foreach ($item in $release.env.PSObject.Properties) { Set-Item "Env:$($item.Name)" $item.Value }
    # O .env do piloto não entra na versão da loja.
    $env:EXPO_NO_DOTENV = '1'
    Push-Location $mobile
    try {
        & npx expo prebuild --platform android --clean --no-install
        if ($LASTEXITCODE -ne 0) { throw 'A preparação do projeto Android falhou (veja a mensagem acima).' }
        Push-Location android
        try {
            & .\gradlew.bat bundleRelease
            if ($LASTEXITCODE -ne 0) { throw 'A compilação falhou.' }
        } finally { Pop-Location }
    } finally { Pop-Location }
} finally {
    [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($pointer)
    (@('CARCHECK_KEYSTORE_PASSWORD', 'CARCHECK_KEYSTORE', 'CARCHECK_KEY_ALIAS', 'EXPO_PUBLIC_CARCHECK_STORE', 'EXPO_NO_DOTENV') + $release.env.PSObject.Properties.Name) |
        ForEach-Object { Remove-Item "Env:$_" -ErrorAction SilentlyContinue }
}
$aab = Join-Path $mobile 'android\app\build\outputs\bundle\release\app-release.aab'
Write-Host "Pronto: $aab" -ForegroundColor Green
