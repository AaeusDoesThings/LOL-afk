$dir = Join-Path $PSScriptRoot "server\src"
$node = Join-Path $PSScriptRoot "node.exe"
if (-not (Test-Path $node)) { $node = "node" }
$server = Start-Process $node -ArgumentList "--env-file=.env","index.js" -WorkingDirectory $dir -WindowStyle Hidden -PassThru
Start-Sleep -Seconds 2
$edge = "C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe"
Start-Process $edge -ArgumentList "--app=http://localhost:8788","--user-data-dir=$env:LOCALAPPDATA\lol-afk-window","--no-first-run","--disable-background-mode" -Wait
Stop-Process -Id $server.Id -ErrorAction SilentlyContinue