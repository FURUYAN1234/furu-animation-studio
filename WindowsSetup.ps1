[CmdletBinding()]
param(
    [ValidateSet('Inspect','Prepare','Select','Guest','Resume','InstallWsl','InstallDriver')]
    [string]$Mode = 'Inspect',
    [ValidateSet('Check','Setup','Update')][string]$GuestMode = 'Setup'
)
$ErrorActionPreference = 'Stop'
[Console]::OutputEncoding = New-Object Text.UTF8Encoding($false)
$root = Join-Path $env:LOCALAPPDATA 'FURUAnimationStudio'
$wsl = Join-Path $env:SystemRoot 'System32\wsl.exe'
$scriptPath = $PSCommandPath
$release = (Get-Content -LiteralPath (Join-Path $PSScriptRoot 'package.json') -Raw | ConvertFrom-Json).version
$minimum = Get-Content -LiteralPath (Join-Path $PSScriptRoot 'studio-hardware.json') -Raw | ConvertFrom-Json
$distroRegistry = 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Lxss'
$runOnce = 'HKCU:\Software\Microsoft\Windows\CurrentVersion\RunOnce'
$settingsPath = Join-Path $root 'windows-setup.json'
$resumePath = Join-Path $root 'resume-windows-setup.json'

function Write-SetupFile([string]$Path, $Value) {
    [IO.Directory]::CreateDirectory($root) > $null
    $temporary = Join-Path $root ([Guid]::NewGuid().ToString('N') + '.json')
    try {
        [IO.File]::WriteAllText($temporary, ($Value | ConvertTo-Json -Depth 8), (New-Object Text.UTF8Encoding($false)))
        if ([IO.File]::Exists($Path)) { [IO.File]::Replace($temporary, $Path, $null) }
        else { [IO.File]::Move($temporary, $Path) }
    } finally {
        if ([IO.File]::Exists($temporary)) { [IO.File]::Delete($temporary) }
    }
}

function Read-Choice {
    if ($env:STUDIO_WSL_DISTRO) { return $env:STUDIO_WSL_DISTRO }
    if (Test-Path -LiteralPath $settingsPath) {
        return (Get-Content -LiteralPath $settingsPath -Raw | ConvertFrom-Json).distribution
    }
}

function Get-Distributions {
    if (-not (Test-Path -LiteralPath $distroRegistry)) { return }
    foreach ($key in Get-ChildItem -LiteralPath $distroRegistry) {
        $entry = Get-ItemProperty -LiteralPath $key.PSPath
        if ($entry.DistributionName -and
            ($entry.DistributionName -match '^Ubuntu(?:[- .].*)?$' -or $entry.PackageFamilyName -match 'Canonical.*Ubuntu')) {
            [pscustomobject]@{name=[string]$entry.DistributionName;version=[int]$entry.Version;basePath=[string]$entry.BasePath}
        }
    }
}

function Select-Distribution($Distributions, [switch]$AllowPrompt) {
    $choices = @($Distributions | Where-Object { $_ -and $_.version -eq 2 })
    $selected = Read-Choice
    if ($selected) {
        return @($choices | Where-Object name -ceq $selected) | Select-Object -First 1
    }
    if ($choices.Count -eq 1) { return $choices[0] }
    if ($choices.Count -gt 1 -and $AllowPrompt) {
        foreach ($index in 0..($choices.Count-1)) { Write-Host ('  [{0}] {1}' -f ($index + 1),$choices[$index].name) }
        $answer = Read-Host '制作に使うUbuntuの番号を入力してください'
        if ($answer -match '^[1-9]\d*$' -and [int]$answer -le $choices.Count) {
            $entry = $choices[[int]$answer - 1]
            Write-SetupFile $settingsPath @{distribution=$entry.name}
            return $entry
        }
    }
}

