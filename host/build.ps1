# Construit « Les Baux Kinés » dans dist\Les Baux Kinés\ (+ archive .zip)
# Aucun outil à installer : utilise le compilateur C# fourni avec Windows (.NET Framework 4.8).
$ErrorActionPreference = 'Stop'
$root = Split-Path $PSScriptRoot -Parent
# Dossier de sortie : dist\ (ou $env:LBK_DIST, par ex. si un fichier de dist\ est verrouillé par l'antivirus)
$distName = if ($env:LBK_DIST) { $env:LBK_DIST } else { 'dist' }
$out  = Join-Path $root "$distName\Les Baux Kinés"
$csc  = "$env:WINDIR\Microsoft.NET\Framework64\v4.0.30319\csc.exe"

# Icône .ico (16 à 256 px) générée depuis build\icon.png
$ico = Join-Path $PSScriptRoot 'icon.ico'
if (-not (Test-Path $ico)) {
  Add-Type -AssemblyName System.Drawing
  $src = [System.Drawing.Image]::FromFile((Join-Path $root 'build\icon.png'))
  $pngs = foreach ($s in 16, 24, 32, 48, 64, 128, 256) {
    $bmp = New-Object System.Drawing.Bitmap $s, $s
    $g = [System.Drawing.Graphics]::FromImage($bmp)
    $g.InterpolationMode = 'HighQualityBicubic'; $g.SmoothingMode = 'HighQuality'; $g.PixelOffsetMode = 'HighQuality'
    $g.DrawImage($src, 0, 0, $s, $s); $g.Dispose()
    $ms = New-Object System.IO.MemoryStream; $bmp.Save($ms, [System.Drawing.Imaging.ImageFormat]::Png); $bmp.Dispose()
    ,@($s, $ms.ToArray())
  }
  $src.Dispose()
  $fs = [System.IO.File]::Create($ico); $w = New-Object System.IO.BinaryWriter $fs
  $w.Write([uint16]0); $w.Write([uint16]1); $w.Write([uint16]$pngs.Count)
  $offset = 6 + 16 * $pngs.Count
  foreach ($p in $pngs) {
    $s = $p[0]; $b = if ($s -ge 256) { 0 } else { $s }
    $w.Write([byte]$b); $w.Write([byte]$b); $w.Write([byte]0); $w.Write([byte]0)
    $w.Write([uint16]1); $w.Write([uint16]32); $w.Write([uint32]$p[1].Length); $w.Write([uint32]$offset)
    $offset += $p[1].Length
  }
  foreach ($p in $pngs) { $w.Write([byte[]]$p[1]) }
  $w.Close()
}

# Numéro de version unique (fichier VERSION) partagé par l'application et l'installateur
$version = (Get-Content (Join-Path $PSScriptRoot 'VERSION') -Raw).Trim()
if ($version -notmatch '^\d+\.\d+\.\d+$') { throw "VERSION invalide : $version (format attendu 1.2.3)" }
$obj = Join-Path $PSScriptRoot 'obj'
New-Item -ItemType Directory -Force $obj | Out-Null
$versionCs = Join-Path $obj 'Version.cs'
@"
[assembly: System.Reflection.AssemblyVersion("$version.0")]
[assembly: System.Reflection.AssemblyFileVersion("$version.0")]
namespace LesBauxKines { static class AppVersion { public const string Value = "$version"; } }
"@ | Set-Content $versionCs -Encoding UTF8

$dist = Join-Path $root $distName
New-Item -ItemType Directory -Force $dist | Out-Null
Get-ChildItem $dist -File -Filter 'LesBauxKines-*' | Remove-Item -Force
if (Test-Path $out) { Remove-Item $out -Recurse -Force }
New-Item -ItemType Directory -Force $out | Out-Null
$lib = Join-Path $PSScriptRoot 'lib'

# 1) Application
$exe = Join-Path $out 'Les Baux Kinés.exe'
& $csc /nologo /target:winexe /platform:x64 /optimize+ /codepage:65001 `
  "/out:$exe" "/win32icon:$ico" "/win32manifest:$(Join-Path $PSScriptRoot 'app.manifest')" `
  /r:System.dll /r:System.Core.dll /r:System.Drawing.dll /r:System.Windows.Forms.dll /r:System.Web.Extensions.dll /r:System.Security.dll /r:System.IO.Compression.dll /r:System.IO.Compression.FileSystem.dll `
  "/r:$lib\Microsoft.Web.WebView2.Core.dll" "/r:$lib\Microsoft.Web.WebView2.WinForms.dll" `
  (Join-Path $PSScriptRoot 'Program.cs') (Join-Path $PSScriptRoot 'Reseau.cs') (Join-Path $PSScriptRoot 'Mobile.cs') (Join-Path $PSScriptRoot 'Mdns.cs') (Join-Path $PSScriptRoot 'Relais.cs') $versionCs
if ($LASTEXITCODE -ne 0) { throw 'Échec de la compilation de l''application' }
Copy-Item (Join-Path $PSScriptRoot 'App.config') "$exe.config"
Copy-Item "$lib\Microsoft.Web.WebView2.Core.dll", "$lib\Microsoft.Web.WebView2.WinForms.dll", "$lib\WebView2Loader.dll" $out
Copy-Item (Join-Path $root 'renderer') (Join-Path $out 'renderer') -Recurse
Copy-Item (Join-Path $root 'mobile') (Join-Path $out 'mobile') -Recurse
# Manuels ouverts depuis Paramètres › Aide et tutoriels
New-Item -ItemType Directory -Force (Join-Path $out 'docs') | Out-Null
Copy-Item (Join-Path $root 'docs\*.pdf') (Join-Path $out 'docs')

# 2) Installateur : l'application est embarquée (payload.zip) dans un seul .exe
$payload = Join-Path $obj 'payload.zip'
if (Test-Path $payload) { Remove-Item $payload -Force }
Compress-Archive -Path (Join-Path $out '*') -DestinationPath $payload
$setup = Join-Path $dist "LesBauxKines-Installation-$version.exe"
& $csc /nologo /target:winexe /platform:anycpu /optimize+ /codepage:65001 `
  "/out:$setup" "/win32icon:$ico" "/win32manifest:$(Join-Path $PSScriptRoot 'setup.manifest')" `
  "/resource:$payload,payload.zip" "/resource:$(Join-Path $root 'build\icon.png'),icon.png" `
  /r:System.dll /r:System.Core.dll /r:System.Drawing.dll /r:System.Windows.Forms.dll /r:System.IO.Compression.dll /r:System.IO.Compression.FileSystem.dll /r:System.Management.dll `
  (Join-Path $PSScriptRoot 'Setup.cs') $versionCs
if ($LASTEXITCODE -ne 0) { throw 'Échec de la compilation de l''installateur' }

# 3) Version portable (dossier zippé)
$zip = Join-Path $dist "LesBauxKines-portable-$version.zip"
Compress-Archive -Path $out -DestinationPath $zip

'Version {0}' -f $version
'  Installateur : {0}  ({1:N1} Mo)' -f $setup, ((Get-Item $setup).Length / 1MB)
'  Portable     : {0}  ({1:N1} Mo)' -f $zip, ((Get-Item $zip).Length / 1MB)
