Add-Type -AssemblyName System.Drawing

$root = "H:\2. Tools\GitHub\IP\mobile-tv"
$assets = Join-Path $root "assets"
New-Item -ItemType Directory -Force -Path $assets | Out-Null

function New-RoundedRectPath([single]$x, [single]$y, [single]$w, [single]$h, [single]$r) {
    $path = New-Object System.Drawing.Drawing2D.GraphicsPath
    $d = $r * 2
    $path.AddArc($x, $y, $d, $d, 180, 90)
    $path.AddArc($x + $w - $d, $y, $d, $d, 270, 90)
    $path.AddArc($x + $w - $d, $y + $h - $d, $d, $d, 0, 90)
    $path.AddArc($x, $y + $h - $d, $d, $d, 90, 90)
    $path.CloseFigure()
    return $path
}

function Draw-Logo($g, [single]$cx, [single]$cy, [single]$diameter) {
    $accent = [System.Drawing.Color]::FromArgb(255, 255, 216, 117)
    $dark = [System.Drawing.Color]::FromArgb(255, 10, 12, 18)

    # Vòng ngoài
    $ringPen = New-Object System.Drawing.Pen($accent, ($diameter * 0.055))
    $r = $diameter / 2
    $g.DrawEllipse($ringPen, $cx - $r, $cy - $r, $diameter, $diameter)

    # Đĩa bên trong
    $discBrush = New-Object System.Drawing.SolidBrush([System.Drawing.Color]::FromArgb(38, 255, 216, 117))
    $innerR = $r * 0.86
    $g.FillEllipse($discBrush, $cx - $innerR, $cy - $innerR, $innerR * 2, $innerR * 2)

    # Tam giác play
    $tri = New-Object System.Drawing.Drawing2D.GraphicsPath
    $s = $r * 0.78
    $p1 = New-Object System.Drawing.PointF(($cx - $s * 0.42), ($cy - $s * 0.62))
    $p2 = New-Object System.Drawing.PointF(($cx - $s * 0.42), ($cy + $s * 0.62))
    $p3 = New-Object System.Drawing.PointF(($cx + $s * 0.68), $cy)
    $tri.AddPolygon([System.Drawing.PointF[]]@($p1, $p2, $p3))
    $triBrush = New-Object System.Drawing.SolidBrush($accent)
    $g.FillPath($triBrush, $tri)

    # Lỗ film nhỏ quanh vòng ngoài
    $holeBrush = New-Object System.Drawing.SolidBrush($dark)
    for ($i = 0; $i -lt 8; $i++) {
        $angle = ($i * 45) * [Math]::PI / 180
        $hx = $cx + [Math]::Cos($angle) * ($r * 0.99)
        $hy = $cy + [Math]::Sin($angle) * ($r * 0.99)
        $hs = $diameter * 0.045
        $g.FillEllipse($holeBrush, $hx - $hs / 2, $hy - $hs / 2, $hs, $hs)
    }

    $ringPen.Dispose(); $discBrush.Dispose(); $triBrush.Dispose(); $holeBrush.Dispose(); $tri.Dispose()
}

function Fill-Background($g, [int]$w, [int]$h, [bool]$withGlow) {
    $rect = New-Object System.Drawing.Rectangle(0, 0, $w, $h)
    $brush = New-Object System.Drawing.Drawing2D.LinearGradientBrush(
        $rect,
        [System.Drawing.Color]::FromArgb(255, 27, 32, 48),
        [System.Drawing.Color]::FromArgb(255, 10, 12, 18),
        45)
    $g.FillRectangle($brush, $rect)
    $brush.Dispose()

    if ($withGlow) {
        $glow = New-Object System.Drawing.Drawing2D.GraphicsPath
        $d = [Math]::Min($w, $h) * 0.9
        $glow.AddEllipse(($w - $d) / 2, ($h - $d) / 2, $d, $d)
        $pgb = New-Object System.Drawing.Drawing2D.PathGradientBrush($glow)
        $pgb.CenterColor = [System.Drawing.Color]::FromArgb(42, 255, 216, 117)
        $pgb.SurroundColors = @([System.Drawing.Color]::FromArgb(0, 255, 216, 117))
        $g.FillPath($pgb, $glow)
        $pgb.Dispose(); $glow.Dispose()
    }
}

