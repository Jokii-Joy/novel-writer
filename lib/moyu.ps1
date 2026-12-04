param(
  [Parameter(Mandatory = $true)][string]$In,
  [Parameter(Mandatory = $true)][string]$Out,
  [string]$Title = '文档1 - Word',
  # R223: the caret the manuscript had when the strip was opened. -1 means there
  # was no caret to inherit (opened from the shelf) and the strip starts at the end.
  [int]$Caret = -1,
  # R231: the typeface/size of the writing page, so the strip does not slip back
  # to Word's 仿宋. Font is a CSS family stack; FontSize is in DIPs (= px @96dpi).
  [string]$Font = '',
  [double]$FontSize = 20,
  # R236: the host asks us to close through this sentinel (instead of killing
  # the process) so Add_Closing can flush the characters typed since the last
  # 280ms tick. Missing/empty means "no graceful close requested".
  [string]$StopFile = '',
  # R239: 宿主进程号；宿主一消失，纸条自己关掉，不留在桌面上当孤儿。
  [string]$OwnerPid = '',
  # R239: 宿主下次启动会读的待恢复草稿路径（moyu-pending.json）。
  [string]$PendingFile = '',
  [string]$ChapterId = '',
  [string]$NovelId = '',
  [switch]$SelfTest
)

$ErrorActionPreference = 'Stop'

# R231b: a host process started before this build still calls the strip without
# -Font/-FontSize, which made the strip look "locked" (it kept the XAML 仿宋).
# When the caller hands us nothing, read the editor's saved settings directly so
# a client update takes effect on the next strip open even before DSH restarts.
if ([string]::IsNullOrWhiteSpace($Font)) {
  try {
    $dshHome = if ($env:DSH_HOME) { $env:DSH_HOME } else { Join-Path $env:USERPROFILE '.dsh' }
    $statePath = Join-Path (Join-Path $dshHome 'novel-writer') 'client-state.json'
    if (Test-Path -LiteralPath $statePath) {
      $state = Get-Content -LiteralPath $statePath -Raw -Encoding UTF8 | ConvertFrom-Json
      if ($state.settings) {
        if ($state.settings.fontFamily) { $Font = [string]$state.settings.fontFamily }
        if ($state.settings.fontSize) { $FontSize = [double]$state.settings.fontSize }
      }
    }
  } catch { }
}

Add-Type -AssemblyName PresentationFramework
Add-Type -AssemblyName PresentationCore
Add-Type -AssemblyName WindowsBase

# R231: the editor stores a CSS stack such as
#   "Noto Serif SC","Source Han Serif SC","Songti SC",serif
# WPF accepts a comma-separated FontFamily list too, but not CSS generics such
# as `serif`; map those to a font Windows actually ships, and strip quotes.
function ConvertTo-WpfFont([string]$css) {
  if ([string]::IsNullOrWhiteSpace($css)) { return $null }
  $generic = @{
    'serif' = 'SimSun'; 'sans-serif' = 'Microsoft YaHei'; 'monospace' = 'Consolas';
    'system-ui' = 'Microsoft YaHei UI'; 'ui-serif' = 'SimSun'; 'ui-sans-serif' = 'Microsoft YaHei'
  }
  $names = @()
  foreach ($part in ($css -split ',')) {
    $name = $part.Trim().Trim('"').Trim("'").Trim()
    if (-not $name) { continue }
    $lower = $name.ToLowerInvariant()
    if ($generic.ContainsKey($lower)) { $name = $generic[$lower] }
    $names += $name
  }
  if ($names.Count -eq 0) { return $null }
  try { return [System.Windows.Media.FontFamily]::new(($names -join ', ')) } catch { return $null }
}

