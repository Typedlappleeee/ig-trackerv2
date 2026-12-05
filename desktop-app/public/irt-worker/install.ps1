# ScaleFlow - installation du serveur iRemoTech (PC eteint) sur un serveur WINDOWS (10, 11 ou Server 2019+).
# Usage : PowerShell en ADMINISTRATEUR (clic droit sur Demarrer > Terminal (admin) ou Windows PowerShell (admin)), puis :
#   irm https://scaleflow.company/irt-worker/install.ps1 | iex
# Le script demande l'adresse Supabase et la cle service_role (Supabase > Project Settings > API), installe Node, le
# navigateur sans ecran et une tache ScaleFlow iRemoTech qui demarre avec Windows, se relance si elle s'arrete et
# telecharge la derniere version du programme a chaque demarrage.
$ErrorActionPreference = 'Stop'
$Origin = if ($env:SF_ORIGIN) { $env:SF_ORIGIN } else { 'https://scaleflow.company' }
$Dir = 'C:\sf-irt-worker'
$EnvFile = Join-Path $Dir 'worker.env'
$Task = 'ScaleFlow iRemoTech'
$NodeVer = 'v22.11.0'   # la bibliotheque Supabase recente exige Node 22 (WebSocket natif)

$admin = ([Security.Principal.WindowsPrincipal][Security.Principal.WindowsIdentity]::GetCurrent()).IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)
if (-not $admin) { Write-Host 'Lance PowerShell en ADMINISTRATEUR (clic droit > Executer en tant qu''administrateur), puis recommence.' -ForegroundColor Red; return }
[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12
New-Item -ItemType Directory -Force -Path $Dir | Out-Null

if (-not (Test-Path $EnvFile)) {
  Write-Host '== Configuration (une seule fois) ==' -ForegroundColor Cyan
  $url = Read-Host 'Adresse Supabase (https://xxxx.supabase.co)'
  $sec = Read-Host 'Cle service_role Supabase (cachee)' -AsSecureString
  $key = [Runtime.InteropServices.Marshal]::PtrToStringAuto([Runtime.InteropServices.Marshal]::SecureStringToBSTR($sec))
  $max = Read-Host 'Sessions en meme temps [2]'
  if (-not $max) { $max = '2' }
  @("SUPABASE_URL=$url", "SUPABASE_SERVICE_ROLE_KEY=$key", "SF_ORIGIN=$Origin", "MAX_RUNS=$max", "SF_PROFILE_DIR=$Dir\profile", "PLAYWRIGHT_BROWSERS_PATH=$Dir\browsers") | Set-Content -Path $EnvFile -Encoding ASCII
  # fichier lisible seulement par les administrateurs et le systeme (il contient la cle)
  icacls $EnvFile /inheritance:r /grant:r 'Administrators:F' 'SYSTEM:F' | Out-Null
}

# programme deja installe et en marche (reinstallation) : arrete pendant la mise a jour
$ErrorActionPreference = 'Continue'
cmd /c "schtasks /end /tn `"$Task`" >nul 2>&1"
cmd /c "taskkill /f /im node.exe >nul 2>&1"
$ErrorActionPreference = 'Stop'

Write-Host '== Node.js ==' -ForegroundColor Cyan
$node = 'C:\Program Files\nodejs\node.exe'
$ok = $false
if (Test-Path $node) { try { $ok = [int]((& $node -p "process.versions.node.split('.')[0]")) -ge 22 } catch { $ok = $false } }
if (-not $ok) {
  $msi = Join-Path $env:TEMP "node-$NodeVer-x64.msi"
  Invoke-WebRequest "https://nodejs.org/dist/$NodeVer/node-$NodeVer-x64.msi" -OutFile $msi -UseBasicParsing
  Start-Process msiexec.exe -ArgumentList "/i `"$msi`" /qn /norestart" -Wait
}
$env:Path = "C:\Program Files\nodejs;$env:Path"
$npm = 'C:\Program Files\nodejs\npm.cmd'
$npx = 'C:\Program Files\nodejs\npx.cmd'

Write-Host '== Programme ScaleFlow ==' -ForegroundColor Cyan
Set-Location $Dir
if (-not (Test-Path 'package.json')) { '{ "name": "sf-irt-worker", "private": true, "type": "module" }' | Set-Content package.json -Encoding ASCII }
& $npm install --no-audit --no-fund playwright@1 '@supabase/supabase-js@2'
$env:PLAYWRIGHT_BROWSERS_PATH = "$Dir\browsers"
& $npx playwright install chromium
Invoke-WebRequest "$Origin/irt-worker/worker.mjs" -OutFile (Join-Path $Dir 'worker.mjs') -UseBasicParsing

# lanceur : met a jour le programme, le lance, et le relance 10 s apres chaque arret (plantage ou nouvelle version)
@"
@echo off
cd /d $Dir
set PLAYWRIGHT_BROWSERS_PATH=$Dir\browsers
:loop
curl -fsSL --max-time 120 "$Origin/irt-worker/worker.mjs" -o worker.mjs.new && move /y worker.mjs.new worker.mjs >nul
"C:\Program Files\nodejs\node.exe" worker.mjs >> worker.log 2>&1
ping -n 11 127.0.0.1 >nul
goto loop
"@ | Set-Content -Path (Join-Path $Dir 'run.cmd') -Encoding ASCII

Write-Host '== Demarrage automatique ==' -ForegroundColor Cyan
# (Windows PowerShell 5.1 : un message d'erreur d'un programme externe arreterait le script en mode Stop)
$ErrorActionPreference = 'Continue'
cmd /c "schtasks /end /tn `"$Task`" >nul 2>&1"
schtasks /create /tn $Task /tr "`"$Dir\run.cmd`"" /sc onstart /ru SYSTEM /rl HIGHEST /f | Out-Null
# Windows arrete d'office une tache planifiee au bout de 3 jours ("Stop the task if it runs longer than 3 days") :
# le serveur passait "hors ligne" alors que la machine etait allumee (05/12/2026). Limite retiree.
try { $t = Get-ScheduledTask -TaskName $Task; $t.Settings.ExecutionTimeLimit = 'PT0S'; Set-ScheduledTask -InputObject $t | Out-Null } catch { Write-Host 'Limite de duree de la tache non retiree (a faire a la main dans le Planificateur de taches).' -ForegroundColor Yellow }
schtasks /run /tn $Task | Out-Null
Start-Sleep -Seconds 20
Write-Host ''
Write-Host 'Installe. Dernieres lignes du journal :' -ForegroundColor Green
if (Test-Path (Join-Path $Dir 'worker.log')) { Get-Content (Join-Path $Dir 'worker.log') -Tail 8 }
Write-Host ''
Write-Host "Journal complet : $Dir\worker.log  -  Arreter : schtasks /end /tn `"$Task`"  -  Relancer : schtasks /run /tn `"$Task`""
