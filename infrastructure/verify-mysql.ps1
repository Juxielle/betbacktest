param([Parameter(Mandatory)][string]$MySqlBin)
$ErrorActionPreference = 'Stop'
$mysql = Join-Path $MySqlBin 'mysql.exe'
$dump = Join-Path $MySqlBin 'mysqldump.exe'
$server = @('--no-defaults','--host=127.0.0.1','--port=3306','--user=root')
$id = [guid]::NewGuid().ToString('N')
$source = "betlab_ci_$id"
$restore = "betlab_restore_$id"
$backup = Join-Path ([System.IO.Path]::GetTempPath()) "$source.sql"
$created = @()
$previous = @{}
$settings = @{APP_ENV='testing';DB_URL='';DB_HOST='127.0.0.1';DB_USERNAME='root';DB_PASSWORD='';DB_PORT='3306';DB_CONNECTION='mysql';DB_DATABASE=$source;APP_CONFIG_CACHE="$backup.php";SESSION_DRIVER='array';CACHE_STORE='array'}
Push-Location (Join-Path $PSScriptRoot '../backend')
try {
 foreach ($key in $settings.Keys) {
  $previous[$key] = [Environment]::GetEnvironmentVariable($key)
  [Environment]::SetEnvironmentVariable($key,$settings[$key])
 }
 foreach ($database in @($source,$restore)) {
  & $mysql @server -e "CREATE DATABASE $database"
  if ($LASTEXITCODE) {throw 'Cannot create disposable schema'}
  $created += $database
 }
 php vendor/bin/phpunit --filter ConcurrentLedgerTest
 if ($LASTEXITCODE) {throw 'Concurrency test failed'}
 & $dump @server --single-transaction --set-gtid-purged=OFF --no-tablespaces --triggers "--result-file=$backup" $source
 if ($LASTEXITCODE) {throw 'Backup failed'}
 $path = $backup.Replace('\','/')
 & $mysql @server $restore -e "source $path"
 if ($LASTEXITCODE) {throw 'Restore failed'}
 $env:DB_DATABASE = $restore
 php artisan lab:reconcile
 if ($LASTEXITCODE) {throw 'Ledger mismatch'}
 $check = & $mysql @server --skip-column-names $restore -e "SELECT COUNT(*) FROM portfolios WHERE available_balance=30.00"
 if ($LASTEXITCODE -or $check -ne '1') {throw 'Unexpected restored balance'}
 $triggers = & $mysql @server --skip-column-names $restore -e "SELECT COUNT(*) FROM information_schema.triggers WHERE trigger_schema=DATABASE()"
 if ($LASTEXITCODE -or [int]$triggers -lt 6) {throw 'Missing immutability triggers'}
 Write-Output 'Restore and reconciliation passed'
} finally {
 foreach ($database in $created) {
  if ($database -in @("betlab_ci_$id","betlab_restore_$id")) {
   & $mysql @server -e "DROP DATABASE $database"
   if ($LASTEXITCODE) {Write-Warning "Cleanup failed for $database"}
  }
 }
 if (Test-Path -LiteralPath $backup) {Remove-Item -LiteralPath $backup}
 foreach ($key in $previous.Keys) {[Environment]::SetEnvironmentVariable($key,$previous[$key])}
 Pop-Location
}
