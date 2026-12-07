param([string]$BackendPath)

$ErrorActionPreference = 'Stop'
$projectRoot = Split-Path -Parent $PSScriptRoot
if (-not $BackendPath) {
    $BackendPath = Join-Path (Split-Path -Parent $projectRoot) 'AlgoVenture_Backend'
}
if (-not (Test-Path -LiteralPath (Join-Path $BackendPath 'src\main\java\edu\algoventure\config\PortalWebConfig.java') -PathType Leaf)) {
    throw "Backend with PortalWebConfig.java not found at '$BackendPath'. Pass -BackendPath if it is in another directory."
}

$portal = Join-Path $projectRoot 'algoventure-admin'
$workspace = Join-Path $projectRoot ('.runtime\cloud-run\' + [guid]::NewGuid())
$buildDir = Join-Path $workspace 'adminui'
$sourceDir = Join-Path $workspace 'source'
New-Item -ItemType Directory -Path $buildDir, (Join-Path $sourceDir 'src') | Out-Null

try {
    foreach ($name in @('package.json', 'package-lock.json', 'vite.config.js', 'index.html', 'public', 'src')) {
        Copy-Item -LiteralPath (Join-Path $portal $name) -Destination $buildDir -Recurse
    }
    Push-Location -LiteralPath $buildDir
    try {
        & npm.cmd ci | Out-Host
        if ($LASTEXITCODE -ne 0) { throw 'npm ci failed.' }
        & npm.cmd run build | Out-Host
        if ($LASTEXITCODE -ne 0) { throw 'AdminUI build failed.' }
    } finally {
        Pop-Location
    }

    foreach ($name in @('Dockerfile', '.dockerignore', 'pom.xml')) {
        Copy-Item -LiteralPath (Join-Path $BackendPath $name) -Destination $sourceDir
    }
    Copy-Item -LiteralPath (Join-Path $BackendPath 'src\main') -Destination (Join-Path $sourceDir 'src') -Recurse
    $staticDir = Join-Path $sourceDir 'src\main\resources\static'
    New-Item -ItemType Directory -Path $staticDir -Force | Out-Null
    Copy-Item -Path (Join-Path $buildDir 'dist\*') -Destination $staticDir -Recurse -Force

    # Keep local verification output and credentials out of the Cloud Build upload.
    @'
*
!/Dockerfile
!/.dockerignore
!/pom.xml
!/src/
!/src/main/
!/src/main/**
.env
.env.*
.runtime/
'@ | Set-Content -LiteralPath (Join-Path $sourceDir '.gcloudignore') -Encoding Ascii
} finally {
    $resolvedBuildDir = (Resolve-Path -LiteralPath $buildDir).Path
    if ($resolvedBuildDir -eq (Join-Path (Resolve-Path -LiteralPath $workspace).Path 'adminui')) {
        Remove-Item -LiteralPath $resolvedBuildDir -Recurse -Force
    }
}

$sourceDir
