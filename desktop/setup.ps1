$ErrorActionPreference = 'Stop'
$project = Split-Path $PSScriptRoot -Parent
$data = Join-Path $project '.desktop'
New-Item -ItemType Directory -Force $data | Out-Null
$python = Join-Path $data 'python/python.exe'
if (!(Test-Path $python)) {
    $installer = Join-Path $data 'python-installer.exe'
    Invoke-WebRequest 'https://www.python.org/ftp/python/3.11.9/python-3.11.9-amd64.exe' -OutFile $installer -UseBasicParsing
    $signature = Get-AuthenticodeSignature $installer
    if ($signature.Status -ne 'Valid' -or $signature.SignerCertificate.Subject -notmatch 'Python Software Foundation') { throw 'Python installer signature invalid' }
    $target = Join-Path $data 'python'
    $process = Start-Process -FilePath $installer -ArgumentList @('/quiet','InstallAllUsers=0',('TargetDir="'+$target+'"'),'Include_pip=1','Include_tcltk=1','Include_test=0','Shortcuts=0','PrependPath=0','Include_launcher=0') -Wait -PassThru -WindowStyle Hidden
    if ($process.ExitCode -notin @(0,3010)) { throw 'Python installation failed' }
}
& $python -m pip install -r (Join-Path $PSScriptRoot 'requirements.txt')
if ($LASTEXITCODE -ne 0) { throw 'Dependency installation failed' }
$models = Join-Path $data 'models'
New-Item -ItemType Directory -Force $models | Out-Null
foreach ($model in @('vosk-model-small-en-us-0.15','vosk-model-spk-0.4')) {
    if (!(Test-Path (Join-Path $models $model))) {
        $archive = Join-Path $data ($model+'.zip')
        Invoke-WebRequest ('https://alphacephei.com/vosk/models/'+$model+'.zip') -OutFile $archive -UseBasicParsing
        Expand-Archive -LiteralPath $archive -DestinationPath $models -Force
    }
}
Write-Output 'FRIDAY setup complete. Open desktop/launch.ps1 to enroll your voice and start.'
