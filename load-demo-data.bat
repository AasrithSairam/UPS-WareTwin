@echo off
cd /d %~dp0
echo WareTwin demo data loader. The backend must already be running.
set /p WT_USER=Manager login name: 
set /p WT_PASS=Manager password: 
node seed-demo.mjs
pause