function Save-Icon([string]$path, [int]$size, [bool]$transparent) {
    $bmp = New-Object System.Drawing.Bitmap($size, $size, [System.Drawing.Imaging.PixelFormat]::Format32bppArgb)
    $g = [System.Drawing.Graphics]::FromImage($bmp)
    $g.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::AntiAlias
    $g.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic

    if ($transparent) {
        $g.Clear([System.Drawing.Color]::Transparent)
        Draw-Logo $g ($size / 2) ($size / 2) ($size * 0.56)
    } else {
        Fill-Background $g $size $size $true
        Draw-Logo $g ($size / 2) ($size / 2) ($size * 0.66)
    }

    $g.Dispose()
    $bmp.Save($path, [System.Drawing.Imaging.ImageFormat]::Png)
    $bmp.Dispose()
    Write-Output ("wrote " + $path)
}

function Save-BackgroundOnly([string]$path, [int]$size) {
    $bmp = New-Object System.Drawing.Bitmap($size, $size, [System.Drawing.Imaging.PixelFormat]::Format32bppArgb)
    $g = [System.Drawing.Graphics]::FromImage($bmp)
    $g.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::AntiAlias
    Fill-Background $g $size $size $true
    $g.Dispose()
    $bmp.Save($path, [System.Drawing.Imaging.ImageFormat]::Png)
    $bmp.Dispose()
    Write-Output ("wrote " + $path)
}

function Save-Splash([string]$path, [int]$size) {
    $bmp = New-Object System.Drawing.Bitmap($size, $size, [System.Drawing.Imaging.PixelFormat]::Format32bppArgb)
    $g = [System.Drawing.Graphics]::FromImage($bmp)
    $g.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::AntiAlias
    $g.TextRenderingHint = [System.Drawing.Text.TextRenderingHint]::AntiAliasGridFit

    $bg = New-Object System.Drawing.SolidBrush([System.Drawing.Color]::FromArgb(255, 10, 12, 18))
    $g.FillRectangle($bg, 0, 0, $size, $size)
    $bg.Dispose()

    $logo = $size * 0.16
    Draw-Logo $g ($size / 2) ($size / 2 - $size * 0.03) $logo

    $font = New-Object System.Drawing.Font("Segoe UI Semibold", ($size * 0.035), [System.Drawing.FontStyle]::Bold, [System.Drawing.GraphicsUnit]::Pixel)
    $textBrush = New-Object System.Drawing.SolidBrush([System.Drawing.Color]::FromArgb(255, 255, 216, 117))
    $fmt = New-Object System.Drawing.StringFormat
    $fmt.Alignment = [System.Drawing.StringAlignment]::Center
    $g.DrawString("CinePhim TV", $font, $textBrush, ($size / 2), ($size / 2 + $size * 0.115), $fmt)

    $font.Dispose(); $textBrush.Dispose(); $fmt.Dispose()
    $g.Dispose()
    $bmp.Save($path, [System.Drawing.Imaging.ImageFormat]::Png)
    $bmp.Dispose()
    Write-Output ("wrote " + $path)
}

