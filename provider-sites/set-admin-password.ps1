# Sets the VoltParts and Mendwell admin password as a Cloudflare Secret on both shop backends.
# A Secret survives every deploy (a dashboard Text variable does not). Run it yourself:
#   C:\W3GENT\provider-sites\set-admin-password.ps1
# The password is typed hidden, twice, and is never printed, saved to a file or put on a command line.
$ErrorActionPreference = "Stop"
$backend = Join-Path $PSScriptRoot "backend-worker"

function Read-Hidden([string]$prompt) {
  $secure = Read-Host -Prompt $prompt -AsSecureString
  $ptr = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($secure)
  try { return [Runtime.InteropServices.Marshal]::PtrToStringBSTR($ptr) } finally { [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($ptr) }
}

$first = Read-Hidden "New admin password (at least 8 characters)"
if ($first.Length -lt 8) { Write-Host "Too short: use at least 8 characters. Nothing was changed." -ForegroundColor Red; exit 1 }
$second = Read-Hidden "Type it again"
if ($first -cne $second) { Write-Host "The two didn't match. Nothing was changed." -ForegroundColor Red; exit 1 }

# Node hands the exact characters to wrangler on stdin (no added newline); the value travels in an
# environment variable of this process only, and is removed straight after.
$env:W3_ADMIN_PW = $first
$failed = $false
try {
  foreach ($shop in @("voltparts", "mendwell")) {
    Write-Host "Saving it on $shop..."
    node -e "const r=require('child_process').spawnSync('npx',['wrangler','secret','put','ADMIN_PASSWORD','--env','$shop'],{cwd:process.argv[1],input:process.env.W3_ADMIN_PW,shell:true,encoding:'utf8'});process.stdout.write((r.stdout||'').split('\n').filter(l=>/Success|ERROR/.test(l)).join('\n')+'\n');process.exit(r.status??1)" "$backend"
    if ($LASTEXITCODE -ne 0) { $failed = $true; Write-Host "Couldn't save it on $shop." -ForegroundColor Red }
  }
} finally {
  Remove-Item Env:W3_ADMIN_PW -ErrorAction SilentlyContinue
}
if ($failed) { exit 1 }

# Check it works: sign in once on each shop's own admin.
Start-Sleep -Seconds 5
foreach ($site in @("https://voltparts-agentic.vercel.app", "https://mendwell-agentic.vercel.app")) {
  $body = @{ password = $first } | ConvertTo-Json -Compress
  try {
    $r = Invoke-RestMethod -Method Post -Uri "$site/api/admin/session" -Headers @{ origin = $site } -ContentType "application/json" -Body $body
    if ($r.ok) { Write-Host "Signed in on $site/admin: OK" -ForegroundColor Green } else { Write-Host "$site/admin said: $($r.reason)" -ForegroundColor Yellow }
  } catch {
    Write-Host "$site/admin didn't accept it yet ($($_.Exception.Message)). Wait a minute and sign in on the page." -ForegroundColor Yellow
  }
}
$first = $null; $second = $null
Write-Host "Done. The password is saved as a Secret on both shops and stays through deploys."
