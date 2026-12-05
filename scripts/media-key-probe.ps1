# Media key probe (pure PowerShell + RegisterHotKey, no Electron runtime needed).
# Registers the four AVRCP media keys and prints whichever command Windows delivers.
$ErrorActionPreference = 'Stop'

Add-Type -ReferencedAssemblies System.Windows.Forms -TypeDefinition @'
using System;
using System.Runtime.InteropServices;
using System.Windows.Forms;

public static class MediaKeyApi {
    [DllImport("user32.dll", SetLastError = true)]
    public static extern bool RegisterHotKey(IntPtr hWnd, int id, uint fsModifiers, uint vk);
    [DllImport("user32.dll", SetLastError = true)]
    public static extern bool UnregisterHotKey(IntPtr hWnd, int id);
}

public class HotKeyWindow : NativeWindow {
    public Action<int> OnKey;
    protected override void WndProc(ref Message m) {
        const int WM_HOTKEY = 0x0312;
        if (m.Msg == WM_HOTKEY && OnKey != null) {
            OnKey(m.WParam.ToInt32());
        }
        base.WndProc(ref m);
    }
}
'@

$win = New-Object HotKeyWindow
$cp = New-Object System.Windows.Forms.CreateParams
$win.CreateHandle($cp)

# VK_MEDIA_*: PlayPause=0xB3 NextTrack=0xB0 PrevTrack=0xB1 Stop=0xB2
$keys = @(
    @{ Id = 1; VK = 0xB3; Name = 'MediaPlayPause' },
    @{ Id = 2; VK = 0xB0; Name = 'MediaNextTrack' },
    @{ Id = 3; VK = 0xB1; Name = 'MediaPreviousTrack' },
    @{ Id = 4; VK = 0xB2; Name = 'MediaStop' }
)

foreach ($k in $keys) {
    $ok = [MediaKeyApi]::RegisterHotKey($win.Handle, $k.Id, 0, [uint32]$k.VK)
    if ($ok) {
        Write-Output ("[REGISTERED] id={0} {1}" -f $k.Id, $k.Name)
    } else {
        $err = [Runtime.InteropServices.Marshal]::GetLastWin32Error()
        Write-Output ("[FAILED]     id={0} {1}  win32err={2}" -f $k.Id, $k.Name, $err)
    }
}

$win.OnKey = {
    param($id)
    $names = @{ 1 = 'MediaPlayPause'; 2 = 'MediaNextTrack'; 3 = 'MediaPreviousTrack'; 4 = 'MediaStop' }
    $ts = Get-Date -Format 'HH:mm:ss.fff'
    Write-Output (">>> RECEIVED: {0}  @ {1}" -f $names[$id], $ts)
}

Write-Output "Listening. Press speaker buttons now (single / double / long). I will read the output after you test."

[System.Windows.Forms.Application]::Run()
