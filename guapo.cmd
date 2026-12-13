@echo off
cd /d "%~dp0"
node server.mjs --open
if errorlevel 1 (echo Install Node.js 22 or newer and check port 4173. & pause)
