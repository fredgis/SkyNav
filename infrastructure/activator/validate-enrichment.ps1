$ErrorActionPreference = "Stop"
$kustoUri = "https://trd-ffprrd00faf5j0ujxf.z4.kusto.fabric.microsoft.com"
$dbName = "skynav-eventhouse"
$kustoToken = az account get-access-token --resource $kustoUri --query accessToken -o tsv
$kHeaders = @{ Authorization = "Bearer $kustoToken"; "Content-Type" = "application/json" }

function Run-Q {
    param([string]$label, [string]$csl)
    $body = @{ csl = $csl; db = $dbName } | ConvertTo-Json -Depth 5
    try {
        $r = Invoke-RestMethod -Uri "$kustoUri/v1/rest/query" -Headers $kHeaders -Method Post -Body $body
        $rows = $r.Tables[0].Rows
        Write-Host "$label : $($rows.Count) rows"
        foreach ($row in $rows) {
            Write-Host "  $($row -join ' | ')"
        }
    } catch {
        Write-Host "$label : ERR - $($_.ErrorDetails.Message)"
    }
}

# Test 1: Balloon enrichment join
Run-Q "Balloon enrichment" @"
iq_balloons
| project balloon_id, registration, envelope_type, envelope_volume_m3, max_payload_kg, max_passengers
"@

# Test 2: Pilot enrichment via junction
Run-Q "Pilot enrichment" @"
iq_pilot_balloon_certification
| join kind=leftouter (iq_pilots | project pilot_id, pilot_name_iq = name, contact_phone, contact_email) on pilot_id
| project balloon_id, pilot_name_iq, certification_level, contact_phone
"@

# Test 3: Nearest sites from Amboise position
Run-Q "Sites from Amboise" @"
datatable(lat:real, lon:real)[47.413, 0.982]
| extend dummy=1
| join kind=inner (iq_sites | where site_type in ('landing','both') | extend dummy=1) on dummy
| extend distance_km = round(geo_distance_2points(lon, lat, longitude, latitude) / 1000.0, 2)
| sort by distance_km asc
| project name, distance_km, site_type
"@

# Test 4: Restricted zones near Tours Airport (within 2km of centroid)
Run-Q "Zones near Tours" @"
datatable(balloon_lat:real, balloon_lon:real)[47.44, 0.73]
| extend dummy=1
| join kind=inner (iq_restricted_zones | where is_active == true | extend dummy=1) on dummy
| extend distance_m = geo_distance_2points(balloon_lon, balloon_lat, centroid_lon, centroid_lat)
| where distance_m < 2000
| project name, zone_type, round(distance_m, 0), controlling_authority
"@

# Test 5: Active flights
Run-Q "Active flights" @"
iq_flights
| where status == 'active'
| project balloon_id, flight_id, flight_hours, departure_time
"@

# Test 6: balloon_telemetry schema verify
Run-Q "Telemetry schema (battery_pct)" "balloon_telemetry | getschema | where ColumnName == 'battery_pct'"

Write-Host "`n=== E2E ENRICHMENT VALIDATION COMPLETE ==="
