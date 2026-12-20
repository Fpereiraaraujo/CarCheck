param(
    [string]$NodePath = 'node',
    [string]$DeviceSerial = '',
    [string]$DatabasePath = (Join-Path $PSScriptRoot '..\carcheck-ai-pilot.sqlite')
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
Write-Host 'A chave da OpenAI será lida somente neste computador.'
$adbArguments = if ($DeviceSerial) { @('-s', $DeviceSerial) } else { @() }
& adb @adbArguments reverse tcp:4317 tcp:4317
if ($LASTEXITCODE -ne 0) {
    throw 'Conecte o Android ao ADB antes de iniciar.'
}
$secureKey = Read-Host 'Cole sua chave de API da OpenAI e pressione Enter' -AsSecureString
if ($secureKey.Length -eq 0) {
    throw 'Nenhuma chave foi informada.'
}

$random = [Security.Cryptography.RandomNumberGenerator]::Create()
$bytes = New-Object byte[] 12
$random.GetBytes($bytes)
$random.Dispose()
$code = [Convert]::ToBase64String($bytes).Replace('+', '-').Replace('/', '_').TrimEnd('=')
$sha = [Security.Cryptography.SHA256]::Create()
$digest = [BitConverter]::ToString($sha.ComputeHash([Text.Encoding]::UTF8.GetBytes($code))).Replace('-', '').ToLowerInvariant()
$sha.Dispose()

$env:CARCHECK_AI_ACCOUNTS = ConvertTo-Json -Compress -InputObject @(@{ id = 'android-pilot'; tokenHash = $digest })
$env:CARCHECK_AI_HOST = '127.0.0.1'
$env:CARCHECK_AI_DB = $DatabasePath
$env:PORT = '4317'
$pointer = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($secureKey)
try {
    $env:OPENAI_API_KEY = [Runtime.InteropServices.Marshal]::PtrToStringBSTR($pointer)
} finally {
    [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($pointer)
    $secureKey.Dispose()
}

try {
    Write-Host ''
    Write-Host "Código de acesso no aplicativo: $code" -ForegroundColor Green
    Write-Host 'Mantenha esta janela aberta durante o teste. Para encerrar, pressione Ctrl+C.'
    & $NodePath $server
} finally {
    Remove-Item Env:OPENAI_API_KEY -ErrorAction SilentlyContinue
    Remove-Item Env:CARCHECK_AI_ACCOUNTS -ErrorAction SilentlyContinue
    & adb @adbArguments reverse --remove tcp:4317
}
