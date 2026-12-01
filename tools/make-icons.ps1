# Generates the app icons (PNG) into ../icons. Run: powershell -File tools\make-icons.ps1
Add-Type -AssemblyName System.Drawing
$out = Join-Path $PSScriptRoot '..\icons'
New-Item -ItemType Directory -Force $out | Out-Null

function New-CatIcon([int]$size, [string]$path, [double]$pad, [bool]$rounded) {
  $bmp = New-Object System.Drawing.Bitmap $size, $size
  $g = [System.Drawing.Graphics]::FromImage($bmp)
  $g.SmoothingMode = 'AntiAlias'
  $g.Clear([System.Drawing.Color]::Transparent)
  $bg = New-Object System.Drawing.SolidBrush ([System.Drawing.Color]::FromArgb(242, 140, 56))
  if ($rounded) {
    $r = $size * 0.22
    $gp = New-Object System.Drawing.Drawing2D.GraphicsPath
    $gp.AddArc(0, 0, 2*$r, 2*$r, 180, 90)
    $gp.AddArc($size-2*$r, 0, 2*$r, 2*$r, 270, 90)
    $gp.AddArc($size-2*$r, $size-2*$r, 2*$r, 2*$r, 0, 90)
    $gp.AddArc(0, $size-2*$r, 2*$r, 2*$r, 90, 90)
    $gp.CloseFigure()
    $g.FillPath($bg, $gp)
  } else {
    $g.FillRectangle($bg, 0, 0, $size, $size)
  }
  # cat face, drawn in a unit box scaled by s and offset by o
  $s = $size * (1 - 2*$pad); $o = $size * $pad
  function P([double]$x, [double]$y) { New-Object System.Drawing.PointF ([single]($o + $x*$s)), ([single]($o + $y*$s)) }
  $white = New-Object System.Drawing.SolidBrush ([System.Drawing.Color]::FromArgb(255, 248, 240))
  $dark  = New-Object System.Drawing.SolidBrush ([System.Drawing.Color]::FromArgb(60, 40, 25))
  $pink  = New-Object System.Drawing.SolidBrush ([System.Drawing.Color]::FromArgb(240, 120, 130))
  $g.FillPolygon($white, [System.Drawing.PointF[]]@((P 0.16 0.50), (P 0.20 0.10), (P 0.44 0.32)))
  $g.FillPolygon($white, [System.Drawing.PointF[]]@((P 0.84 0.50), (P 0.80 0.10), (P 0.56 0.32)))
  $g.FillPolygon($pink,  [System.Drawing.PointF[]]@((P 0.23 0.40), (P 0.245 0.20), (P 0.37 0.33)))
  $g.FillPolygon($pink,  [System.Drawing.PointF[]]@((P 0.77 0.40), (P 0.755 0.20), (P 0.63 0.33)))
  $g.FillEllipse($white, [single]($o + 0.12*$s), [single]($o + 0.25*$s), [single](0.76*$s), [single](0.66*$s))
  $g.FillEllipse($dark,  [single]($o + 0.30*$s), [single]($o + 0.46*$s), [single](0.10*$s), [single](0.14*$s))
  $g.FillEllipse($dark,  [single]($o + 0.60*$s), [single]($o + 0.46*$s), [single](0.10*$s), [single](0.14*$s))
  $g.FillPolygon($pink,  [System.Drawing.PointF[]]@((P 0.45 0.64), (P 0.55 0.64), (P 0.50 0.70)))
  $pen = New-Object System.Drawing.Pen ([System.Drawing.Color]::FromArgb(60, 40, 25)), ([single]($s*0.018))
  $pen.StartCap = 'Round'; $pen.EndCap = 'Round'
  $g.DrawArc($pen, [single]($o + 0.40*$s), [single]($o + 0.64*$s), [single](0.10*$s), [single](0.08*$s), 0, 180)
  $g.DrawArc($pen, [single]($o + 0.50*$s), [single]($o + 0.64*$s), [single](0.10*$s), [single](0.08*$s), 0, 180)
  $g.Dispose()
  $bmp.Save($path, [System.Drawing.Imaging.ImageFormat]::Png)
  $bmp.Dispose()
}

New-CatIcon 192 (Join-Path $out 'icon-192.png') 0.10 $true
New-CatIcon 512 (Join-Path $out 'icon-512.png') 0.10 $true
New-CatIcon 512 (Join-Path $out 'icon-maskable-512.png') 0.20 $false
New-CatIcon 180 (Join-Path $out 'apple-touch-icon.png') 0.12 $false
