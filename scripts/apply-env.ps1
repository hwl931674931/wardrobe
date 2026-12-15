$ErrorActionPreference = "Stop"

$projectRoot = Split-Path -Parent $PSScriptRoot
$targetFile = Join-Path $projectRoot "miniprogram\\utils\\env.js"
$envId = $env:CLOSET_CLOUD_ENV_ID

if ([string]::IsNullOrWhiteSpace($envId)) {
  Write-Error "环境变量 CLOSET_CLOUD_ENV_ID 未设置。"
}

$content = @"
const envId = "$envId";

module.exports = {
  envId
};
"@

Set-Content -Path $targetFile -Value $content -Encoding utf8
Write-Output "已写入 $targetFile"
