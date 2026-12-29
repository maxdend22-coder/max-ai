@echo off
setlocal
cd /d "%~dp0"
title max IA - Inicializador de teste
where node >nul 2>nul
if errorlevel 1 (
  echo Node.js 20 ou superior nao foi encontrado. Instale em https://nodejs.org/ e tente novamente.
  pause
  exit /b 1
)
if not exist .env copy .env.example .env >nul
where ffmpeg >nul 2>nul
if errorlevel 1 echo AVISO: FFmpeg nao foi encontrado. Chat e paineis funcionarao, mas a geracao de video mock nao. Instale FFmpeg para testar a montagem de MP4.
if not exist node_modules (
  echo Instalando dependencias na primeira execucao...
  call npm install
  if errorlevel 1 (
    echo Falha ao instalar dependencias. Verifique a internet e tente novamente.
    pause
    exit /b 1
  )
)
echo Iniciando API, Worker de video, Cliente e Painel do Proprietario...
start "max IA API" cmd /k "npm run dev:api"
start "max IA Cliente" cmd /k "npm run dev:client"
start "max IA Proprietario" cmd /k "npm run dev:owner"
start "max IA Video Worker" cmd /k "npm run dev:worker"
timeout /t 5 /nobreak >nul
start "" http://localhost:5173
start "" http://localhost:5174
echo.
echo Para parar o teste, feche as quatro janelas abertas.
echo Isto nao publica o sistema na nuvem e nao e um servico 24 horas.
endlocal
