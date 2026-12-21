param(
    [string]$NodePath = 'node',
    [string]$DeviceSerial = '',
    [switch]$FipeOnly,
    [switch]$VerifyFipe,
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
if ($FipeOnly) {
    Write-Host 'O token FIPE será lido somente neste computador.'
    Write-Host 'Piloto de consulta FIPE; sem cache ou exportação de dados do provedor.'
} else {
    Write-Host 'A chave da OpenAI será lida somente neste computador.'
}
$adbArguments = if ($DeviceSerial) { @('-s', $DeviceSerial) } else { @() }
& adb @adbArguments reverse tcp:4317 tcp:4317
if ($LASTEXITCODE -ne 0) {
    if (-not $FipeOnly) { throw 'Conecte o Android ao ADB antes de iniciar.' }
    Write-Host 'Galaxy desconectado do ADB. O gateway FIPE pode iniciar e aguardar a conexão.' -ForegroundColor Yellow
}
if ($FipeOnly) {
    $secureKey = Read-Host 'Cole seu token da API FIPE e pressione Enter' -AsSecureString
} else {
    $secureKey = Read-Host 'Cole sua chave de API da OpenAI e pressione Enter' -AsSecureString
}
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
    if ($FipeOnly) {
        Remove-Item Env:OPENAI_API_KEY -ErrorAction SilentlyContinue
        $env:CARCHECK_FIPE_ENABLED = '1'
        $env:CARCHECK_FIPE_CACHE_AUTHORIZED = '0'
        $env:CARCHECK_FIPE_TOKEN = [Runtime.InteropServices.Marshal]::PtrToStringBSTR($pointer)
    } else {
        $env:OPENAI_API_KEY = [Runtime.InteropServices.Marshal]::PtrToStringBSTR($pointer)
    }
} finally {
    [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($pointer)
    $secureKey.Dispose()
}

try {
    Write-Host ''
    Write-Host "Código de acesso no aplicativo: $code" -ForegroundColor Green
    Write-Host 'Mantenha esta janela aberta durante o teste. Para encerrar, pressione Ctrl+C.'
    if ($FipeOnly -and $VerifyFipe) {
        $resultPath = Join-Path $env:TEMP 'CarCheck-FIPE-automatico-resultado.txt'
        $gatewayProcess = Start-Process -FilePath $NodePath -ArgumentList ('"' + $server + '"') -WindowStyle Hidden -PassThru
        try {
            $ready = $false
            for ($i = 0; $i -lt 20; $i++) {
                if ($gatewayProcess.HasExited) { break }
                if (Get-NetTCPConnection -LocalPort 4317 -State Listen -ErrorAction SilentlyContinue) {
                    $ready = $true
                    break
                }
                Start-Sleep -Milliseconds 500
            }
            if (-not $ready) { throw 'Gateway não iniciou.' }
            try {
                $references = Invoke-RestMethod -Uri 'http://127.0.0.1:4317/v1/market-prices' -Method Post -Headers @{ Authorization = ('Bearer ' + $code) } -ContentType 'application/json' -Body '{"action":"references"}' -TimeoutSec 20
                $count = @($references).Count
                if ($count -gt 0) {
                    "SUCESSO: $count referencias FIPE consultadas pelo gateway" | Tee-Object -FilePath $resultPath
                } else {
                    'FALHA: resposta sem referencias' | Tee-Object -FilePath $resultPath
                }
            } catch {
                $httpStatus = if ($_.Exception.Response) { [int]$_.Exception.Response.StatusCode } else { 0 }
                "FALHA: HTTP $httpStatus" | Tee-Object -FilePath $resultPath
            }
            Write-Host 'Gateway permanece ativo para uso no CarCheck.'
            Wait-Process -Id $gatewayProcess.Id
        } finally {
            if (-not $gatewayProcess.HasExited) { Stop-Process -Id $gatewayProcess.Id }
        }
    } else {
        & $NodePath $server
    }
} finally {
    Remove-Item Env:OPENAI_API_KEY -ErrorAction SilentlyContinue
    Remove-Item Env:CARCHECK_AI_ACCOUNTS -ErrorAction SilentlyContinue
    Remove-Item Env:CARCHECK_FIPE_TOKEN -ErrorAction SilentlyContinue
    Remove-Item Env:CARCHECK_FIPE_ENABLED -ErrorAction SilentlyContinue
    Remove-Item Env:CARCHECK_FIPE_CACHE_AUTHORIZED -ErrorAction SilentlyContinue
    & adb @adbArguments reverse --remove tcp:4317
}
