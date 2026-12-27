# Opens a workbook in its own hidden Excel, exports it to PDF, and optionally
# records where every cell sits (points, from the sheet's top-left corner).
param(
  [Parameter(Mandatory)] [string] $Workbook,
  [Parameter(Mandatory)] [string] $Pdf,
  [string] $Geometry,
  [string] $Printer,
  [switch] $TickAll
)
$ErrorActionPreference = 'Stop'
$xl = New-Object -ComObject Excel.Application
try {
  $xl.Visible = $false
  $xl.DisplayAlerts = $false
  # The printer has to be chosen before the workbook loads, as it would be for a user.
  if ($Printer) { [void]$xl.Workbooks.Add(); $xl.ActivePrinter = $Printer }
  $wb = $xl.Workbooks.Open($Workbook, 0, $true)
  "printer: $($xl.ActivePrinter)"
  if ($TickAll) {
    foreach ($ws in $wb.Worksheets) { foreach ($s in $ws.Shapes) { if ($s.Type -eq 8 -and $s.FormControlType -eq 1) { $s.ControlFormat.Value = 1 } } }
  }
  if ($Geometry) {
    $out = [ordered]@{}
    foreach ($ws in $wb.Worksheets) {
      $cols = @(); foreach ($c in 1..19) { $cols += [double]$ws.Columns($c).Left }
      $rows = @(); foreach ($r in 1..75) { $rows += [double]$ws.Rows($r).Top }
      $shapes = @(); foreach ($s in $ws.Shapes) {
        $linked = $null; if ($s.Type -eq 8) { try { $linked = $s.ControlFormat.LinkedCell } catch {} }
        $shapes += [ordered]@{ name = $s.Name; type = [int]$s.Type; linked = $linked; x = [double]$s.Left; y = [double]$s.Top; w = [double]$s.Width; h = [double]$s.Height }
      }
      $merges = @(); $seen = @{}
      foreach ($cell in $ws.Range('A1:R72').Cells) {
        if ($cell.MergeCells) { $a = $cell.MergeArea.Address($false, $false); if (-not $seen[$a]) { $seen[$a] = 1; $merges += $a } }
      }
      $out[$ws.Name] = [ordered]@{ area = $ws.PageSetup.PrintArea; paper = $ws.PageSetup.PaperSize; cols = $cols; rows = $rows; merges = $merges; shapes = $shapes }
    }
    [IO.File]::WriteAllText($Geometry, ($out | ConvertTo-Json -Depth 6), (New-Object Text.UTF8Encoding $false))
  }
  $wb.ExportAsFixedFormat(0, $Pdf)
  'paper: ' + (($wb.Worksheets | ForEach-Object { $_.PageSetup.PaperSize }) -join ',')
  $wb.Close($false)
} finally {
  $xl.Quit()
  [void][Runtime.InteropServices.Marshal]::ReleaseComObject($xl)
}
