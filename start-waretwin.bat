@echo off
set /p DB_PASSWORD=MySQL root password: 
start "WareTwin backend" cmd /k "cd /d %~dp0backend && set DB_PASSWORD=%DB_PASSWORD%&& mvnw.cmd spring-boot:run"
start "WareTwin frontend" cmd /k "cd /d %~dp0frontend && (if not exist node_modules\.bin\vite.cmd npm install) && npm run dev"
timeout /t 25 >nul
start http://localhost:5180
