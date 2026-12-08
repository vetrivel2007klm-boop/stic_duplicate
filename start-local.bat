@echo off
echo ========================================================
echo  STIC Student Management - Local Services Starter
echo ========================================================
echo.

echo [1/3] Starting Docker containers (PostgreSQL and MinIO)...
docker start studb
docker start stic-minio
echo.

echo [2/3] Checking MinIO and Database containers...
docker ps --format "table {{.Names}}\t{{.Status}}\t{{.Ports}}"
echo.

echo [3/3] Starting Prisma Studio on http://localhost:5555 ...
cd /d "%~dp0frontend"
start cmd /k "npx prisma studio --port 5555"

echo.
echo ========================================================
echo  All Services Running!
echo  - Website:       http://localhost:3000
echo  - Prisma Studio: http://localhost:5555
echo  - MinIO Console: http://localhost:9001 (minioadmin / minioadmin)
echo ========================================================
echo.
pause
