@echo off
chcp 65001 >nul
cd /d "%~dp0base_tests"
wscript.exe "%~dp0base_tests\lancer_serveur_silencieux.vbs"
timeout /t 1 /nobreak >nul
start "" "http://localhost:8766/index.html"