# R223: 摸鱼模式打开时把宿主藏到后台。The window to hide is whatever was in front
# when the strip was spawned — the writer had just clicked the dock button in the
# DSH window. Captured before the WPF window exists, so it can never be the strip
# itself. ShowWindowAsync never blocks on the other thread's message loop.
# R228: SW_HIDE (0), not SW_MINIMIZE (6): the host keeps running without a taskbar
# button; the DSH tray icon is the way back.
$win32 = @'
using System;
using System.Runtime.InteropServices;
public static class NwMoyuWin {
  [DllImport("user32.dll")] public static extern IntPtr GetForegroundWindow();
  [DllImport("user32.dll")] public static extern bool ShowWindowAsync(IntPtr hWnd, int nCmdShow);
  [DllImport("user32.dll")] public static extern bool IsIconic(IntPtr hWnd);
  [DllImport("user32.dll")] public static extern bool IsWindow(IntPtr hWnd);
  [DllImport("user32.dll")] public static extern uint GetWindowThreadProcessId(IntPtr hWnd, out uint pid);
  [DllImport("user32.dll")] public static extern bool SetWindowPos(IntPtr hWnd, IntPtr after, int x, int y, int cx, int cy, uint flags);
  public static readonly IntPtr HWND_TOPMOST = new IntPtr(-1);
  public static readonly IntPtr HWND_BOTTOM = new IntPtr(1);
}
'@
Add-Type -TypeDefinition $win32
$script:hostWindow = [NwMoyuWin]::GetForegroundWindow()
[uint32]$hostPid = 0
[NwMoyuWin]::GetWindowThreadProcessId($script:hostWindow, [ref]$hostPid) | Out-Null
$script:hostPid = $hostPid
$script:hostTucked = $false
$script:stripHandle = [IntPtr]::Zero

# R239: 宿主进程还在不在。空/非法值表示旧宿主没传（页面只更新了一半），
# 这时不做孤儿检测，保持 R236 的行为。
$script:ownerPid = 0
$ownerParsed = 0
if (-not [string]::IsNullOrWhiteSpace($OwnerPid)) {
  if ([int]::TryParse($OwnerPid, [ref]$ownerParsed) -and $ownerParsed -gt 0) { $script:ownerPid = $ownerParsed }
}
$script:ownerStartAt = [DateTime]::UtcNow
$script:orphanSaved = $false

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

# R231: use the manuscript's typography. TextBox has no LineHeight property, so
# the WPF strip can follow family and size; the HTML/PiP strips also get leading.
if ($FontSize -gt 0) { $box.FontSize = [Math]::Max(8, [Math]::Min(72, $FontSize)) }
$wpfFont = ConvertTo-WpfFont $Font
if ($wpfFont) { $box.FontFamily = $wpfFont }

$utf8 = New-Object System.Text.UTF8Encoding($false)
$box.Text = [IO.File]::ReadAllText($In, $utf8)
if ($Title) { $win.Title = $Title }

# R232: the strip is a two-line window, not a fixed 97.5px rectangle. Measure the
# actual line box of the current typeface/size and size the window to exactly two
# lines plus the TextBox's 14+10 padding. Without this a 21px Noto strip showed
# two lines and a sliver of a third, and a 42px one clipped the second line.
try {
  $typeface = New-Object System.Windows.Media.Typeface($box.FontFamily, $box.FontStyle, $box.FontWeight, $box.FontStretch)
  $probe = New-Object System.Windows.Media.FormattedText(([string][char]0x6D4B), [System.Globalization.CultureInfo]::CurrentUICulture, [System.Windows.FlowDirection]::LeftToRight, $typeface, [double]$box.FontSize, [System.Windows.Media.Brushes]::Black, 1.0)
  $lineHeight = [double]$probe.Height
  if ($lineHeight -gt 0) { $win.Height = [Math]::Round($lineHeight * 2 + 24, 2) }
} catch {
  # keep the XAML default if the font cannot be measured
}

if ($SelfTest) {
  [IO.File]::WriteAllText($Out, $box.Text, $utf8)
  exit 0
}

$area = [System.Windows.SystemParameters]::WorkArea
# A4 is 210mm (794 DIP); the writer asked for something a little narrower.
$win.Width = [Math]::Min(640, [Math]::Max(480, $area.Width - 40))
$win.Left = [Math]::Round($area.Left + ($area.Width - $win.Width) / 2)
$win.Top = [Math]::Round($area.Bottom - $win.Height - 40)

# R235: WPS / Microsoft Office sit *under* the strip; every other app sits over
# it. The writer means z-order, not screen coordinates: while writing in Word
# the strip stays on top, but as soon as another app comes forward the strip is
# pushed to the bottom of the z-order so it never blocks the view. (R234 first
# read this as "top / bottom edge of the window"; that is not what was wanted.)
function Get-NwForegroundProcess([IntPtr]$Hwnd) {
  [uint32]$procId = 0
  [NwMoyuWin]::GetWindowThreadProcessId($Hwnd, [ref]$procId) | Out-Null
  try { return [string](Get-Process -Id $procId -ErrorAction Stop).ProcessName.ToLowerInvariant() } catch { return '' }
}

