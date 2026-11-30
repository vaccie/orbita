# Orbita - helper nativo (processo PowerShell sempre attivo, comandi JSON su stdin/stdout)
$ErrorActionPreference = 'SilentlyContinue'
[Console]::OutputEncoding = [Text.Encoding]::UTF8
[Console]::InputEncoding = [Text.Encoding]::UTF8

Add-Type -TypeDefinition @"
using System;
using System.Runtime.InteropServices;
using System.Text;
public static class OrbitaWin {
  [DllImport("user32.dll")] public static extern IntPtr GetForegroundWindow();
  [DllImport("user32.dll", CharSet=CharSet.Unicode)] static extern int GetClassName(IntPtr h, StringBuilder s, int n);
  [DllImport("user32.dll", CharSet=CharSet.Unicode)] static extern int GetWindowText(IntPtr h, StringBuilder s, int n);
  public static string Cls(IntPtr h){ var s=new StringBuilder(256); GetClassName(h,s,256); return s.ToString(); }
  public static string Title(IntPtr h){ var s=new StringBuilder(512); GetWindowText(h,s,512); return s.ToString(); }
}
"@

$shell = New-Object -ComObject Shell.Application

function Get-Items($doc) {
  $out = @()
  foreach ($it in @($doc.SelectedItems())) { if ($it.Path) { $out += $it.Path } }
  return ,$out
}

function Get-Selection {
  $fg = [OrbitaWin]::GetForegroundWindow()
  $cls = [OrbitaWin]::Cls($fg)
  $title = [OrbitaWin]::Title($fg)
  $paths = @(); $folder = $null
  if ($cls -eq 'CabinetWClass' -or $cls -eq 'ExploreWClass') {
    $cands = @()
    foreach ($w in $shell.Windows()) { if ([int64]$w.HWND -eq [int64]$fg) { $cands += $w } }
    $pick = $null
    if ($cands.Count -gt 1) {
      # Windows 11 con le schede: la scheda attiva ha il nome uguale al titolo della finestra
      foreach ($c in $cands) { if ($title -and $c.LocationName -and $title.StartsWith($c.LocationName)) { $pick = $c; break } }
    }
    if (-not $pick -and $cands.Count -gt 0) { $pick = $cands[0] }
    if ($pick) { $paths = Get-Items $pick.Document; $folder = $pick.Document.Folder.Self.Path }
  } elseif ($cls -eq 'Progman' -or $cls -eq 'WorkerW') {
    $loc = 0; $hw = 0
    $d = $shell.Windows().FindWindowSW([ref]$loc, [ref]$loc, 8, [ref]$hw, 1)
    if ($d) { $paths = Get-Items $d.Document; $folder = $d.Document.Folder.Self.Path }
  }
  return @{ cls = $cls; title = $title; paths = @($paths); folder = $folder }
}

while ($true) {
  $line = [Console]::In.ReadLine()
  if ($line -eq $null) { break }
  if (-not $line.Trim()) { continue }
  $req = $line | ConvertFrom-Json
  $res = @{ id = $req.id; ok = $true; data = $null }
  try {
    switch ($req.cmd) {
      'sel'       { $res.data = Get-Selection }
      'ping'      { $res.data = 'pong' }
      default     { $res.ok = $false; $res.data = "comando sconosciuto: $($req.cmd)" }
    }
  } catch { $res.ok = $false; $res.data = "$_" }
  [Console]::Out.WriteLine(($res | ConvertTo-Json -Compress -Depth 5))
  [Console]::Out.Flush()
}
