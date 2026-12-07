param(
  [string]$OutputPath,
  [switch]$ManifestOnly
)

$ErrorActionPreference = 'Stop'
$projectRoot = (Resolve-Path (Join-Path $PSScriptRoot '..')).Path
$folders = @('app', 'assets', 'components', 'docs', 'lib', 'public', 'scripts', 'tests')
$rootFiles = @('.env.example', '.gitignore', 'AGENTS.md', 'README.md', 'package.json', 'package-lock.json', 'next.config.ts', 'next-env.d.ts', 'playwright.config.ts', 'tsconfig.json')
$files = @(
  foreach ($folder in $folders) {
    $path = Join-Path $projectRoot $folder
    if (Test-Path -LiteralPath $path) { Get-ChildItem -LiteralPath $path -Recurse -File }
  }
  foreach ($name in $rootFiles) {
    $path = Join-Path $projectRoot $name
    if (Test-Path -LiteralPath $path) { Get-Item -LiteralPath $path }
  }
) | Where-Object {
  $_.Name -notmatch '^\.env(?!\.example$)' -and
  $_.Name -notmatch '\.(pem|key|p12|pfx)$' -and
  $_.FullName -notmatch '[\\/](node_modules|\.next|test-results|playwright-report|__pycache__)[\\/]'
}

$relative = @($files | ForEach-Object { $_.FullName.Substring($projectRoot.Length + 1) })
if ($relative | Where-Object { $_ -match '(^|[\\/])\.env(?!\.example$)' }) {
  throw 'Arquivo de ambiente local no manifesto de auditoria.'
}
if ($ManifestOnly) {
  $relative | Sort-Object
  return
}

if (-not $OutputPath) {
  $OutputPath = Join-Path (Split-Path $projectRoot -Parent) ('smartrip-audit-' + (Get-Date -Format 'yyyyMMdd-HHmmss') + '.zip')
}
$destination = [IO.Path]::GetFullPath($OutputPath)
if (Test-Path -LiteralPath $destination) { throw "Pacote já existe: $destination" }
$tempRoot = [IO.Path]::GetFullPath([IO.Path]::GetTempPath())
$staging = Join-Path $tempRoot ('smartrip-audit-' + [guid]::NewGuid().ToString('N'))
try {
  New-Item -ItemType Directory -Path $staging | Out-Null
  foreach ($file in $files) {
    $name = $file.FullName.Substring($projectRoot.Length + 1)
    $target = Join-Path $staging $name
    New-Item -ItemType Directory -Path (Split-Path $target -Parent) -Force | Out-Null
    Copy-Item -LiteralPath $file.FullName -Destination $target
  }
  Compress-Archive -Path (Join-Path $staging '*') -DestinationPath $destination
  Write-Output "Pacote de auditoria: $destination ($($files.Count) arquivos; .env.local excluído)"
} finally {
  $resolvedStaging = [IO.Path]::GetFullPath($staging)
  if ($resolvedStaging.StartsWith($tempRoot, [StringComparison]::OrdinalIgnoreCase) -and
      (Split-Path $resolvedStaging -Leaf) -match '^smartrip-audit-[0-9a-f]{32}$' -and
      (Test-Path -LiteralPath $resolvedStaging)) {
    Remove-Item -LiteralPath $resolvedStaging -Recurse -Force
  }
}
