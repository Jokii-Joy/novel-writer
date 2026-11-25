param(
  [Parameter(Mandatory = $true)][string]$In,
  [Parameter(Mandatory = $true)][string]$Out,
  [string]$Title = '文档1 - Word',
  [switch]$SelfTest
)

$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName PresentationFramework
Add-Type -AssemblyName PresentationCore
Add-Type -AssemblyName WindowsBase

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

$win.Add_Closing({ & $save })
$box.Add_PreviewKeyDown({
  param($sender, $e)
  if ($e.Key -eq [System.Windows.Input.Key]::Escape) {
    $e.Handled = $true
    $win.Close()
  }
})
$drag.Add_MouseLeftButtonDown({ $win.DragMove() })

$win.ShowDialog() | Out-Null
