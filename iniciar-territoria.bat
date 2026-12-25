@echo off
title Territoria - Servidor Local
set "ROOT=%~dp0"
if "%ROOT:~-1%"=="\" set "ROOT=%ROOT:~0,-1%"

echo ==================================================
echo   TERRITORIA - Mesa de Guerra (Servidor Local)
echo ==================================================
echo.
echo   Iniciando servidor local...
echo   Deja esta ventana abierta mientras jugas.
echo   Cerra esta ventana (o Ctrl+C) para apagarlo.
echo.

powershell -NoProfile -ExecutionPolicy Bypass -Command ^
  "$rootFull = [System.IO.Path]::GetFullPath('%ROOT%');" ^
  "$sep = [System.IO.Path]::DirectorySeparatorChar;" ^
  "$rootPrefix = if ($rootFull.EndsWith($sep)) { $rootFull } else { $rootFull + $sep };" ^
  "$listener = $null; $port = 0;" ^
  "foreach ($cand in 8765..8775) {" ^
  "  $l = New-Object System.Net.HttpListener;" ^
  "  $l.Prefixes.Add(('http://localhost:' + $cand + '/'));" ^
  "  try { $l.Start(); $listener = $l; $port = $cand; break } catch { try { $l.Close() } catch {} }" ^
  "}" ^
  "if (-not $listener) { Write-Host 'No se encontro puerto libre entre 8765 y 8775.' -ForegroundColor Red; pause; exit 1 }" ^
  "$url = ('http://localhost:' + $port + '/');" ^
  "Write-Host ('  Listo: ' + $url) -ForegroundColor Green;" ^
  "Start-Process $url;" ^
  "try {" ^
  "  while ($listener.IsListening) {" ^
  "    $ctx = $listener.GetContext();" ^
  "    $res = $ctx.Response;" ^
  "    try {" ^
  "      $rawPath = [System.Uri]::UnescapeDataString($ctx.Request.Url.AbsolutePath);" ^
  "      if ($rawPath -eq '/' -or [string]::IsNullOrWhiteSpace($rawPath)) { $rawPath = '/index.html' }" ^
  "      $rel = $rawPath.TrimStart('/').Replace('/', '\');" ^
  "      $filePath = [System.IO.Path]::GetFullPath((Join-Path $rootFull $rel));" ^
  "      if (-not $filePath.StartsWith($rootPrefix, [System.StringComparison]::OrdinalIgnoreCase)) {" ^
  "        $res.StatusCode = 403;" ^
  "      } elseif (Test-Path -LiteralPath $filePath -PathType Leaf) {" ^
  "        $bytes = [System.IO.File]::ReadAllBytes($filePath);" ^
  "        if ($filePath -like '*.html') { $res.ContentType = 'text/html; charset=utf-8' }" ^
  "        elseif ($filePath -like '*.js') { $res.ContentType = 'application/javascript; charset=utf-8' }" ^
  "        elseif ($filePath -like '*.css') { $res.ContentType = 'text/css; charset=utf-8' }" ^
  "        elseif ($filePath -like '*.json') { $res.ContentType = 'application/json; charset=utf-8' }" ^
  "        elseif ($filePath -like '*.mp3') { $res.ContentType = 'audio/mpeg' }" ^
  "        elseif ($filePath -like '*.ogg') { $res.ContentType = 'audio/ogg' }" ^
  "        elseif ($filePath -like '*.wav') { $res.ContentType = 'audio/wav' }" ^
  "        elseif ($filePath -like '*.svg') { $res.ContentType = 'image/svg+xml' }" ^
  "        elseif ($filePath -like '*.png') { $res.ContentType = 'image/png' }" ^
  "        elseif ($filePath -like '*.jpg' -or $filePath -like '*.jpeg') { $res.ContentType = 'image/jpeg' }" ^
  "        elseif ($filePath -like '*.webp') { $res.ContentType = 'image/webp' }" ^
  "        elseif ($filePath -like '*.ttf') { $res.ContentType = 'font/ttf' }" ^
  "        elseif ($filePath -like '*.woff2') { $res.ContentType = 'font/woff2' }" ^
  "        elseif ($filePath -like '*.ico') { $res.ContentType = 'image/x-icon' }" ^
  "        else { $res.ContentType = 'application/octet-stream' }" ^
  "        $res.StatusCode = 200;" ^
  "        $res.ContentLength64 = $bytes.Length;" ^
  "        $res.OutputStream.Write($bytes, 0, $bytes.Length);" ^
  "      } else {" ^
  "        $msg = [System.Text.Encoding]::UTF8.GetBytes('404 Not Found');" ^
  "        $res.StatusCode = 404;" ^
  "        $res.ContentLength64 = $msg.Length;" ^
  "        $res.OutputStream.Write($msg, 0, $msg.Length);" ^
  "      }" ^
  "    } catch {" ^
  "      try { $res.StatusCode = 500 } catch {}" ^
  "    } finally {" ^
  "      try { $res.OutputStream.Close() } catch {}" ^
  "    }" ^
  "  }" ^
  "} finally { $listener.Stop() }"