function Get-VideoInventory {
    $devices = @(Get-CimInstance Win32_VideoController | ForEach-Object {
        [pscustomobject]@{name=$_.Name;hardwareId=$_.PNPDeviceID;driverVersion=$_.DriverVersion}
    })
    $nvidia = @(Get-Command nvidia-smi.exe -ErrorAction SilentlyContinue | Select-Object -First 1)
    $accelerators = @()
    if ($nvidia.Count -eq 1) {
        $rows = @(& $nvidia[0].Source '--query-gpu=index,name,memory.total,memory.free,driver_version' '--format=csv,noheader,nounits' 2>$null)
        if ($LASTEXITCODE -eq 0) {
            $accelerators = @($rows | ConvertFrom-Csv -Header index,name,totalMiB,freeMiB,driver | ForEach-Object {
                if ($_.totalMiB.Trim() -match '^\d+$') {
                    [pscustomobject]@{
                        name=$_.name.Trim(); index=[int]$_.index; dedicatedMiB=[int]$_.totalMiB
                        availableMiB=if($_.freeMiB.Trim() -match '^\d+$'){[int]$_.freeMiB}else{$null}
                        driver=$_.driver.Trim()
                    }
                }
            })
        }
    }
    [pscustomobject]@{devices=$devices;nvidia=$accelerators}
}

function Capacity([string]$Path) {
    if (-not $Path) { return $null }
    $native = $Path -replace '^\\\\\?\\',''
    $drive = [IO.Path]::GetPathRoot($native)
    if ($drive -notmatch '^[A-Za-z]:\\$') { return $null }
    try {
        $info = New-Object IO.DriveInfo($drive)
        return [pscustomobject]@{drive=$drive;freeBytes=$info.AvailableFreeSpace}
    } catch { return $null }
}

function Inspect-Host($Distros, $Selected) {
    $os = Get-CimInstance Win32_OperatingSystem
    $hostInfo = Get-CimInstance Win32_ComputerSystem
    $processors = @(Get-CimInstance Win32_Processor)
    $busy = Get-VideoInventory
    $supported = [Environment]::Is64BitOperatingSystem -and $processors[0].Architecture -eq 9 -and [int]$os.BuildNumber -ge 22000
    $virtual = ($hostInfo.HypervisorPresent -or @($processors|Where-Object VirtualizationFirmwareEnabled).Count -gt 0)
    $storage = @(Capacity $PSScriptRoot; Capacity $env:SystemRoot; Capacity $root)
    if ($Selected) { $storage += @(Capacity $Selected.basePath) }
    $sizes = Get-Content -LiteralPath (Join-Path $PSScriptRoot 'models.json') -Raw | ConvertFrom-Json
    $modelBytes = ($sizes | Where-Object group -in @('H3','AnimeSharpV2') | Measure-Object size -Sum).Sum
    $coldBytes = [long]$modelBytes + ([long]$minimum.coldRuntimeGiB + [long]$minimum.minimumFreeGiB) * 1GB
    $features = @(Get-CimInstance Win32_OptionalFeature -Filter "Name='VirtualMachinePlatform'" -ErrorAction SilentlyContinue)
    [pscustomobject]@{
        supported=$supported; build=[int]$os.BuildNumber; virtual=$virtual; logicalCpu=[int]$hostInfo.NumberOfLogicalProcessors
        ramBytes=[long]$hostInfo.TotalPhysicalMemory; freeRamBytes=[long]$os.FreePhysicalMemory*1KB
        needsBase=($features.Count -ne 1 -or $features[0].InstallState -ne 1)
        ubuntu=@($Distros | Where-Object {$_} | ForEach-Object{[pscustomobject]@{name=$_.name;version=$_.version}})
        selected=if($Selected){$Selected.name}else{$null}
        display=$busy; storage=@($storage|Where-Object {$_}|Sort-Object -Property drive -Unique)
        ubuntuVolume=if($Selected){Capacity $Selected.basePath}else{Capacity $env:LOCALAPPDATA}; coldRequiredBytes=$coldBytes
    }
}

function Schedule-Resume([string]$Reason) {
    $start = Join-Path $PSScriptRoot 'Start.cmd'
    Write-SetupFile $resumePath @{version=$release; entry=$start; startSha256=(Get-FileHash -LiteralPath $start).Hash
        setupSha256=(Get-FileHash -LiteralPath $scriptPath).Hash; reason=$Reason}
    New-Item -Path $runOnce -Force > $null
    $powershell = Join-Path $env:SystemRoot 'System32\WindowsPowerShell\v1.0\powershell.exe'
    $command = '"{0}" -NoProfile -File "{1}" -Mode Resume' -f $powershell,$scriptPath
    New-ItemProperty -LiteralPath $runOnce -Name 'FURUAnimationStudioSetup' -PropertyType String -Value $command -Force > $null
    Write-Host '再起動が必要です。作業を保存して再起動すると、同じユーザーの次回サインインで準備が再開します。'
}

