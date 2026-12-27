# Re-exports the blank template through Excel and records where everything prints.
# Run after tools/make-template.mjs. Needs Windows, Excel and Python with PyMuPDF.
$ErrorActionPreference = 'Stop'
$root = Split-Path $PSScriptRoot -Parent
$tmp = Join-Path ([IO.Path]::GetTempPath()) "pds-assets"
New-Item -ItemType Directory -Force $tmp | Out-Null
$job = { param($root, $tmp, $name, $opt) & "$root\tools\excel-export.ps1" -Workbook "$root\src\assets\template.xlsx" -Pdf "$tmp\$name.pdf" @opt }
$jobs = @(
  Start-Job $job -ArgumentList $root, $tmp, 'blank', @{ Geometry = "$tmp\geom.json" }
  Start-Job $job -ArgumentList $root, $tmp, 'ticked', @{ TickAll = $true }
)
$jobs | Wait-Job | Receive-Job | Out-Null
$jobs | Remove-Job
[IO.File]::WriteAllText("$tmp\cells.json", (node "$root\tools\list-cells.mjs"))
python "$root\tools\make-geometry.py" "$tmp\blank.pdf" "$tmp\ticked.pdf" "$tmp\geom.json" "$tmp\cells.json"
python "$root\tools\make-pages.py"
python "$root\tools\measure-borders.py" "$root\src\assets\blank.pdf"
