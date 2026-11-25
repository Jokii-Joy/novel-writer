param(
  [Parameter(Mandatory = $true)][string]$In,
  [Parameter(Mandatory = $true)][string]$Out,
  [string]$Title = '文档1 - Word',
  # R223: the caret the manuscript had when the strip was opened. -1 means there
  # was no caret to inherit (opened from the shelf) and the strip starts at the end.
  [int]$Caret = -1,
  [switch]$SelfTest
)

$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName PresentationFramework
Add-Type -AssemblyName PresentationCore
Add-Type -AssemblyName WindowsBase

# R223: 摸鱼模式打开时把宿主最小化。The window to hide is whatever was in front
# when the strip was spawned — the writer had just clicked the dock button in the
# DSH window. Captured before the WPF window exists, so it can never be the strip
# itself. ShowWindowAsync never blocks on the other thread's message loop.
$win32 = @'
using System;
using System.Runtime.InteropServices;
public static class NwMoyuWin {
  [DllImport("user32.dll")] public static extern IntPtr GetForegroundWindow();
  [DllImport("user32.dll")] public static extern bool ShowWindowAsync(IntPtr hWnd, int nCmdShow);
  [DllImport("user32.dll")] public static extern bool IsIconic(IntPtr hWnd);
  [DllImport("user32.dll")] public static extern bool IsWindow(IntPtr hWnd);
}
'@
Add-Type -TypeDefinition $win32
$script:hostWindow = [NwMoyuWin]::GetForegroundWindow()
$script:hostTucked = $false

$xaml = @'
<Window xmlns="http://schemas.microsoft.com/winfx/2006/xaml/presentation"
        xmlns:x="http://schemas.microsoft.com/winfx/2006/xaml"
        Title="Word" WindowStyle="None" ResizeMode="NoResize" Topmost="True"
        ShowInTaskbar="False" Background="White" Width="640" Height="97.5"
        WindowStartupLocation="Manual" AllowsTransparency="False">
  <Grid>
    <TextBox x:Name="Box" Margin="0" Padding="20,14,20,10" BorderThickness="0"
             Background="White" Foreground="#111111"
             FontFamily="FangSong, 仿宋, FangSong_GB2312, SimSun"
             FontSize="21.33" TextWrapping="Wrap" AcceptsReturn="True"
             VerticalScrollBarVisibility="Hidden" HorizontalScrollBarVisibility="Disabled"
             SpellCheck.IsEnabled="False" />
    <Border x:Name="DragBar" Height="12" VerticalAlignment="Top"
            Background="#01FFFFFF" />
  </Grid>
</Window>
'@

$doc = New-Object System.Xml.XmlDocument
$doc.LoadXml($xaml)
$reader = New-Object System.Xml.XmlNodeReader $doc
$win = [Windows.Markup.XamlReader]::Load($reader)
$box = $win.FindName('Box')
$drag = $win.FindName('DragBar')

$utf8 = New-Object System.Text.UTF8Encoding($false)
$box.Text = [IO.File]::ReadAllText($In, $utf8)
if ($Title) { $win.Title = $Title }

if ($SelfTest) {
  [IO.File]::WriteAllText($Out, $box.Text, $utf8)
  exit 0
}

$area = [System.Windows.SystemParameters]::WorkArea
# A4 is 210mm (794 DIP); the writer asked for something a little narrower.
$win.Width = [Math]::Min(640, [Math]::Max(480, $area.Width - 40))
$win.Left = [Math]::Round($area.Left + ($area.Width - $win.Width) / 2)
$win.Top = [Math]::Round($area.Bottom - $win.Height - 40)

$save = {
  try { [IO.File]::WriteAllText($Out, $box.Text, $utf8) } catch { }
}
$script:last = $box.Text
$timer = New-Object System.Windows.Threading.DispatcherTimer
# R222: the manuscript mirrors this buffer live, so the strip flushes on a
# short timer instead of only at close (700ms made the editor trail a whole
# clause behind). The write is small and gated by a text comparison.
$timer.Interval = [TimeSpan]::FromMilliseconds(280)
$timer.Add_Tick({
  if ($box.Text -ne $script:last) {
    $script:last = $box.Text
    & $save
  }
})
$timer.Start()

$win.Add_Closing({
  & $save
  # R223b: 关纸条只关纸条。用户的原话是「按 ESC 只让摸鱼框消失，不要弹出宿主窗口」，
  # 所以这里**不**还原宿主：它保持最小化，等用户自己点回任务栏。
})
$box.Add_PreviewKeyDown({
  param($sender, $e)
  if ($e.Key -eq [System.Windows.Input.Key]::Escape) {
    $e.Handled = $true
    $win.Close()
  }
})
$drag.Add_MouseLeftButtonDown({ $win.DragMove() })

# R223: drop the caret where the manuscript had it. CaretIndex needs the box laid
# out (Loaded), and ScrollToLine wants the same: leave two lines of context above
# the caret so the writer opens mid-thought rather than on a single stranded line.
$win.Add_Loaded({
  $len = $box.Text.Length
  $at = $len
  if ($Caret -ge 0 -and $Caret -le $len) { $at = $Caret }
  $box.CaretIndex = $at
  try {
    $line = $box.GetLineIndexFromCharacterIndex($at)
    if ($line -ge 0) { $box.ScrollToLine([Math]::Max(0, $line - 2)) }
  } catch { }
  $box.Focus() | Out-Null
  # R223: ask for the foreground here; the tuck itself waits for Add_Activated —
  # at Loaded time Activate() can still fail, and minimizing the host while it is
  # still the foreground window hands the keyboard to some other program.
  try { $win.Activate() | Out-Null } catch { }
  $box.Focus() | Out-Null
})
$win.Add_Activated({
  # R223c: only take the host away once this window really owns the foreground,
  # then put the caret back in the box (the activation shuffle can drop it).
  if (-not $script:hostTucked -and $script:hostWindow -ne [IntPtr]::Zero) {
    try {
      if ([NwMoyuWin]::IsWindow($script:hostWindow) -and -not [NwMoyuWin]::IsIconic($script:hostWindow)) {
        [NwMoyuWin]::ShowWindowAsync($script:hostWindow, 6) | Out-Null
      }
    } catch { }
    $script:hostTucked = $true
    $box.Focus() | Out-Null
  }
})

$win.ShowDialog() | Out-Null
