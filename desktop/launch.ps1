$ErrorActionPreference='Stop'
Add-Type -AssemblyName System.Windows.Forms
$project=Split-Path $PSScriptRoot -Parent
$python=Join-Path $project '.desktop/python/pythonw.exe'
$app=Join-Path $PSScriptRoot 'companion.py'
$form=New-Object System.Windows.Forms.Form
$form.Text='FRIDAY Desktop'
$form.Size=New-Object System.Drawing.Size(480,370)
$form.StartPosition='CenterScreen'
$label=New-Object System.Windows.Forms.Label
$label.Location=New-Object System.Drawing.Point(20,15)
$label.Size=New-Object System.Drawing.Size(430,100)
$label.Text="FRIDAY runs in the Windows tray after the browser closes.`nFirst enroll your voice, then start listening.`nEnglish voice commands are supported. Your laptop must be awake.`nVoice matching can make mistakes. Local fingerprint stays on this PC."
$form.Controls.Add($label)
function Add-FridayButton($text,$top,$handler) {
    $button=New-Object System.Windows.Forms.Button
    $button.Text=$text
    $button.Location=New-Object System.Drawing.Point(20,$top)
    $button.Size=New-Object System.Drawing.Size(425,35)
    $button.Add_Click($handler)
    $form.Controls.Add($button)
}
Add-FridayButton '1. Enroll my voice' 120 { Start-Process $python -ArgumentList @(('"'+$app+'"'),'--enroll') -WindowStyle Hidden }
Add-FridayButton '2. Start FRIDAY in background' 165 { Start-Process $python -ArgumentList ('"'+$app+'"') -WindowStyle Hidden }
Add-FridayButton 'Enable automatic start when I sign in to Windows' 210 {
    if (!(Test-Path (Join-Path $project '.desktop/voice-profile.json'))) {
        [System.Windows.Forms.MessageBox]::Show('Enroll your voice first.'); return
    }
    $shell=New-Object -ComObject WScript.Shell
    $link=$shell.CreateShortcut((Join-Path ([Environment]::GetFolderPath('Startup')) 'FRIDAY Desktop.lnk'))
    $link.TargetPath=$python; $link.Arguments='"'+$app+'"'; $link.WorkingDirectory=$project
    $link.Save()
    [System.Windows.Forms.MessageBox]::Show('FRIDAY will start when you sign in to Windows.')
}
Add-FridayButton 'Disable automatic start' 255 {
    $link=Join-Path ([Environment]::GetFolderPath('Startup')) 'FRIDAY Desktop.lnk'
    if(Test-Path -LiteralPath $link){Remove-Item -LiteralPath $link}
    [System.Windows.Forms.MessageBox]::Show('Automatic start disabled. Use the tray menu to quit the current session.')
}
$form.ShowDialog() | Out-Null
