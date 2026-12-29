@echo off
setlocal EnableDelayedExpansion
cd /d "%~dp0"
title max IA - Publicar codigo no GitHub

where git >nul 2>nul
if errorlevel 1 (
  echo Git nao encontrado. Instale o Git for Windows e execute este arquivo novamente.
  echo https://git-scm.com/download/win
  pause
  exit /b 1
)

if not exist .git (
  git init
  if errorlevel 1 goto falha
)

git branch -M main
git add -A
if errorlevel 1 goto falha

git diff --cached --quiet
if errorlevel 1 (
  git commit -m "Publica estrutura inicial da max IA"
  if errorlevel 1 goto falha
) else (
  echo Nenhuma alteracao nova para salvar.
)

git remote get-url origin >nul 2>nul
if errorlevel 1 (
  echo.
  echo Primeiro crie um repositorio VAZIO no GitHub, sem README, .gitignore ou License.
  set /p REPO_URL=Cole aqui a URL HTTPS do repositorio: 
  if not defined REPO_URL goto falha
  git remote add origin "!REPO_URL!"
  if errorlevel 1 goto falha
)

git push -u origin main
if errorlevel 1 goto falha

echo.
echo Codigo enviado ao GitHub com sucesso.
echo O workflow de build aparecera na aba Actions do repositorio.
pause
exit /b 0

:falha
echo.
echo Nao foi possivel publicar automaticamente.
echo Confira o Git, a URL do repositorio e a autenticacao do GitHub.
pause
exit /b 1
