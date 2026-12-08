@echo off
rem Instala VendiX desde esta carpeta (lo mismo que hace VendiX-Setup.exe)
powershell -NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File "%~dp0instalar.ps1"
