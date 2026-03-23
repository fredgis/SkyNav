#!/usr/bin/env pwsh
# Populate IQ ontology tables with test seed data for Activator rule enrichment
# Tables: iq_balloons, iq_pilots, iq_pilot_balloon_certification, iq_sites,
#          iq_restricted_zones, iq_flights

$ErrorActionPreference = "Stop"

$kustoUri = "https://trd-ffprrd00faf5j0ujxf.z4.kusto.fabric.microsoft.com"
$dbName   = "skynav-eventhouse"

Write-Host "=== Getting Kusto token ==="
$kustoToken = az account get-access-token --resource $kustoUri --query accessToken -o tsv
Write-Host "Token: $($kustoToken.Length) chars"

$kHeaders = @{ Authorization = "Bearer $kustoToken"; "Content-Type" = "application/json" }

function Invoke-KustoMgmt {
    param([string]$csl)
    $body = @{ csl = $csl; db = $dbName } | ConvertTo-Json -Depth 5
    Invoke-RestMethod -Uri "$kustoUri/v1/rest/mgmt" -Headers $kHeaders -Method Post -Body $body
}

function Invoke-KustoQuery {
    param([string]$csl)
    $body = @{ csl = $csl; db = $dbName } | ConvertTo-Json -Depth 5
    Invoke-RestMethod -Uri "$kustoUri/v1/rest/query" -Headers $kHeaders -Method Post -Body $body
}

# ============================================================================
# Step 1: Create IQ tables
# ============================================================================
Write-Host "`n=== Step 1: Create IQ ontology tables ==="

$tables = @(
    @{
        name = "iq_balloons"
        schema = "(balloon_id: string, registration: string, balloon_name: string, envelope_type: string, envelope_volume_m3: real, max_payload_kg: real, max_passengers: int)"
    },
    @{
        name = "iq_pilots"
        schema = "(pilot_id: string, name: string, license_number: string, contact_phone: string, contact_email: string)"
    },
    @{
        name = "iq_pilot_balloon_certification"
        schema = "(pilot_id: string, balloon_id: string, certification_level: string, certified_date: datetime, expires_date: datetime)"
    },
    @{
        name = "iq_sites"
        schema = "(site_id: string, name: string, latitude: real, longitude: real, elevation_m: real, facilities: string, site_type: string)"
    },
    @{
        name = "iq_restricted_zones"
        schema = "(zone_id: string, name: string, boundary_geojson: dynamic, centroid_lat: real, centroid_lon: real, altitude_floor_m: real, altitude_ceiling_m: real, controlling_authority: string, active_start: datetime, active_end: datetime, is_active: bool, zone_type: string)"
    },
    @{
        name = "iq_flights"
        schema = "(flight_id: string, balloon_id: string, pilot_id: string, departure_time: datetime, landing_time: datetime, departure_site_id: string, landing_site_id: string, flight_hours: real, status: string)"
    }
)

foreach ($t in $tables) {
    try {
        Invoke-KustoMgmt -csl ".create-merge table $($t.name) $($t.schema)"
        Write-Host "  OK: $($t.name)"
    } catch {
        Write-Host "  ERR $($t.name): $($_.ErrorDetails.Message)"
    }
}

# ============================================================================
# Step 2: Seed iq_balloons (3 records matching fleet.yaml)
# ============================================================================
Write-Host "`n=== Step 2: Seed iq_balloons ==="

$cmd = @"
.set-or-replace iq_balloons <|
datatable(balloon_id:string, registration:string, balloon_name:string, envelope_type:string, envelope_volume_m3:real, max_payload_kg:real, max_passengers:int)
[
  "B-001", "F-HBRS", "Le Roi Soleil", "Cameron A-210", 5950.0, 340.0, 6,
  "B-002", "F-HBEL", "Belle Etoile", "Ultramagic N-355", 10050.0, 560.0, 8,
  "B-003", "F-HLMJ", "Loire Majestueuse", "Kubicek BB30Z", 8500.0, 450.0, 4
]
"@
try {
    Invoke-KustoMgmt -csl $cmd
    $cnt = Invoke-KustoQuery -csl "iq_balloons | count"
    Write-Host "  OK: $($cnt.Tables[0].Rows[0][0]) records"
} catch {
    Write-Host "  ERR: $($_.ErrorDetails.Message)"
}

