# Publie une nouvelle version sur GitHub (les applications installées la proposeront au démarrage)
#   1. Changer le numéro dans host\VERSION
#   2. Décrire les nouveautés dans CHANGELOG.md, sous « ## <version> » (texte affiché aux utilisateurs)
#   3. Commiter, puis lancer :  powershell -ExecutionPolicy Bypass -File host\release.ps1
$ErrorActionPreference = 'Stop'
$root = Split-Path $PSScriptRoot -Parent
Set-Location $root
$version = (Get-Content (Join-Path $PSScriptRoot 'VERSION') -Raw).Trim()

$changelog = [IO.File]::ReadAllText((Join-Path $root 'CHANGELOG.md'), [Text.Encoding]::UTF8)
$m = [regex]::Match($changelog, "(?ms)^## $([regex]::Escape($version))[^\n]*\n(.*?)(?=^## |\z)")
if (-not $m.Success -or -not $m.Groups[1].Value.Trim()) { throw "Ajoutez une section « ## $version » dans CHANGELOG.md" }
$notes = $m.Groups[1].Value.Trim()

if (git status --porcelain) { throw 'Des modifications ne sont pas commitées : commitez-les avant de publier.' }
git fetch --tags --quiet
if (git tag --list "v$version") { throw "La version $version existe déjà : changez host\VERSION." }

& (Join-Path $PSScriptRoot 'build.ps1')
$distName = if ($env:LBK_DIST) { $env:LBK_DIST } else { 'dist' }
$setup = Join-Path $root "$distName\LesBauxKines-Installation-$version.exe"
$zip = Join-Path $root "$distName\LesBauxKines-portable-$version.zip"

git tag "v$version"
git push origin HEAD --tags --quiet
$nf = Join-Path $env:TEMP "lbk-notes-$version.md"
[IO.File]::WriteAllText($nf, $notes, (New-Object Text.UTF8Encoding $false))
gh release create "v$version" $setup $zip --title "Les Baux Kinés $version" --notes-file $nf
Remove-Item $nf
"Version $version publiée."