function Invoke-Elevated([string]$Action) {
    $powershell = Join-Path $env:SystemRoot 'System32\WindowsPowerShell\v1.0\powershell.exe'
    $p = Start-Process -FilePath $powershell -ArgumentList ('-NoProfile -File "{0}" -Mode {1}' -f $scriptPath,$Action) -Verb RunAs -WindowStyle Hidden -Wait -PassThru
    return $p.ExitCode
}

function Install-DisplayDriver {
    $inventory = Get-VideoInventory
    if (@($inventory.nvidia | Where-Object dedicatedMiB -ge ($minimum.minimumVramGiB*1024)).Count) { return 0 }
    $ids = @($inventory.devices | Where-Object hardwareId -like 'PCI\VEN_10DE*' | ForEach-Object {
        $property = Get-PnpDeviceProperty -InstanceId $_.hardwareId -KeyName 'DEVPKEY_Device_HardwareIds' -ErrorAction SilentlyContinue
        @($property.Data) | Where-Object {$_ -like 'PCI\VEN_10DE&DEV_*'}
    })
    if (-not $ids.Count) { throw 'Windows Updateで対象にできるNVIDIA GPUを特定できません。' }
    $session = New-Object -ComObject Microsoft.Update.Session
    $query = $session.CreateUpdateSearcher().Search("IsInstalled=0 and IsHidden=0 and Type='Driver'")
    $matched = @($query.Updates | Where-Object {
        $_.DriverClass -eq 'Display' -and $_.DriverManufacturer -match 'NVIDIA' -and $ids -contains $_.DriverHardwareID
    } | Sort-Object DriverVerDate -Descending)
    if (-not $matched.Count) { throw '機器IDが一致するNVIDIAドライバーがWindows Updateにありません。' }
    $chosen = $matched[0]
    Write-Host ('対象のドライバー: ' + $chosen.Title)
    if (-not $chosen.EulaAccepted) { throw '規約の確認が必要です。Windows Updateのオプションの更新プログラムを確認してください。' }
    $updates = New-Object -ComObject Microsoft.Update.UpdateColl
    $null = $updates.Add($chosen)
    $downloader = $session.CreateUpdateDownloader()
    $downloader.Updates = $updates
    if ($downloader.Download().ResultCode -ne 2) { throw 'Windows Updateのドライバー取得に失敗しました。' }
    $installer = $session.CreateUpdateInstaller()
    $installer.Updates = $updates
    $result = $installer.Install()
    if ($result.ResultCode -ne 2) { throw 'Windows Updateのドライバー導入に失敗しました。' }
    if ($result.RebootRequired) { return 30 }
    return 0
}

