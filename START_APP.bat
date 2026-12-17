@echo off
echo ========================================
echo   LPU Laundry Card Sharing Platform
echo ========================================
echo.
echo Starting Backend Server...
start cmd /k "cd server && npm run dev"
timeout /t 3 >nul
echo.
echo Starting Frontend App...
start cmd /k "cd client && npm run dev"
echo.
echo ========================================
echo Both servers are starting...
echo.
echo Backend: http://localhost:5000
echo Frontend: http://localhost:5173
echo.
echo The application will open automatically!
echo ========================================
timeout /t 5 >nul
start http://localhost:5173
