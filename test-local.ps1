$ErrorActionPreference='Stop'
$env:Path="C:\Program Files\PostgreSQL\17\bin;$env:Path"
$env:PGDATA="$env:TEMP\mirro-$([guid]::NewGuid())"
$env:PGPORT='55439'
$env:PGHOST='127.0.0.1'
$env:PGUSER='postgres'
$env:PGDATABASE='postgres'
$env:JWT_SECRET=[guid]::NewGuid().ToString()
$env:INTERNAL_SECRET=[guid]::NewGuid().ToString()
$env:ENABLE_EVAL='true'
$env:WS_PORT='15434'
$env:INTERNAL_PORT='15435'
$env:SYNC_API_URL='http://127.0.0.1:15435'
$env:ConnectionStrings__Mirro='Host=127.0.0.1;Port=55439;Database=postgres;Username=postgres'
$env:AI_KEY='local-fixture'
$env:AI_URL='http://127.0.0.1:15438'
$env:AI_MODEL='fixture'
$env:ASPNETCORE_URLS='http://127.0.0.1:15436'
$env:Logging__LogLevel__Default='Information'
initdb -U postgres -A trust -E UTF8 --locale=C --no-sync | Out-Null
if($LASTEXITCODE){throw 'initdb'}
pg_ctl -l "$env:PGDATA/server.log" -o "-p 55439 -h 127.0.0.1" start
if($LASTEXITCODE){Get-Content "$env:PGDATA/server.log";throw 'pg_ctl'}
$children=@()
try{
 psql -v ON_ERROR_STOP=1 -f schema.sql | Out-Null
 if($LASTEXITCODE){throw 'schema'}
 function Start-TestProcess($program,$arguments,$label){
   Start-Process -WindowStyle Hidden -PassThru -FilePath $program -ArgumentList $arguments -RedirectStandardError "$env:PGDATA/$label.err" -RedirectStandardOutput "$env:PGDATA/$label.log"
 }
 $children+=Start-TestProcess dotnet '"Ai Whiteboard/bin/Release/net10.0/Ai Whiteboard.dll"' api
 $children+=Start-TestProcess node 'sync-server/worker.mjs' worker
 $children+=Start-TestProcess node 'sync-server/server.mjs' sync
 Start-Sleep 10
 node frontend/integration.mjs
 if($LASTEXITCODE){throw 'integration'}
 $children[-1].Kill()
 $children[-1].WaitForExit()
 $children+=Start-TestProcess node 'sync-server/server.mjs' restart
 Start-Sleep 2
 node frontend/integration.mjs restart
 if($LASTEXITCODE){throw 'restart'}
 $children+=Start-TestProcess node 'frontend/provider-fixture.mjs' fixture
 node frontend/browser-test.mjs
 if($LASTEXITCODE){throw 'browser'}
} catch {
 Get-Content "$env:PGDATA/*.err" -Tail 12
 Get-Content "$env:PGDATA/api.log" -First 12
 throw
} finally {
 foreach($child in $children){if(!$child.HasExited){$child.Kill()}}
 pg_ctl stop -m fast
}

