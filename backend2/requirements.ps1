[CmdletBinding()]
param(
    [switch]$NoStart
)

$ErrorActionPreference = 'Stop'
$ProjectRoot = $PSScriptRoot
$ComposerDirectory = Join-Path $env:LOCALAPPDATA 'Programs\Composer'

function Add-UserPath {
    param([Parameter(Mandatory = $true)][string]$Directory)

    if (-not (Test-Path $Directory -PathType Container)) {
        return
    }

    $userPath = [Environment]::GetEnvironmentVariable('Path', 'User')
    $entries = @($userPath -split ';' | Where-Object { $_ })
    if (-not ($entries | Where-Object { $_.TrimEnd('\') -ieq $Directory.TrimEnd('\') })) {
        $entries += $Directory
        [Environment]::SetEnvironmentVariable('Path', ($entries -join ';'), 'User')
    }

    if (-not (($env:Path -split ';') | Where-Object { $_.TrimEnd('\') -ieq $Directory.TrimEnd('\') })) {
        $env:Path = "$Directory;$env:Path"
    }
}

function Install-WingetPackage {
    param(
        [Parameter(Mandatory = $true)][string]$Id,
        [switch]$Interactive
    )

    $arguments = @(
        'install', '--source', 'winget', '--id', $Id, '--exact',
        '--accept-package-agreements', '--accept-source-agreements'
    )
    if ($Interactive) {
        $arguments += '--interactive'
    }
    else {
        $arguments += '--silent'
    }

    & winget @arguments
    if ($LASTEXITCODE -ne 0) {
        throw "winget failed to install ${Id} (exit code: $LASTEXITCODE)."
    }
}

function Get-PhpExtensions {
    param([Parameter(Mandatory = $true)][string]$Executable)

    $result = & $Executable -r 'echo implode(",", get_loaded_extensions());'
    if ($LASTEXITCODE -ne 0) {
        throw 'PHP could not run to check extensions.'
    }

    return @($result -split ',' | ForEach-Object { $_.Trim().ToLowerInvariant() })
}

if (-not (Get-Command winget -ErrorAction SilentlyContinue)) {
    throw 'Install App Installer (which provides winget) before continuing.'
}

$requiredExtensions = @(
    'curl', 'dom', 'fileinfo', 'intl', 'mbstring', 'openssl',
    'pdo_pgsql', 'pgsql', 'simplexml', 'xml', 'xmlreader', 'xmlwriter', 'zip'
)
$phpCommand = Get-Command php -ErrorAction SilentlyContinue
$phpExecutable = $null
$phpVersionId = 0
$phpExtensions = @()

if ($phpCommand) {
    $versionOutput = & $phpCommand.Source -r 'echo PHP_VERSION_ID;'
    if ($LASTEXITCODE -eq 0 -and "$versionOutput" -match '^\d+$') {
        $phpVersionId = [int]$versionOutput
        $phpExtensions = Get-PhpExtensions -Executable $phpCommand.Source
        if ($phpVersionId -ge 80300 -and
            @($requiredExtensions | Where-Object { $_ -notin $phpExtensions }).Count -eq 0) {
            $phpExecutable = $phpCommand.Source
        }
    }
}

if (-not $phpExecutable) {
    Write-Host 'Installing PHP 8.3...' -ForegroundColor Cyan
    Install-WingetPackage -Id 'PHP.PHP.8.3'

    $wingetPackages = Join-Path $env:LOCALAPPDATA 'Microsoft\WinGet\Packages'
    $phpPackageDirectories = Get-ChildItem -Path $wingetPackages -Directory -ErrorAction SilentlyContinue |
        Where-Object { $_.Name -like 'PHP.PHP.8.3*' }
    $phpFiles = @(
        foreach ($directory in $phpPackageDirectories) {
            Get-ChildItem -Path $directory.FullName -Filter 'php.exe' -File -Recurse -ErrorAction SilentlyContinue
        }
    )
    if ($phpFiles.Count -eq 0) {
        throw 'PHP was installed, but php.exe was not found in the winget package directory.'
    }

    $phpExecutable = $phpFiles[0].FullName
    $phpDirectory = Split-Path -Parent $phpExecutable
    $phpIni = Join-Path $phpDirectory 'php.ini'
    if (-not (Test-Path $phpIni)) {
        $extensionLines = @(
            'curl', 'dom', 'fileinfo', 'intl', 'mbstring', 'openssl',
            'pdo_pgsql', 'pgsql', 'simplexml', 'xml', 'xmlreader', 'xmlwriter', 'zip'
        ) | ForEach-Object { "extension=php_$_.dll" }
        @(
            '[PHP]'
            "extension_dir=`"$phpDirectory\ext`""
            $extensionLines
            'date.timezone=UTC'
        ) | Set-Content -Path $phpIni -Encoding ASCII
    }

    $env:PHPRC = $phpDirectory
    Add-UserPath -Directory $phpDirectory
    $phpExtensions = Get-PhpExtensions -Executable $phpExecutable
    $missingExtensions = @($requiredExtensions | Where-Object { $_ -notin $phpExtensions })
    if ($missingExtensions.Count -gt 0) {
        throw "Could not enable PHP extensions: $($missingExtensions -join ', '). Check php.ini in $phpDirectory."
    }
}
else {
    $phpDirectory = Split-Path -Parent $phpExecutable
    Add-UserPath -Directory $phpDirectory
}

$nodeCommand = Get-Command node.exe -ErrorAction SilentlyContinue
$nodeVersion = $null
if ($nodeCommand) {
    $nodeVersionText = (& $nodeCommand.Source --version).Trim().TrimStart('v')
    if ($LASTEXITCODE -eq 0) {
        $nodeVersion = [version]$nodeVersionText
    }
}

if (-not $nodeVersion -or
    -not ($nodeVersion.Major -ge 22 -or ($nodeVersion.Major -eq 20 -and $nodeVersion.Minor -ge 19))) {
    Write-Host 'Installing Node.js LTS...' -ForegroundColor Cyan
    Install-WingetPackage -Id 'OpenJS.NodeJS.LTS'
}

$nodeDirectories = @(
    (Join-Path $env:ProgramFiles 'nodejs'),
    (Join-Path $env:LOCALAPPDATA 'Programs\nodejs')
)
foreach ($directory in $nodeDirectories) {
    if (Test-Path (Join-Path $directory 'node.exe')) {
        Add-UserPath -Directory $directory
    }
}

$nodeCommand = Get-Command node.exe -ErrorAction SilentlyContinue
$npmCommand = Get-Command npm.cmd -ErrorAction SilentlyContinue
if (-not $nodeCommand -or -not $npmCommand) {
    throw 'Node.js and npm were not found after installation. Restart PowerShell and run this script again.'
}

$postgresServices = @(Get-Service -Name 'postgresql*' -ErrorAction SilentlyContinue)
if ($postgresServices.Count -eq 0) {
    Write-Host 'Installing PostgreSQL 17. The PostgreSQL installer will prompt for the postgres user password.' -ForegroundColor Cyan
    Install-WingetPackage -Id 'PostgreSQL.PostgreSQL.17' -Interactive
    $postgresServices = @(Get-Service -Name 'postgresql*' -ErrorAction SilentlyContinue)
}
if ($postgresServices.Count -eq 0) {
    throw 'The PostgreSQL service was not found after installation.'
}

$postgresService = $postgresServices | Select-Object -First 1
if ($postgresService.Status -ne 'Running') {
    Start-Service -Name $postgresService.Name
    $postgresService.WaitForStatus('Running', [TimeSpan]::FromSeconds(30))
}

$psqlCommand = Get-Command psql.exe -ErrorAction SilentlyContinue
$postgresBin = $null
if ($psqlCommand) {
    $postgresBin = Split-Path -Parent $psqlCommand.Source
}
else {
    $postgresInstallations = Join-Path $env:ProgramFiles 'PostgreSQL'
    $psqlFiles = @(
        Get-ChildItem -Path $postgresInstallations -Filter 'psql.exe' -File -Recurse -ErrorAction SilentlyContinue
    )
    if ($psqlFiles.Count -gt 0) {
        $postgresBin = Split-Path -Parent $psqlFiles[-1].FullName
        Add-UserPath -Directory $postgresBin
    }
}
if (-not $postgresBin) {
    throw 'Could not find PostgreSQL psql.exe.'
}

$psql = Join-Path $postgresBin 'psql.exe'
$createdb = Join-Path $postgresBin 'createdb.exe'
$securePassword = Read-Host 'Enter the PostgreSQL postgres user password' -AsSecureString
$passwordPointer = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($securePassword)
try {
    $databasePassword = [Runtime.InteropServices.Marshal]::PtrToStringBSTR($passwordPointer)
}
finally {
    [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($passwordPointer)
}

$env:PGPASSWORD = $databasePassword
try {
    $connected = $false
    for ($attempt = 0; $attempt -lt 15; $attempt++) {
        & $psql -h 127.0.0.1 -U postgres -d postgres -tAc 'SELECT 1' *> $null
        if ($LASTEXITCODE -eq 0) {
            $connected = $true
            break
        }
        Start-Sleep -Seconds 2
    }
    if (-not $connected) {
        throw 'Could not connect to PostgreSQL. Check the password and database service.'
    }

    $databaseExists = & $psql -h 127.0.0.1 -U postgres -d postgres -tAc "SELECT 1 FROM pg_database WHERE datname = 'damascus_guide_db'"
    if ($LASTEXITCODE -ne 0) {
        throw 'Could not check whether the database exists.'
    }
    if (-not "$databaseExists".Trim()) {
        & $createdb -h 127.0.0.1 -U postgres damascus_guide_db
        if ($LASTEXITCODE -ne 0) {
            throw 'Could not create database damascus_guide_db.'
        }
    }
}
finally {
    Remove-Item Env:\PGPASSWORD -ErrorAction SilentlyContinue
}

$envFile = Join-Path $ProjectRoot '.env'
if (-not (Test-Path $envFile)) {
    Copy-Item (Join-Path $ProjectRoot '.env.example') $envFile
}
$envLines = [System.Collections.Generic.List[string]]::new()
$envLines.AddRange([string[]][System.IO.File]::ReadAllLines($envFile))

function Set-EnvValue {
    param(
        [Parameter(Mandatory = $true)][string]$Name,
        [Parameter(Mandatory = $true)][string]$Value
    )

    $escapedValue = $Value.Replace('\', '\\').Replace('"', '\"')
    $line = "$Name=`"$escapedValue`""
    $found = $false
    for ($index = 0; $index -lt $envLines.Count; $index++) {
        if ($envLines[$index] -match "^\s*#?\s*$([regex]::Escape($Name))=") {
            $envLines[$index] = $line
            $found = $true
        }
    }
    if (-not $found) {
        $envLines.Add($line)
    }
}

Set-EnvValue -Name 'DB_CONNECTION' -Value 'pgsql'
Set-EnvValue -Name 'DB_HOST' -Value '127.0.0.1'
Set-EnvValue -Name 'DB_PORT' -Value '5432'
Set-EnvValue -Name 'DB_DATABASE' -Value 'damascus_guide_db'
Set-EnvValue -Name 'DB_USERNAME' -Value 'postgres'
Set-EnvValue -Name 'DB_PASSWORD' -Value $databasePassword
[System.IO.File]::WriteAllLines($envFile, $envLines, [System.Text.UTF8Encoding]::new($false))
$databasePassword = $null

Write-Host 'Installing PHP packages...' -ForegroundColor Cyan
$composerInstaller = Join-Path ([System.IO.Path]::GetTempPath()) ("composer-setup-" + [guid]::NewGuid().ToString('N') + '.php')
$composerSignature = Join-Path ([System.IO.Path]::GetTempPath()) ("composer-signature-" + [guid]::NewGuid().ToString('N') + '.txt')
try {
    Invoke-WebRequest -Uri 'https://getcomposer.org/installer' -OutFile $composerInstaller -UseBasicParsing
    Invoke-WebRequest -Uri 'https://composer.github.io/installer.sig' -OutFile $composerSignature -UseBasicParsing
    $expectedSignature = (Get-Content $composerSignature -Raw).Trim().ToLowerInvariant()
    $actualSignature = (Get-FileHash $composerInstaller -Algorithm SHA384).Hash.ToLowerInvariant()
    if ($actualSignature -ne $expectedSignature) {
        throw 'Composer installer signature verification failed; stopping.'
    }

    New-Item -ItemType Directory -Path $ComposerDirectory -Force | Out-Null
    & $phpExecutable $composerInstaller "--install-dir=$ComposerDirectory" '--filename=composer.phar'
    if ($LASTEXITCODE -ne 0) {
        throw 'Composer installation failed.'
    }
}
finally {
    Remove-Item $composerInstaller, $composerSignature -Force -ErrorAction SilentlyContinue
}

$composerShim = "@echo off`r`nphp `"%~dp0composer.phar`" %*`r`n"
Set-Content -Path (Join-Path $ComposerDirectory 'composer.bat') -Value $composerShim -Encoding ASCII
Add-UserPath -Directory $ComposerDirectory

Write-Host 'Installing project dependencies and preparing the database...' -ForegroundColor Cyan
Push-Location $ProjectRoot
try {
    & $phpExecutable (Join-Path $ComposerDirectory 'composer.phar') install --no-interaction --prefer-dist
    if ($LASTEXITCODE -ne 0) {
        throw 'composer install failed.'
    }

    $appKey = Select-String -Path $envFile -Pattern '^APP_KEY=(.+)$' | Select-Object -First 1
    if (-not $appKey -or -not $appKey.Matches[0].Groups[1].Value.Trim()) {
        & $phpExecutable artisan key:generate --force
        if ($LASTEXITCODE -ne 0) {
            throw 'Could not generate the application key.'
        }
    }

    & $npmCommand.Source ci
    if ($LASTEXITCODE -ne 0) {
        throw 'npm ci failed.'
    }

    & $phpExecutable artisan storage:link
    if ($LASTEXITCODE -ne 0) {
        throw 'Could not create the storage link.'
    }

    & $phpExecutable artisan migrate --seed --force
    if ($LASTEXITCODE -ne 0) {
        throw 'Database migrations or seeding failed.'
    }

    & $npmCommand.Source run build
    if ($LASTEXITCODE -ne 0) {
        throw 'Frontend build failed.'
    }
}
finally {
    Pop-Location
}

if (-not $NoStart) {
    $escapedProjectRoot = $ProjectRoot.Replace("'", "''")
    $escapedPhpExecutable = $phpExecutable.Replace("'", "''")
    $backendCommand = "Set-Location -LiteralPath '$escapedProjectRoot'; & '$escapedPhpExecutable' artisan serve --host=127.0.0.1 --port=8000"
    $frontendCommand = "Set-Location -LiteralPath '$escapedProjectRoot'; npm run dev -- --host 127.0.0.1"
    Start-Process -FilePath 'powershell.exe' -ArgumentList @('-NoExit', '-Command', $backendCommand)
    Start-Process -FilePath 'powershell.exe' -ArgumentList @('-NoExit', '-Command', $frontendCommand)
    Write-Host 'Setup complete. Application: http://127.0.0.1:8000 - Vite: http://127.0.0.1:5173' -ForegroundColor Green
}
else {
    Write-Host 'Setup complete. Run php artisan serve and npm run dev from backend2.' -ForegroundColor Green
}
