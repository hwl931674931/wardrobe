param(
  [Parameter(Mandatory = $false)]
  [string]$Theme = "",
  [switch]$Lock,
  [switch]$List
)

$repoRoot = Split-Path -Parent $PSScriptRoot
$scriptPath = Join-Path $repoRoot "tools\select-theme.js"

if ($List -or [string]::IsNullOrWhiteSpace($Theme)) {
  node $scriptPath --list
  exit $LASTEXITCODE
}

$argsList = @($scriptPath, $Theme)
if ($Lock) {
  $argsList += "--lock"
}
node @argsList
exit $LASTEXITCODE
