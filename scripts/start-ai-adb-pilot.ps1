param(
    [string]$NodePath = 'node',
    [string]$DatabasePath = (Join-Path $PSScriptRoot '..\carcheck-ai-pilot.sqlite'),
    # Arquivo local ignorado pelo git (.env.*), com NOME=valor por linha. Com ele, nada é perguntado.
    [string]$EnvFile = (Join-Path $PSScriptRoot '..\.env.pilot')
)

$ErrorActionPreference = 'Stop'
$version = & $NodePath --version
if ($LASTEXITCODE -ne 0 -or $version -notmatch '^v24\.') {
    throw 'Selecione o executável do Node 24 com -NodePath.'
}

$server = Join-Path $PSScriptRoot '..\apps\intelligence-api\src\server.mjs'
$listener = Get-NetTCPConnection -LocalPort 4317 -State Listen -ErrorAction SilentlyContinue
if ($listener) {
    throw 'A porta 4317 já está em uso. Encerre o gateway anterior antes de iniciar.'
}

Write-Host 'CarCheck AI — piloto local' -ForegroundColor Cyan
Write-Host 'As chaves (OpenAI, FIPE, ZapCar) são lidas somente neste computador.'
& adb reverse tcp:4317 tcp:4317
if ($LASTEXITCODE -ne 0) {
    throw 'Conecte o Android ao ADB antes de iniciar.'
}
function Read-Secret([string]$Prompt) {
    $secure = Read-Host $Prompt -AsSecureString
    if ($secure.Length -eq 0) { $secure.Dispose(); return $null }
    $pointer = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($secure)
    try {
        return [Runtime.InteropServices.Marshal]::PtrToStringBSTR($pointer)
    } finally {
        [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($pointer)
        $secure.Dispose()
    }
}

$fromFile = Test-Path -LiteralPath $EnvFile
if ($fromFile) {
    $allowed = 'OPENAI_API_KEY', 'CARCHECK_FIPE_TOKEN', 'CARCHECK_HISTORY_ZAPCAR_KEY', 'CARCHECK_PILOT_CODE'
    foreach ($line in Get-Content -LiteralPath $EnvFile) {
        if ($line -match '^\s*([A-Z_]+)=(.+?)\s*$' -and $allowed -contains $Matches[1]) {
            Set-Item -Path "Env:$($Matches[1])" -Value $Matches[2]
        }
    }
}
function Get-Key([string]$Name, [string]$Prompt) {
    $value = [Environment]::GetEnvironmentVariable($Name)
    if ($value) { return $value }
    if ($fromFile) { return $null }
    return Read-Secret $Prompt
}

# Cada chave é opcional: Enter em branco pula. As chaves ficam só nesta janela, nunca em arquivo.
$openAiKey = Get-Key 'OPENAI_API_KEY' 'Chave da OpenAI para a RaioX AI (Enter para pular)'
$fipeToken = Get-Key 'CARCHECK_FIPE_TOKEN' 'Token grátis do fipe.api.br (Enter para usar sem token, 500 consultas/dia)'
$zapcarKey = Get-Key 'CARCHECK_HISTORY_ZAPCAR_KEY' 'Chave de TESTE da ZapCar, começa com zc_test_ (Enter para pular o histórico)'
if ($zapcarKey -and -not $zapcarKey.StartsWith('zc_test_')) {
    throw 'Use a chave de teste da ZapCar (zc_test_). A chave real cobra e ainda não foi autorizada.'
}

$code = $env:CARCHECK_PILOT_CODE
if ($code -and $code.Length -lt 16) { throw 'CARCHECK_PILOT_CODE precisa ter 16 caracteres ou mais.' }
if (-not $code) {
    $random = [Security.Cryptography.RandomNumberGenerator]::Create()
    $bytes = New-Object byte[] 12
    $random.GetBytes($bytes)
    $random.Dispose()
    $code = [Convert]::ToBase64String($bytes).Replace('+', '-').Replace('/', '_').TrimEnd('=')
}
$sha = [Security.Cryptography.SHA256]::Create()
$digest = [BitConverter]::ToString($sha.ComputeHash([Text.Encoding]::UTF8.GetBytes($code))).Replace('-', '').ToLowerInvariant()
$sha.Dispose()

$env:CARCHECK_AI_ACCOUNTS = ConvertTo-Json -Compress -InputObject @(@{ id = 'android-pilot'; tokenHash = $digest })
$env:CARCHECK_AI_HOST = '127.0.0.1'
$env:CARCHECK_AI_DB = $DatabasePath
$env:PORT = '4317'
if ($openAiKey) { $env:OPENAI_API_KEY = $openAiKey }
# FIPE pelo plano grátis do fipe.api.br (sem cobrança). Cache e vínculo ao laudo liberados no piloto.
$env:CARCHECK_FIPE_ENABLED = '1'
$env:CARCHECK_FIPE_CACHE_AUTHORIZED = '1'
if ($fipeToken) { $env:CARCHECK_FIPE_TOKEN = $fipeToken }
if ($zapcarKey) { $env:CARCHECK_HISTORY_ZAPCAR_KEY = $zapcarKey }

try {
    Write-Host ''
    Write-Host "Código de acesso no aplicativo: $code" -ForegroundColor Green
    Write-Host ("FIPE: ligada (plano grátis)  ·  Histórico: " + $(if ($zapcarKey) { 'ZapCar TESTE, sem cobrança' } else { 'desligado' }))
    Write-Host 'Mantenha esta janela aberta durante o teste. Para encerrar, pressione Ctrl+C.'
    & $NodePath $server
} finally {
    Remove-Item Env:OPENAI_API_KEY -ErrorAction SilentlyContinue
    Remove-Item Env:CARCHECK_FIPE_TOKEN -ErrorAction SilentlyContinue
    Remove-Item Env:CARCHECK_HISTORY_ZAPCAR_KEY -ErrorAction SilentlyContinue
    Remove-Item Env:CARCHECK_PILOT_CODE -ErrorAction SilentlyContinue
    Remove-Item Env:CARCHECK_AI_ACCOUNTS -ErrorAction SilentlyContinue
    & adb reverse --remove tcp:4317
}
