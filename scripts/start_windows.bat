@echo off
title POE Claw World 3D v0.6.0 Launcher
cd /d "%~dp0\.."
echo Starting POE Claw World 3D Server (port 3001)...
start "POE Server" cmd /k "npm run start --workspace=@poe/server"
echo Starting POE Claw World 3D Game Frontend (port 8080)...
start "POE Game" cmd /k "npm run dev --workspace=@poe/game"
echo Starting POE Claw World 3D Admin Console (port 5174)...
start "POE Admin" cmd /k "npm run dev --workspace=@poe/admin"
echo.
echo Game:  http://localhost:8080
echo Admin: http://localhost:5174/admin/
echo API:   http://localhost:3001/api/health
pause
