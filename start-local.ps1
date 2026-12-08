Write-Host "========================================================" -ForegroundColor Cyan
Write-Host " STIC Student Management - Local Services Starter" -ForegroundColor Cyan
Write-Host "========================================================" -ForegroundColor Cyan
Write-Host ""

# 1. Start Docker Containers
Write-Host "[1/3] Starting Database (studb) and MinIO (stic-minio)..." -ForegroundColor Yellow
docker start studb
docker start stic-minio

Write-Host ""
Write-Host "[2/3] Checking Running Containers..." -ForegroundColor Yellow
docker ps --format "table {{.Names}}\t{{.Status}}\t{{.Ports}}"

Write-Host ""
Write-Host "[3/3] Launching Prisma Studio..." -ForegroundColor Yellow
Set-Location "$PSScriptRoot\frontend"
Start-Process powershell -ArgumentList "-NoExit", "-Command", "npx prisma studio --port 5555"

Write-Host ""
Write-Host "========================================================" -ForegroundColor Green
Write-Host " All Local Services are Ready!" -ForegroundColor Green
Write-Host " - Website:       http://localhost:3000" -ForegroundColor White
Write-Host " - Prisma Studio: http://localhost:5555" -ForegroundColor White
Write-Host " - MinIO Console: http://localhost:9001 (User: minioadmin / Pass: minioadmin)" -ForegroundColor White
Write-Host "========================================================" -ForegroundColor Green
