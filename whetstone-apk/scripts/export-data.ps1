# Copies the words, phrases and one user's stars and scores from the running app's database
# into data/seed.json, which the APK loads on its first start.
# The file is written inside the container and copied out, because PowerShell 5.1 would
# mangle accented letters if psql's output went through the console.
param(
  [string]$Email,
  [string]$Container = 'whetstone-db-1'
)
$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$db = 'psql -U whetstone_admin -d whetstone -v ON_ERROR_STOP=1 -At'

if (-not $Email) {
  $emails = @(docker exec $Container sh -c "$db -c 'SELECT email FROM users ORDER BY id'")
  if ($LASTEXITCODE -ne 0) { throw 'Could not reach the database. Is the app running?' }
  if ($emails.Count -ne 1) { throw "Choose a user with -Email: $($emails -join ', ')" }
  $Email = $emails[0]
}
if ($Email -notmatch '^[^''"\s`$\\]+$') { throw 'That email has characters this script cannot pass on' }

docker cp "$PSScriptRoot\export.sql" "${Container}:/tmp/whetstone-export.sql"
docker exec $Container sh -c "$db -v email='$Email' -f /tmp/whetstone-export.sql -o /tmp/whetstone-seed.json"
if ($LASTEXITCODE -ne 0) { throw 'The export failed' }
New-Item -ItemType Directory -Force "$root\data" | Out-Null
docker cp "${Container}:/tmp/whetstone-seed.json" "$root\data\seed.json"
docker exec $Container rm -f /tmp/whetstone-export.sql /tmp/whetstone-seed.json

$seed = Get-Content -Raw -Encoding UTF8 "$root\data\seed.json" | ConvertFrom-Json
if (-not $seed) { throw "No user with the email $Email" }
"Exported $($seed.words.Count) words and $($seed.phrases.Count) phrases for $($seed.email)"
