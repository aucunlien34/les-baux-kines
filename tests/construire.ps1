# Compile l'application de test (jamais l'installateur) dans %LBK_TESTS%\app, sinon %TEMP%\lbk-tests\app
$ErrorActionPreference = 'Stop'
$racine = Split-Path $PSScriptRoot; $h = "$racine\host"; $lib = "$h\lib"
$base = if ($env:LBK_TESTS) { $env:LBK_TESTS } else { Join-Path $env:TEMP 'lbk-tests' }
$out = Join-Path $base "app\Les Baux Kin$([char]0xE9)s"; $exe = Join-Path $out "Les Baux Kin$([char]0xE9)s.exe"
$ver = (Get-Content "$h\VERSION" -Raw).Trim()
if (Test-Path $out) { Remove-Item $out -Recurse -Force }
New-Item -ItemType Directory -Force $out | Out-Null
$vcs = Join-Path $base 'Version.cs'
"[assembly: System.Reflection.AssemblyVersion(`"$ver.0`")]`n[assembly: System.Reflection.AssemblyFileVersion(`"$ver.0`")]`nnamespace LesBauxKines { static class AppVersion { public const string Value = `"$ver`"; } }" | Set-Content $vcs -Encoding UTF8
$refs = 'System', 'System.Core', 'System.Drawing', 'System.Windows.Forms', 'System.Web.Extensions', 'System.Security', 'System.IO.Compression', 'System.IO.Compression.FileSystem' | ForEach-Object { "/r:$_.dll" }
# icon.ico est créée par host/build.ps1 : absente d'un dépôt fraîchement cloné
$icone = if (Test-Path "$h\icon.ico") { "/win32icon:$h\icon.ico" } else { @() }
& "$env:WINDIR\Microsoft.NET\Framework64\v4.0.30319\csc.exe" /nologo /define:ESSAI /target:winexe /platform:x64 /optimize+ /codepage:65001 "/out:$exe" $icone "/win32manifest:$h\app.manifest" $refs "/r:$lib\Microsoft.Web.WebView2.Core.dll" "/r:$lib\Microsoft.Web.WebView2.WinForms.dll" "$h\Program.cs" "$h\Reseau.cs" "$h\Mobile.cs" "$h\Mdns.cs" "$h\Relais.cs" $vcs
if ($LASTEXITCODE -ne 0) { throw 'compilation' }
Copy-Item "$h\App.config" "$exe.config"
Copy-Item "$lib\Microsoft.Web.WebView2.Core.dll", "$lib\Microsoft.Web.WebView2.WinForms.dll", "$lib\WebView2Loader.dll" $out
Copy-Item "$racine\renderer", "$racine\mobile" $out -Recurse
New-Item -ItemType Directory -Force "$out\docs" | Out-Null
Copy-Item "$racine\docs\*.pdf" "$out\docs"
"Application de test $ver : $out"
