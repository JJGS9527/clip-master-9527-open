# 剪辑高手9527 · 直播评论识别：常驻的 Windows 自带文字识别（Windows.Media.Ocr）进程。
# 必须用 Windows PowerShell 5.1 跑（powershell.exe；pwsh 7 没有 WinRT 类型投影）。
# 协议：启动后打一行 READY {json}；之后每从 stdin 读到一行图片路径，就回一行 JSON：
#   {"ok":true,"ms":123,"w":宽,"h":高,"lines":[{"text":"…","x":..,"y":..,"w":..,"h":..}]}
# 读到空行或 EXIT 退出。
$ErrorActionPreference = 'Stop'
[Console]::InputEncoding = [Text.Encoding]::UTF8
[Console]::OutputEncoding = [Text.Encoding]::UTF8
try {
  Add-Type -AssemblyName System.Runtime.WindowsRuntime
  $null = [Windows.Media.Ocr.OcrEngine, Windows.Foundation, ContentType = WindowsRuntime]
  $null = [Windows.Graphics.Imaging.BitmapDecoder, Windows.Foundation, ContentType = WindowsRuntime]
  $null = [Windows.Globalization.Language, Windows.Foundation, ContentType = WindowsRuntime]
  $asTask = [System.WindowsRuntimeSystemExtensions].GetMethods() | Where-Object { $_.Name -eq 'AsTask' -and $_.GetParameters().Count -eq 1 -and $_.GetParameters()[0].ParameterType.Name -eq 'IAsyncOperation`1' } | Select-Object -First 1
  function Await($op, [Type]$t) {
    $task = $asTask.MakeGenericMethod($t).Invoke($null, @($op))
    $task.Wait()
    return $task.Result
  }
  $engine = $null
  $lang = ''
  foreach ($tag in @('zh-Hans-CN', 'zh-Hans', 'zh-CN')) {
    try {
      $l = New-Object Windows.Globalization.Language $tag
      if ([Windows.Media.Ocr.OcrEngine]::IsLanguageSupported($l)) { $engine = [Windows.Media.Ocr.OcrEngine]::TryCreateFromLanguage($l); $lang = $tag; break }
    } catch {}
  }
  $langs = ([Windows.Media.Ocr.OcrEngine]::AvailableRecognizerLanguages | ForEach-Object { $_.LanguageTag }) -join ','
  if ($null -eq $engine) {
    $engine = [Windows.Media.Ocr.OcrEngine]::TryCreateFromUserProfileLanguages()
    $lang = 'user-profile'
  }
  if ($null -eq $engine) {
    Write-Output ('READY ' + (@{ ok = $false; message = "系统里没有可用的文字识别语言（已装：$langs）"; langs = $langs } | ConvertTo-Json -Compress))
    exit 3
  }
  Write-Output ('READY ' + (@{ ok = $true; lang = $lang; langs = $langs; chinese = ($lang -like 'zh*') } | ConvertTo-Json -Compress))
} catch {
  Write-Output ('READY ' + (@{ ok = $false; message = "文字识别初始化失败：$($_.Exception.Message)" } | ConvertTo-Json -Compress))
  exit 2
}

while ($true) {
  $path = [Console]::In.ReadLine()
  if ($null -eq $path -or $path -eq '' -or $path -eq 'EXIT') { break }
  $sw = [Diagnostics.Stopwatch]::StartNew()
  try {
    $ms = New-Object System.IO.MemoryStream(, [System.IO.File]::ReadAllBytes($path))
    $stream = [System.IO.WindowsRuntimeStreamExtensions]::AsRandomAccessStream($ms)
    $decoder = Await ([Windows.Graphics.Imaging.BitmapDecoder]::CreateAsync($stream)) ([Windows.Graphics.Imaging.BitmapDecoder])
    $bitmap = Await ($decoder.GetSoftwareBitmapAsync()) ([Windows.Graphics.Imaging.SoftwareBitmap])
    $result = Await ($engine.RecognizeAsync($bitmap)) ([Windows.Media.Ocr.OcrResult])
    $lines = @()
    foreach ($line in $result.Lines) {
      $x0 = 1e9; $y0 = 1e9; $x1 = -1e9; $y1 = -1e9
      $parts = @()
      $prevRight = $null
      foreach ($w in $line.Words) {
        $r = $w.BoundingRect
        if ($r.X -lt $x0) { $x0 = $r.X }
        if ($r.Y -lt $y0) { $y0 = $r.Y }
        if ($r.X + $r.Width -gt $x1) { $x1 = $r.X + $r.Width }
        if ($r.Y + $r.Height -gt $y1) { $y1 = $r.Y + $r.Height }
        # 中文按字切成 Word：字之间不加空格；英文 / 数字之间隔得开的才补空格
        if ($null -ne $prevRight -and ($r.X - $prevRight) -gt ($r.Height * 0.45) -and $w.Text -match '^[A-Za-z0-9]') { $parts += ' ' }
        $parts += $w.Text
        $prevRight = $r.X + $r.Width
      }
      $lines += @{ text = ($parts -join ''); x = [int]$x0; y = [int]$y0; w = [int]($x1 - $x0); h = [int]($y1 - $y0) }
    }
    $stream.Dispose()
    $ms.Dispose()
    Write-Output (@{ ok = $true; ms = $sw.ElapsedMilliseconds; w = $bitmap.PixelWidth; h = $bitmap.PixelHeight; lines = $lines } | ConvertTo-Json -Compress -Depth 4)
  } catch {
    Write-Output (@{ ok = $false; ms = $sw.ElapsedMilliseconds; message = $_.Exception.Message } | ConvertTo-Json -Compress)
  }
}