function Save-Banner([string]$path, [int]$w, [int]$h) {
    $bmp = New-Object System.Drawing.Bitmap($w, $h, [System.Drawing.Imaging.PixelFormat]::Format32bppArgb)
    $g = [System.Drawing.Graphics]::FromImage($bmp)
    $g.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::AntiAlias
    $g.TextRenderingHint = [System.Drawing.Text.TextRenderingHint]::AntiAliasGridFit

    Fill-Background $g $w $h $true

    $logo = $h * 0.46
    Draw-Logo $g ($w * 0.18) ($h * 0.5) $logo

    $titleFont = New-Object System.Drawing.Font("Segoe UI Semibold", ($h * 0.18), [System.Drawing.FontStyle]::Bold, [System.Drawing.GraphicsUnit]::Pixel)
    $titleBrush = New-Object System.Drawing.SolidBrush([System.Drawing.Color]::FromArgb(255, 255, 255, 255))
    $goldBrush = New-Object System.Drawing.SolidBrush([System.Drawing.Color]::FromArgb(255, 255, 216, 117))
    $subFont = New-Object System.Drawing.Font("Segoe UI", ($h * 0.058), [System.Drawing.FontStyle]::Regular, [System.Drawing.GraphicsUnit]::Pixel)
    $subBrush = New-Object System.Drawing.SolidBrush([System.Drawing.Color]::FromArgb(255, 142, 152, 173))

    $titleX = $w * 0.34
    $titleY = $h * 0.30
    $g.DrawString("CinePhim", $titleFont, $titleBrush, $titleX, $titleY)

    $titleSize = $g.MeasureString("CinePhim", $titleFont)
    $tvFont = New-Object System.Drawing.Font("Segoe UI Semibold", ($h * 0.11), [System.Drawing.FontStyle]::Bold, [System.Drawing.GraphicsUnit]::Pixel)
    $g.DrawString("TV", $tvFont, $goldBrush, ($titleX + $titleSize.Width - $h * 0.015), ($titleY + $h * 0.075))

    $g.DrawString("Phim bộ • Phim lẻ • Smart TV", $subFont, $subBrush, ($titleX + $h * 0.01), ($titleY + $h * 0.24))

    $titleFont.Dispose(); $tvFont.Dispose(); $subFont.Dispose()
    $titleBrush.Dispose(); $goldBrush.Dispose(); $subBrush.Dispose()
    $g.Dispose()
    $bmp.Save($path, [System.Drawing.Imaging.ImageFormat]::Png)
    $bmp.Dispose()
    Write-Output ("wrote " + $path)
}

function Save-Resized([string]$source, [string]$dest, [int]$w, [int]$h) {
    $dir = Split-Path -Parent $dest
    New-Item -ItemType Directory -Force -Path $dir | Out-Null
    $img = [System.Drawing.Image]::FromFile($source)
    $bmp = New-Object System.Drawing.Bitmap($w, $h, [System.Drawing.Imaging.PixelFormat]::Format32bppArgb)
    $g = [System.Drawing.Graphics]::FromImage($bmp)
    $g.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::AntiAlias
    $g.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
    $g.PixelOffsetMode = [System.Drawing.Drawing2D.PixelOffsetMode]::HighQuality
    $g.DrawImage($img, 0, 0, $w, $h)
    $g.Dispose()
    $bmp.Save($dest, [System.Drawing.Imaging.ImageFormat]::Png)
    $bmp.Dispose()
    $img.Dispose()
    Write-Output ("wrote " + $dest)
}

Save-Icon (Join-Path $assets "icon.png") 1024 $false
Save-Icon (Join-Path $assets "icon-foreground.png") 1024 $true
Save-BackgroundOnly (Join-Path $assets "icon-background.png") 1024
Save-Splash (Join-Path $assets "splash.png") 2732
Save-Splash (Join-Path $assets "splash-dark.png") 2732
$banner = Join-Path $assets "banner.png"
Save-Banner $banner 1280 720

# Banner riêng cho launcher Android TV (drawable-mdpi / drawable-xhdpi).
$res = Join-Path $root "android\app\src\main\res"
Save-Resized $banner (Join-Path $res "drawable-mdpi\tv_banner.png") 320 180
Save-Resized $banner (Join-Path $res "drawable-xhdpi\tv_banner.png") 640 360