# ============================================================================
# Step 3: Seed iq_pilots (3 pilots)
# ============================================================================
Write-Host "`n=== Step 3: Seed iq_pilots ==="

$cmd = @"
.set-or-replace iq_pilots <|
  print pilot_id="P-001", name="Jean-Pierre Blanchard", license_number="FR-BPL-2019-0042", contact_phone="+33 6 12 34 56 78", contact_email="jp.blanchard@skynav.fr"
| union (print pilot_id="P-002", name="Sophie Duval", license_number="FR-BPL-2020-0118", contact_phone="+33 6 23 45 67 89", contact_email="s.duval@skynav.fr")
| union (print pilot_id="P-003", name="Antoine Lefèvre", license_number="FR-BPL-2018-0007", contact_phone="+33 6 34 56 78 90", contact_email="a.lefevre@skynav.fr")
"@
try {
    Invoke-KustoMgmt -csl $cmd
    $cnt = Invoke-KustoQuery -csl "iq_pilots | count"
    Write-Host "  OK: $($cnt.Tables[0].Rows[0][0]) records"
} catch {
    Write-Host "  ERR: $($_.ErrorDetails.Message)"
}

# ============================================================================
# Step 4: Seed iq_pilot_balloon_certification (junction)
# ============================================================================
Write-Host "`n=== Step 4: Seed iq_pilot_balloon_certification ==="

$cmd = @"
.set-or-replace iq_pilot_balloon_certification <|
  print pilot_id="P-001", balloon_id="B-001", certification_level="Night-Flight Certified", certified_date=datetime(2023-03-15), expires_date=datetime(2026-03-15)
| union (print pilot_id="P-002", balloon_id="B-002", certification_level="Altitude Certified", certified_date=datetime(2023-06-01), expires_date=datetime(2026-06-01))
| union (print pilot_id="P-003", balloon_id="B-003", certification_level="Standard", certified_date=datetime(2022-11-20), expires_date=datetime(2025-11-20))
"@
try {
    Invoke-KustoMgmt -csl $cmd
    $cnt = Invoke-KustoQuery -csl "iq_pilot_balloon_certification | count"
    Write-Host "  OK: $($cnt.Tables[0].Rows[0][0]) records"
} catch {
    Write-Host "  ERR: $($_.ErrorDetails.Message)"
}

# ============================================================================
# Step 5: Seed iq_sites (3 Loire Valley sites)
# ============================================================================
Write-Host "`n=== Step 5: Seed iq_sites ==="

$cmd = @"
.set-or-replace iq_sites <|
  print site_id="S-001", name="Amboise", latitude=47.4133, longitude=0.9822, elevation_m=60.0, facilities="Parking, fuel depot, crew shelter", site_type="both"
| union (print site_id="S-002", name="Chenonceau", latitude=47.3249, longitude=1.0703, elevation_m=55.0, facilities="Parking, first aid kit", site_type="both")
| union (print site_id="S-003", name="Chaumont-sur-Loire", latitude=47.4791, longitude=1.1818, elevation_m=70.0, facilities="Parking, trailer access, wind sock", site_type="landing")
"@
try {
    Invoke-KustoMgmt -csl $cmd
    $cnt = Invoke-KustoQuery -csl "iq_sites | count"
    Write-Host "  OK: $($cnt.Tables[0].Rows[0][0]) records"
} catch {
    Write-Host "  ERR: $($_.ErrorDetails.Message)"
}

# ============================================================================
# Step 6: Seed iq_restricted_zones (Tours Airport CTR)
# ============================================================================
Write-Host "`n=== Step 6: Seed iq_restricted_zones ==="

