param(
    [string]$Out = "$PSScriptRoot\..\resources\icon.ico"
)

Add-Type -AssemblyName System.Drawing

$sizes = @(256, 128, 64, 48, 32, 16)

function New-IconBitmap([int]$size) {
    $bmp = [System.Drawing.Bitmap]::new($size, $size, [System.Drawing.Imaging.PixelFormat]::Format32bppArgb)
    $g = [System.Drawing.Graphics]::FromImage($bmp)
    $g.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::AntiAlias
    $g.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
    $g.Clear([System.Drawing.Color]::Transparent)

    $px = [float]$size

    # Rounded tile with the same diagonal red gradient as the in-app brand mark.
    $inset = $px * 0.04
    $tileW = $px - 2 * $inset
    $radius = [Math]::Max(2.0, $px * 0.22)

    $path = New-Object System.Drawing.Drawing2D.GraphicsPath
    $d = $radius * 2
    $path.AddArc($inset, $inset, $d, $d, 180, 90)
    $path.AddArc($inset + $tileW - $d, $inset, $d, $d, 270, 90)
    $path.AddArc($inset + $tileW - $d, $inset + $tileW - $d, $d, $d, 0, 90)
    $path.AddArc($inset, $inset + $tileW - $d, $d, $d, 90, 90)
    $path.CloseFigure()

    $brush = [System.Drawing.Drawing2D.LinearGradientBrush]::new(
        [System.Drawing.PointF]::new($inset, $inset),
        [System.Drawing.PointF]::new(($inset + $tileW), ($inset + $tileW)),
        [System.Drawing.Color]::FromArgb(255, 255, 90, 77),
        [System.Drawing.Color]::FromArgb(255, 196, 40, 31))
    $g.FillPath($brush, $path)
    $brush.Dispose()
    $path.Dispose()

    # Two overlapping screens, matching the TitleBar brand-mark glyph.
    $stroke = [Math]::Max(1.0, $px * 0.075)
    $pen = [System.Drawing.Pen]::new([System.Drawing.Color]::White, $stroke)
    $pen.LineJoin = [System.Drawing.Drawing2D.LineJoin]::Round

    function Add-Round([single]$x, [single]$y, [single]$w, [single]$h, [single]$r) {
        $p = New-Object System.Drawing.Drawing2D.GraphicsPath
        $dd = $r * 2
        $p.AddArc($x, $y, $dd, $dd, 180, 90)
        $p.AddArc($x + $w - $dd, $y, $dd, $dd, 270, 90)
        $p.AddArc($x + $w - $dd, $y + $h - $dd, $dd, $dd, 0, 90)
        $p.AddArc($x, $y + $h - $dd, $dd, $dd, 90, 90)
        $p.CloseFigure()
        return $p
    }

    $gr = $px * 0.07
    $a = Add-Round ($px * 0.17) ($px * 0.25) ($px * 0.45) ($px * 0.33) $gr
    # Back screen first, then the front one punched out with the tile colour so the
    # overlap reads as two separate panes at every size.
    $fill = [System.Drawing.SolidBrush]::new([System.Drawing.Color]::FromArgb(255, 224, 55, 43))
    $g.DrawPath($pen, $a)
    $a.Dispose()

    $b = Add-Round ($px * 0.38) ($px * 0.42) ($px * 0.45) ($px * 0.33) $gr
    $g.FillPath($fill, $b)
    $g.DrawPath($pen, $b)
    $b.Dispose()
    $fill.Dispose()
    $pen.Dispose()

    $g.Dispose()
    return $bmp
}

$pngs = [System.Collections.Generic.List[object]]::new()
foreach ($s in $sizes) {
    $bmp = New-IconBitmap $s
    $ms = New-Object System.IO.MemoryStream
    $bmp.Save($ms, [System.Drawing.Imaging.ImageFormat]::Png)
    $pngs.Add($ms.ToArray())
    $ms.Dispose()
    $bmp.Dispose()
}

$ms256 = New-Object System.IO.MemoryStream
(New-IconBitmap 256).Save($ms256, [System.Drawing.Imaging.ImageFormat]::Png)
$pngPath = ($Out -replace '\.ico$', '') + '.png'
[System.IO.File]::WriteAllBytes($pngPath, $ms256.ToArray())
$ms256.Dispose()

$ico = New-Object System.IO.MemoryStream
$bw = New-Object System.IO.BinaryWriter($ico)
$bw.Write([UInt16]0)
$bw.Write([UInt16]1)
$bw.Write([UInt16]$sizes.Count)

$offset = 6 + (16 * $sizes.Count)
for ($i = 0; $i -lt $sizes.Count; $i++) {
    $sz = $sizes[$i]
    $bytes = $pngs[$i]
    $bw.Write([Byte]$(if ($sz -ge 256) { 0 } else { $sz }))
    $bw.Write([Byte]$(if ($sz -ge 256) { 0 } else { $sz }))
    $bw.Write([Byte]0)
    $bw.Write([Byte]0)
    $bw.Write([UInt16]1)
    $bw.Write([UInt16]32)
    $bw.Write([UInt32]$bytes.Length)
    $bw.Write([UInt32]$offset)
    $offset += $bytes.Length
}
foreach ($bytes in $pngs) { $bw.Write($bytes) }
$bw.Flush()
[System.IO.File]::WriteAllBytes($Out, $ico.ToArray())
$bw.Dispose()
$ico.Dispose()

Write-Output "wrote $Out ($((Get-Item $Out).Length) bytes)"