try {
    if ($Mode -eq 'Resume') {
        if (-not (Test-Path -LiteralPath $resumePath)) { exit 2 }
        $state = Get-Content -LiteralPath $resumePath -Raw | ConvertFrom-Json
        $expected = Join-Path $PSScriptRoot 'Start.cmd'
        if ($state.version -ne $release -or $state.entry -cne $expected -or
            $state.startSha256 -ne (Get-FileHash -LiteralPath $expected).Hash -or
            $state.setupSha256 -ne (Get-FileHash -LiteralPath $scriptPath).Hash) {
            throw '再開対象のStudioに変更があります。現在の配布版からStart.cmdを開いてください。'
        }
        [IO.File]::Delete($resumePath)
        & $expected
        exit $LASTEXITCODE
    }
    if ($Mode -eq 'InstallWsl') {
        & $wsl --install --no-distribution
        if ($LASTEXITCODE -notin @(0,3010)) { exit $LASTEXITCODE }
        exit 30
    }
    if ($Mode -eq 'InstallDriver') { exit (Install-DisplayDriver) }

    $distros = @(Get-Distributions)
    $selected = Select-Distribution $distros -AllowPrompt:($Mode -eq 'Prepare')
    if ($Mode -eq 'Select') {
        if (-not $selected) { exit 2 }
        Write-Output $selected.name
        exit 0
    }
    if ($Mode -eq 'Guest') {
        if (-not $selected) { throw '利用するUbuntuを選んでください。' }
        $guestFlags = @('--from-windows')
        if ($GuestMode -eq 'Check') { $guestFlags += '--check' }
        if ($GuestMode -eq 'Update') { $guestFlags += '--update' }
        & $wsl -d $selected.name --cd $PSScriptRoot --exec bash setup.sh @guestFlags
        exit $LASTEXITCODE
    }
    $status = Inspect-Host $distros $selected
    if ($Mode -eq 'Inspect') {
        $status | ConvertTo-Json -Depth 8 -Compress
        exit 0
    }
    if (-not $status.supported) { throw 'このセットアップにはWindows 11 x64が必要です。' }
    if (-not $selected -and ($distros.Count -gt 0 -or (Read-Choice))) {
        throw '利用するWSL 2のUbuntuを選んでください。既存のUbuntuは変換しません。'
    }
    if (-not $selected -and (-not $status.virtual -or $status.logicalCpu -lt $minimum.minimumThreads -or
        $status.ramBytes -lt $minimum.minimumRamGiB*1GB -or
        -not $status.ubuntuVolume -or $status.ubuntuVolume.freeBytes -lt $status.coldRequiredBytes)) {
        throw '仮想化・CPU・メモリ・システムドライブの空きを確認してください。大容量の取得は保留しました。'
    }
    $gpu = @($status.display.nvidia | Where-Object dedicatedMiB -ge ($minimum.minimumVramGiB*1024))
    $hardware = @($status.display.devices | Where-Object hardwareId -like 'PCI\VEN_10DE*')
    if (-not $gpu.Count -and $selected -and ($status.display.nvidia.Count -or -not $hardware.Count)) {
        Write-Host '[Studio] GPU制作の準備を保留します。既存のUbuntuで編集画面を起動できます。'
    } elseif (-not $gpu.Count) {
        if ($status.display.nvidia.Count) { throw '計測したNVIDIA GPUの専用VRAMが標準制作要件を下回ります。' }
        if (-not $hardware.Count) {
            throw '対応するNVIDIA GPUを特定できません。ドライバーやモデルの取得を保留しました。'
        }
        if ((Read-Host '一致する公式GPUドライバーをWindows Updateで確認し、必要なら導入しますか [y/N]') -match '^(?i:y|yes)$') {
            $code = Invoke-Elevated 'InstallDriver'
            if ($code -eq 30) { Schedule-Resume 'driver'; exit 30 }
            if ($code -ne 0 -or @((Get-VideoInventory).nvidia | Where-Object dedicatedMiB -ge ($minimum.minimumVramGiB*1024)).Count -eq 0) {
                throw '導入後のGPU計測が合格していません。次回の起動で再確認します。'
            }
        } elseif (-not $selected) {
            exit 2
        }
    }
    if ($selected) {
        Write-Host ('[Studio] Ubuntu WSL 2: ' + $selected.name)
        exit 0
    }
    if ($status.needsBase) {
        if ((Read-Host 'MicrosoftのWSL 2を有効にし、再起動後の自動再開を設定しますか [y/N]') -notmatch '^(?i:y|yes)$') { exit 2 }
        $code = Invoke-Elevated 'InstallWsl'
        if ($code -eq 30) { Schedule-Resume 'wsl'; exit 30 }
        if ($code -ne 0) { throw 'WSLの有効化に失敗しました。' }
    }
    if ((Read-Host 'このWindowsユーザーにUbuntu 24.04 LTSを新規導入しますか [y/N]') -notmatch '^(?i:y|yes)$') { exit 2 }
    & $wsl --install -d Ubuntu-24.04
    if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
    if (-not (Select-Distribution @(Get-Distributions))) { throw 'Ubuntuの初回初期化後にStart.cmdから続けてください。' }
    exit 0
} catch {
    [Console]::Error.WriteLine('[Studio] ' + $_.Exception.Message)
    exit 2
}
