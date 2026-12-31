@echo off
chcp 65001 >nul
title SiteDefter - Apartman ve Site Yonetim Sistemi
echo ======================================================
echo   SiteDefter yerel sunucusu baslatiliyor...
echo   Adres: http://localhost:8080
echo   Kapatmak icin bu pencereyi kapatabilirsiniz.
echo ======================================================
echo.
start "" "http://localhost:8080"
where py >nul 2>nul && (py -m http.server 8080 & goto :end)
where python >nul 2>nul && (python -m http.server 8080 & goto :end)
where python3 >nul 2>nul && (python3 -m http.server 8080 & goto :end)
echo [UYARI] Python bulunamadi. VS Code Live Server veya baska bir yerel HTTP sunucusu ile klasoru acin.
pause
:end
