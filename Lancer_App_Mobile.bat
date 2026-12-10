@echo off
chcp 65001 >nul
cd /d "%~dp0fichier HTML"
wscript.exe "%~dp0fichier HTML\lancer_serveur_silencieux.vbs"
timeout /t 1 /nobreak >nul
start "" "http://localhost:8765/mobile.html"