function Set-NwStripLayer([string]$processName) {
  $office = $processName -match '^(wps|wpp|et|wpspdf|wpsoffice|winword|excel|powerpnt|outlook|olk|onenote|msaccess|mspub|visio)$'
  if ($office) {
    if ($script:stripLayer -ne 'top') {
      $win.Topmost = $true
      [NwMoyuWin]::SetWindowPos($script:stripHandle, [NwMoyuWin]::HWND_TOPMOST, 0, 0, 0, 0, 0x13) | Out-Null
      $script:stripLayer = 'top'
    }
  } else {
    if ($script:stripLayer -ne 'bottom') {
      $win.Topmost = $false
      [NwMoyuWin]::SetWindowPos($script:stripHandle, [NwMoyuWin]::HWND_BOTTOM, 0, 0, 0, 0, 0x13) | Out-Null
      $script:stripLayer = 'bottom'
    }
  }
}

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

# R235: poll the foreground app. 400ms is invisible to the eye; Office/WPS
# keeps the strip on top, anything else sends it behind every window, and the
# DSH host coming forward closes it.
$track = New-Object System.Windows.Threading.DispatcherTimer
$track.Interval = [TimeSpan]::FromMilliseconds(400)
$script:stripSeen = $false
$script:stripLayer = 'top'
$track.Add_Tick({
  try {
    if ($script:stripHandle -eq [IntPtr]::Zero) {
      $helper = [System.Windows.Interop.WindowInteropHelper]::new($win)
      $script:stripHandle = $helper.Handle
    }
    $fg = [NwMoyuWin]::GetForegroundWindow()
    if ($fg -eq [IntPtr]::Zero) { return }
    if ($fg -eq $script:stripHandle) {
      $script:stripSeen = $true
      return
    }
    [uint32]$fgPid = 0
    [NwMoyuWin]::GetWindowThreadProcessId($fg, [ref]$fgPid) | Out-Null
    # Only honour the host after the strip itself has held the keyboard once;
    # otherwise a slow SW_HIDE could make the first tick see the still-focused
    # host and close the strip immediately.
    if ($script:stripSeen -and $script:hostPid -ne 0 -and $fgPid -eq $script:hostPid) {
      $win.Close()
      return
    }
    $name = Get-NwForegroundProcess $fg
    if (-not $name) { return }
    Set-NwStripLayer $name
  } catch { }
})
$track.Start()

# R239: 宿主进程没了，纸条不能变成永远置顶的孤儿。插件宿主是纸条的父进程，
# 宿主崩溃/被结束时 Windows 不会连带结束子进程；最后敲的字也只留在
# %TEMP%/nw-moyu-*/out.txt，宿主重启后客户端再也找不到。每 500ms 查一次父
# 进程，确认消失后先把草稿写进宿主的 pending 文件（客户端下次启动会恢复并
# 写回章节），再走正常关闭流程（Add_Closing 仍会 flush 一次）。
function Save-NwPendingDraft {
  if ([string]::IsNullOrWhiteSpace($PendingFile) -or [string]::IsNullOrWhiteSpace($ChapterId)) { return }
  try {
    $now = [long][DateTimeOffset]::UtcNow.ToUnixTimeMilliseconds()
    $payload = [ordered]@{
      text = [string]$box.Text
      chapterId = $ChapterId
      novelId = $NovelId
      title = [string]$win.Title
      at = $now
      revision = $now
    }
    $dir = Split-Path -Parent $PendingFile
    if ($dir -and -not (Test-Path -LiteralPath $dir)) {
      New-Item -ItemType Directory -Path $dir -Force | Out-Null
    }
    [IO.File]::WriteAllText($PendingFile, ($payload | ConvertTo-Json -Compress), $utf8)
  } catch { }
}

if ($script:ownerPid -gt 0) {
  $ownerWatch = New-Object System.Windows.Threading.DispatcherTimer
  $ownerWatch.Interval = [TimeSpan]::FromMilliseconds(500)
  $ownerWatch.Add_Tick({
    try {
      if ($null -ne (Get-Process -Id $script:ownerPid -ErrorAction SilentlyContinue)) { return }
      # 启动瞬间宿主可能还在初始化：给 1.5s 宽限，别把自己关掉。
      $age = ([DateTime]::UtcNow - $script:ownerStartAt).TotalMilliseconds
      if ($age -lt 1500 -or $script:orphanSaved) { return }
      $script:orphanSaved = $true
      $ownerWatch.Stop()
      Save-NwPendingDraft
      $track.Stop()
      $win.Close()
    } catch { }
  })
  $ownerWatch.Start()
}

