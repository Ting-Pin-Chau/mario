param([string]$Zig = "zig")
$ErrorActionPreference = "Stop"
Push-Location $PSScriptRoot
try {
    $sources = @("main.c") + @(Get-ChildItem ./c/*.c | ForEach-Object { $_.FullName })
    $objects = @()
    foreach ($source in $sources) {
        $obj = Join-Path ([IO.Path]::GetTempPath()) ([IO.Path]::GetRandomFileName() + ".o")
        $objects += $obj
        & $Zig cc -target wasm32-freestanding -std=c17 -O3 -ffp-contract=off -Wall -Werror -c $source -o $obj
        if ($LASTEXITCODE -ne 0) { throw "C compilation failed for $source" }
    }
    & $Zig wasm-ld --no-entry --export-memory --allow-undefined --strip-all @objects -o game.wasm
    if ($LASTEXITCODE -ne 0) { throw "WebAssembly link failed" }
    $encoded = [Convert]::ToBase64String([IO.File]::ReadAllBytes((Resolve-Path game.wasm).Path))
    $js = "// Generated from main.c and c/*.c by build.ps1. Do not edit.`nconst gameBinary = Uint8Array.from(atob('$encoded'), c => c.charCodeAt(0));"
    Set-Content js/binary.js $js -Encoding ascii
} finally {
    foreach ($obj in $objects) {
        if (Test-Path -LiteralPath $obj) { Remove-Item -LiteralPath $obj }
    }
    Pop-Location
}
