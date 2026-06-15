$ErrorActionPreference = "Stop"

$root = Resolve-Path (Join-Path $PSScriptRoot "..")
$release = Join-Path $root "release\Resume API MVP-win"
$appDir = Join-Path $release "resources\app"
$zipPath = Join-Path $root "release\Resume API MVP-win.zip"
$electronDist = Join-Path $root "node_modules\electron\dist"
$electronExe = Join-Path $electronDist "electron.exe"

if (-not (Test-Path $electronExe)) {
  $env:ELECTRON_MIRROR = "https://npmmirror.com/mirrors/electron/"
  node (Join-Path $root "node_modules\electron\install.js")
}

if (-not (Test-Path $electronExe)) {
  throw "Electron runtime was not found. Run npm install and try again."
}

if (Test-Path $release) {
  Remove-Item -LiteralPath $release -Recurse -Force
}

New-Item -ItemType Directory -Path $appDir -Force | Out-Null
Copy-Item -Path (Join-Path $electronDist "*") -Destination $release -Recurse -Force

$appFiles = @(
  "app.js",
  "index.html",
  "styles.css",
  "server.js",
  "electron-main.cjs",
  "package.json",
  "package-lock.json"
)

foreach ($file in $appFiles) {
  Copy-Item -LiteralPath (Join-Path $root $file) -Destination $appDir -Force
}

foreach ($file in @("chi_sim.traineddata", "eng.traineddata")) {
  $source = Join-Path $root $file
  if (Test-Path $source) {
    Copy-Item -LiteralPath $source -Destination $appDir -Force
  }
}

Rename-Item -LiteralPath (Join-Path $release "electron.exe") -NewName "Resume API MVP.exe"

Push-Location $appDir
try {
  npm ci --omit=dev
} finally {
  Pop-Location
}

if (Test-Path $zipPath) {
  Remove-Item -LiteralPath $zipPath -Force
}

Compress-Archive -Path $release -DestinationPath $zipPath -CompressionLevel Optimal

Write-Host "Desktop build created:"
Write-Host $release
Write-Host $zipPath