$cmd = @"
.set-or-replace iq_restricted_zones <|
  print zone_id="RZ-001", name="Tours Airport CTR", boundary_geojson=dynamic({"type":"Polygon","coordinates":[[[0.68,47.40],[0.78,47.40],[0.78,47.48],[0.68,47.48],[0.68,47.40]]]}), centroid_lat=47.4400, centroid_lon=0.7300, altitude_floor_m=0.0, altitude_ceiling_m=1500.0, controlling_authority="Tours TWR / SNA Centre-Est", active_start=datetime(2025-01-01), active_end=datetime(2025-12-31), is_active=true, zone_type="airport"
| union (print zone_id="RZ-002", name="Military Training Area Alpha", boundary_geojson=dynamic({"type":"Polygon","coordinates":[[[1.10,47.35],[1.20,47.35],[1.20,47.42],[1.10,47.42],[1.10,47.35]]]}), centroid_lat=47.3850, centroid_lon=1.1500, altitude_floor_m=300.0, altitude_ceiling_m=3000.0, controlling_authority="CDAOA / Armée de l'Air", active_start=datetime(2025-06-01), active_end=datetime(2025-09-30), is_active=true, zone_type="military")
"@
try {
    Invoke-KustoMgmt -csl $cmd
    $cnt = Invoke-KustoQuery -csl "iq_restricted_zones | count"
    Write-Host "  OK: $($cnt.Tables[0].Rows[0][0]) records"
} catch {
    Write-Host "  ERR: $($_.ErrorDetails.Message)"
}

# ============================================================================
# Step 7: Seed iq_flights (1 active flight per balloon)
# ============================================================================
Write-Host "`n=== Step 7: Seed iq_flights ==="

$now = [DateTime]::UtcNow
$dep1 = $now.AddHours(-2).ToString("yyyy-MM-ddTHH:mm:ssZ")
$dep2 = $now.AddHours(-1.5).ToString("yyyy-MM-ddTHH:mm:ssZ")
$dep3 = $now.AddHours(-1).ToString("yyyy-MM-ddTHH:mm:ssZ")

$cmd = @"
.set-or-replace iq_flights <|
  print flight_id="FL-20250718-001", balloon_id="B-001", pilot_id="P-001", departure_time=datetime($dep1), landing_time=datetime(null), departure_site_id="S-001", landing_site_id="", flight_hours=2.0, status="active"
| union (print flight_id="FL-20250718-002", balloon_id="B-002", pilot_id="P-002", departure_time=datetime($dep2), landing_time=datetime(null), departure_site_id="S-002", landing_site_id="", flight_hours=1.5, status="active")
| union (print flight_id="FL-20250718-003", balloon_id="B-003", pilot_id="P-003", departure_time=datetime($dep3), landing_time=datetime(null), departure_site_id="S-003", landing_site_id="", flight_hours=1.0, status="active")
"@
try {
    Invoke-KustoMgmt -csl $cmd
    $cnt = Invoke-KustoQuery -csl "iq_flights | count"
    Write-Host "  OK: $($cnt.Tables[0].Rows[0][0]) records"
} catch {
    Write-Host "  ERR: $($_.ErrorDetails.Message)"
}

# ============================================================================
# Step 8: Verify all tables
# ============================================================================
Write-Host "`n=== Step 8: Verification ==="

$iqTables = @("iq_balloons", "iq_pilots", "iq_pilot_balloon_certification", "iq_sites", "iq_restricted_zones", "iq_flights")
foreach ($tn in $iqTables) {
    try {
        $cnt = Invoke-KustoQuery -csl "$tn | count"
        $n = $cnt.Tables[0].Rows[0][0]
        $status = if ($n -gt 0) { "OK" } else { "EMPTY" }
        Write-Host "  $status : $tn = $n rows"
    } catch {
        Write-Host "  ERR : $tn - $($_.ErrorDetails.Message)"
    }
}

Write-Host "`n=== IQ ONTOLOGY SEED COMPLETE ==="
