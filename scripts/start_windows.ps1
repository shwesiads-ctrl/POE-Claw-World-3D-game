$Root = Split-Path -Parent $PSScriptRoot
Set-Location $Root
Write-Host "Starting POE Claw World 3D v0.6.0..." -ForegroundColor Magenta
Start-Process powershell -WindowStyle Hidden -ArgumentList "-NoExit", "-Command", "cd '$Root'; npm run start --workspace=@poe/server"
Start-Process powershell -WindowStyle Hidden -ArgumentList "-NoExit", "-Command", "cd '$Root'; npm run dev --workspace=@poe/game"
Start-Process powershell -WindowStyle Hidden -ArgumentList "-NoExit", "-Command", "cd '$Root'; npm run dev --workspace=@poe/admin"
Write-Host "Game: http://localhost:8080 | Admin: http://localhost:5174/admin/ | Server: http://localhost:3001" -ForegroundColor Cyan
