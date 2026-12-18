@echo off
title Firmar actualizacion de VendiX
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0firmar-actualizacion.ps1" %*
if %errorlevel%==1 pause
