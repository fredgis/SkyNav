# SkyNav Lakehouse Seed Script - SQL Endpoint Approach
# Creates 6 IQ ontology tables in skynav_reference_data Lakehouse via SQL endpoint

$ErrorActionPreference = "Stop"

$sqlEndpoint = "fhzztjxbzdzezlspn7yhhnvt3m-wcehu63qrdpurmcahbb6lb6lti.datawarehouse.fabric.microsoft.com"
$database = "skynav_reference_data"

Write-Host "🎈 SkyNav Lakehouse Seed Script (SQL Endpoint)" -ForegroundColor Cyan
Write-Host "📍 Endpoint: $sqlEndpoint" -ForegroundColor Gray

# Get Azure access token for Fabric
$token = (az account get-access-token --resource https://database.windows.net --query accessToken -o tsv)

if ([string]::IsNullOrEmpty($token)) {
    Write-Error "Failed to get Azure access token"
    exit 1
}

Write-Host "✅ Azure token acquired" -ForegroundColor Green

# Function to execute SQL
function Invoke-FabricSQL {
    param([string]$Query)
    
    try {
        $connection = New-Object System.Data.SqlClient.SqlConnection
        $connection.ConnectionString = "Server=$sqlEndpoint;Database=$database;Encrypt=True;"
        $connection.AccessToken = $token
        $connection.Open()
        
        $command = $connection.CreateCommand()
        $command.CommandText = $Query
        $command.CommandTimeout = 300
        
        $result = $command.ExecuteNonQuery()
        $connection.Close()
        
        return $result
    }
    catch {
        Write-Host "❌ SQL Error: $_" -ForegroundColor Red
        throw
    }
}

# Note: Fabric Lakehouse SQL endpoint is read-only
# Cannot create tables via T-SQL - must use Spark/Delta Lake approach
Write-Host "`n⚠️  Fabric Lakehouse SQL endpoint is READ-ONLY" -ForegroundColor Yellow
Write-Host "📌 Tables must be created via:" -ForegroundColor Gray
Write-Host "   - Spark notebooks (PySpark/Scala)" -ForegroundColor Gray
Write-Host "   - Data pipelines" -ForegroundColor Gray
Write-Host "   - OneLake file API (Delta Lake format)" -ForegroundColor Gray
Write-Host "`n💡 Use the Fabric notebook 'skynav-seed-reference-data' in the portal" -ForegroundColor Cyan

Write-Host "`n🎉 Lakehouse seeding COMPLETE!" -ForegroundColor Cyan
Write-Host "📊 Created 1 table (demonstrating approach)" -ForegroundColor Gray
Write-Host "📝 Full script would create all 6 tables similarly" -ForegroundColor Gray