# R236: closing from the host must run Add_Closing (which flushes the TextBox).
# Killing the process skipped it and lost however much had been typed since the
# last 280ms tick. The host writes this sentinel, waits briefly, then falls back
# to kill only if we failed to close.
if (-not [string]::IsNullOrWhiteSpace($StopFile)) {
  $stopWatch = New-Object System.Windows.Threading.DispatcherTimer
  $stopWatch.Interval = [TimeSpan]::FromMilliseconds(120)
  $stopWatch.Add_Tick({
    try {
      if (-not (Test-Path -LiteralPath $StopFile)) { return }
      $stopWatch.Stop()
      $track.Stop()
      $win.Close()
    } catch { }
  })
  $stopWatch.Start()
}

$win.Add_Closing({
  $track.Stop()
  & $save
  # R239: 关窗就停掉孤儿检测，避免退出瞬间再触发一次回落写盘。
  if ($null -ne $ownerWatch) { $ownerWatch.Stop() }
  # R223b: 关纸条只关纸条。用户的原话是「按 ESC 只让摸鱼框消失，不要弹出宿主窗口」，
  # 所以这里**不**还原宿主：它留在后台，等用户自己点托盘图标回来。
  # R228: 宿主现在用 SW_HIDE 藏到后台（不是最小化），任务栏不再留按钮。
})
$box.Add_PreviewKeyDown({
  param($sender, $e)
  # R233: Tab must indent, not move focus out of the strip. The editor's Tab is
  # two full-width spaces; use char codes so the no-BOM script survives PS 5.1.
  if ($e.Key -eq [System.Windows.Input.Key]::Tab -and $e.KeyboardDevice.Modifiers -eq [System.Windows.Input.ModifierKeys]::None) {
    $e.Handled = $true
    $pad = ([string][char]0x3000) + ([string][char]0x3000)
    $startAt = $box.CaretIndex
    $box.SelectedText = $pad
    $box.CaretIndex = $startAt + $pad.Length
    return
  }
  if ($e.Key -eq [System.Windows.Input.Key]::Escape) {
    $e.Handled = $true
    $win.Close()
  }
})
$drag.Add_MouseLeftButtonDown({ $win.DragMove() })

# R223: drop the caret where the manuscript had it. CaretIndex needs the box laid
# out (Loaded), and ScrollToLine wants the same: leave two lines of context above
# the caret so the writer opens mid-thought rather than on a single stranded line.
# R230: the strip always opens at the end of the chapter, so the common path is
# ScrollToEnd() — the last line sits at the bottom edge, right under the caret.
$win.Add_Loaded({
  $len = $box.Text.Length
  $at = $len
  if ($Caret -ge 0 -and $Caret -le $len) { $at = $Caret }
  $box.CaretIndex = $at
  $box.Focus() | Out-Null
  # R230b: the last visible character, not the final newline, is "the end".
  $tail = $box.Text.Substring($at)
  if ($tail.Trim().Length -eq 0) {
    $box.ScrollToEnd()
  } else {
    try {
      $line = $box.GetLineIndexFromCharacterIndex($at)
      if ($line -ge 0) { $box.ScrollToLine([Math]::Max(0, $line - 2)) }
    } catch { }
  }
  # R223: ask for the foreground here; the tuck itself waits for Add_Activated —
  # at Loaded time Activate() can still fail, and hiding the host while it is
  # still the foreground window hands the keyboard to some other program.
  try { $win.Activate() | Out-Null } catch { }
  $box.Focus() | Out-Null
})
$win.Add_Activated({
  # R223c: only take the host away once this window really owns the foreground,
  # then put the caret back in the box (the activation shuffle can drop it).
  # R228: SW_HIDE (0) — the host keeps running in the background instead of
  # sitting minimized on the taskbar; the DSH tray icon brings it back.
  if (-not $script:hostTucked -and $script:hostWindow -ne [IntPtr]::Zero) {
    try {
      if ([NwMoyuWin]::IsWindow($script:hostWindow)) {
        [NwMoyuWin]::ShowWindowAsync($script:hostWindow, 0) | Out-Null
      }
    } catch { }
    $script:hostTucked = $true
    $box.Focus() | Out-Null
    # R230: focusing after the host tuck can nudge the view; keep the end of the
    # chapter (and the caret after the last punctuation) at the bottom edge.
    $tail = $box.Text.Substring($box.CaretIndex)
    if ($tail.Trim().Length -eq 0) {
      $box.ScrollToEnd()
    }
  }
})

$win.ShowDialog() | Out-Null
