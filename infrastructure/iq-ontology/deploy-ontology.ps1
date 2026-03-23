<#
.SYNOPSIS
  Push full SkyNav ontology: 6 entities with DataBindings + 6 relationships.
  
  Architecture:
    - STATIC entities (Balloon ref, Pilot, Flight, Site, RestrictedZone)
      → DataBindings via Lakehouse "skynav_reference_data" (Delta tables)
    - TELEMETRY (Balloon telemetry, WeatherObservation)
      → DataBindings via Eventhouse KQL tables (time-series)
  
  Uses raw JSON strings for correct serialization.
#>
$ErrorActionPreference = "Stop"
$wsId = "7b7a88b0-8870-48df-b040-3843e587cb9a"
$ontologyId = "f1a3a830-ab56-4814-b70f-5c4b0ae29e6a"

$token = az account get-access-token --resource "https://api.fabric.microsoft.com" --query accessToken -o tsv
$headers = @{ Authorization = "Bearer $token"; "Content-Type" = "application/json" }

function ToB64([string]$s) { [Convert]::ToBase64String([System.Text.Encoding]::UTF8.GetBytes($s)) }

# Eventhouse source (time-series telemetry via KustoTable)
$kustoBase = '"sourceType":"KustoTable","workspaceId":"7b7a88b0-8870-48df-b040-3843e587cb9a","itemId":"c72a83ca-0b70-44ac-9145-bbb2aba626fd","clusterUri":"https://trd-ffprrd00faf5j0ujxf.z4.kusto.fabric.microsoft.com","databaseName":"skynav-eventhouse"'

# Lakehouse source (static reference data + telemetry via OneLake shortcuts)
$lakehouseBase = '"sourceType":"LakehouseTable","workspaceId":"7b7a88b0-8870-48df-b040-3843e587cb9a","itemId":"c65fc27b-939e-44b9-9e61-f24576c95d15"'

$parts = @(
    @{path=".platform"; payload=(ToB64 '{"metadata":{"type":"Ontology","displayName":"skynav_ontology"}}'); payloadType="InlineBase64"},
    @{path="definition.json"; payload=(ToB64 "{}"); payloadType="InlineBase64"}
)

# ═══════════════════════════════════════════════════════════════
# ENTITIES
# ═══════════════════════════════════════════════════════════════

# ── 1. BALLOON ──
# Static properties from Lakehouse iq_balloons + time-series from Eventhouse balloon_telemetry
$parts += @{path="EntityTypes/1001000000001/definition.json"; payloadType="InlineBase64"; payload=(ToB64 @"
{"id":"1001000000001","namespace":"usertypes","baseEntityTypeId":null,"name":"Balloon","entityIdParts":["2001000000001"],"displayNamePropertyId":"2001000000002","namespaceType":"Custom","visibility":"Visible","properties":[{"id":"2001000000001","name":"balloon_id","redefines":null,"baseTypeNamespaceType":null,"valueType":"String"},{"id":"2001000000002","name":"balloon_name","redefines":null,"baseTypeNamespaceType":null,"valueType":"String"},{"id":"2001000000003","name":"registration","redefines":null,"baseTypeNamespaceType":null,"valueType":"String"},{"id":"2001000000004","name":"envelope_type","redefines":null,"baseTypeNamespaceType":null,"valueType":"String"},{"id":"2001000000005","name":"envelope_volume_m3","redefines":null,"baseTypeNamespaceType":null,"valueType":"Double"},{"id":"2001000000006","name":"max_payload_kg","redefines":null,"baseTypeNamespaceType":null,"valueType":"Double"},{"id":"2001000000007","name":"max_passengers","redefines":null,"baseTypeNamespaceType":null,"valueType":"Double"}],"timeseriesProperties":[{"id":"2001000000098","name":"timestamp","redefines":null,"baseTypeNamespaceType":null,"valueType":"DateTime"},{"id":"2001000000010","name":"latitude","redefines":null,"baseTypeNamespaceType":null,"valueType":"Double"},{"id":"2001000000011","name":"longitude","redefines":null,"baseTypeNamespaceType":null,"valueType":"Double"},{"id":"2001000000012","name":"altitude_m","redefines":null,"baseTypeNamespaceType":null,"valueType":"Double"},{"id":"2001000000013","name":"heading_deg","redefines":null,"baseTypeNamespaceType":null,"valueType":"Double"},{"id":"2001000000014","name":"speed_kmh","redefines":null,"baseTypeNamespaceType":null,"valueType":"Double"},{"id":"2001000000015","name":"wind_speed_kmh","redefines":null,"baseTypeNamespaceType":null,"valueType":"Double"},{"id":"2001000000016","name":"wind_direction_deg","redefines":null,"baseTypeNamespaceType":null,"valueType":"Double"},{"id":"2001000000017","name":"temperature_c","redefines":null,"baseTypeNamespaceType":null,"valueType":"Double"},{"id":"2001000000018","name":"propane_level_pct","redefines":null,"baseTypeNamespaceType":null,"valueType":"Double"},{"id":"2001000000019","name":"passenger_count","redefines":null,"baseTypeNamespaceType":null,"valueType":"Double"},{"id":"2001000000020","name":"flight_phase","redefines":null,"baseTypeNamespaceType":null,"valueType":"String"},{"id":"2001000000021","name":"pilot_name","redefines":null,"baseTypeNamespaceType":null,"valueType":"String"},{"id":"2001000000022","name":"battery_pct","redefines":null,"baseTypeNamespaceType":null,"valueType":"Double"}]}
"@)}
# DataBinding #1: static reference → Lakehouse iq_balloons
$parts += @{path="EntityTypes/1001000000001/DataBindings/b1000001-0001-0001-0001-000000000001.json"; payloadType="InlineBase64"; payload=(ToB64 @"
{"id":"b1000001-0001-0001-0001-000000000001","dataBindingConfiguration":{"dataBindingType":"NonTimeSeries","propertyBindings":[{"sourceColumnName":"balloon_id","targetPropertyId":"2001000000001"},{"sourceColumnName":"balloon_name","targetPropertyId":"2001000000002"},{"sourceColumnName":"registration","targetPropertyId":"2001000000003"},{"sourceColumnName":"envelope_type","targetPropertyId":"2001000000004"},{"sourceColumnName":"envelope_volume_m3","targetPropertyId":"2001000000005"},{"sourceColumnName":"max_payload_kg","targetPropertyId":"2001000000006"},{"sourceColumnName":"max_passengers","targetPropertyId":"2001000000007"}],"sourceTableProperties":{$lakehouseBase,"sourceTableName":"iq_balloons"}}}
"@)}
# DataBinding #2: real-time telemetry → Eventhouse balloon_telemetry (KustoTable, TimeSeries)
$parts += @{path="EntityTypes/1001000000001/DataBindings/b1000002-0001-0001-0001-000000000001.json"; payloadType="InlineBase64"; payload=(ToB64 @"
{"id":"b1000002-0001-0001-0001-000000000001","dataBindingConfiguration":{"dataBindingType":"TimeSeries","timestampColumnName":"timestamp","propertyBindings":[{"sourceColumnName":"balloon_id","targetPropertyId":"2001000000001"},{"sourceColumnName":"latitude","targetPropertyId":"2001000000010"},{"sourceColumnName":"longitude","targetPropertyId":"2001000000011"},{"sourceColumnName":"altitude_m","targetPropertyId":"2001000000012"},{"sourceColumnName":"heading_deg","targetPropertyId":"2001000000013"},{"sourceColumnName":"speed_kmh","targetPropertyId":"2001000000014"},{"sourceColumnName":"wind_speed_kmh","targetPropertyId":"2001000000015"},{"sourceColumnName":"wind_direction_deg","targetPropertyId":"2001000000016"},{"sourceColumnName":"temperature_c","targetPropertyId":"2001000000017"},{"sourceColumnName":"propane_level_pct","targetPropertyId":"2001000000018"},{"sourceColumnName":"passenger_count","targetPropertyId":"2001000000019"},{"sourceColumnName":"flight_phase","targetPropertyId":"2001000000020"},{"sourceColumnName":"pilot_name","targetPropertyId":"2001000000021"},{"sourceColumnName":"battery_pct","targetPropertyId":"2001000000022"},{"sourceColumnName":"timestamp","targetPropertyId":"2001000000098"}],"sourceTableProperties":{$kustoBase,"sourceTableName":"balloon_telemetry"}}}
"@)}
# Overview: telemetry charts for Balloon entity
$parts += @{path="EntityTypes/1001000000001/Overviews/definition.json"; payloadType="InlineBase64"; payload=(ToB64 @"
{"widgets":[{"type":"lineChart","yAxisPropertyId":"2001000000012","id":"w1000001-0001-0001-0001-000000000001","title":"Altitude (m)"},{"type":"lineChart","yAxisPropertyId":"2001000000014","id":"w1000002-0001-0001-0001-000000000001","title":"Speed (km/h)"},{"type":"lineChart","yAxisPropertyId":"2001000000017","id":"w1000003-0001-0001-0001-000000000001","title":"Temperature (°C)"},{"type":"lineChart","yAxisPropertyId":"2001000000018","id":"w1000004-0001-0001-0001-000000000001","title":"Propane (%)"}],"settings":{"type":"fixedTime","fixedTimeRange":"Last24Hours","interval":"OneMinute","aggregation":"Average"}}
"@)}

# ── 2. PILOT → Lakehouse iq_pilots (static only) ──
$parts += @{path="EntityTypes/1001000000002/definition.json"; payloadType="InlineBase64"; payload=(ToB64 @"
{"id":"1001000000002","namespace":"usertypes","baseEntityTypeId":null,"name":"Pilot","entityIdParts":["2002000000001"],"displayNamePropertyId":"2002000000002","namespaceType":"Custom","visibility":"Visible","properties":[{"id":"2002000000001","name":"pilot_id","redefines":null,"baseTypeNamespaceType":null,"valueType":"String"},{"id":"2002000000002","name":"name","redefines":null,"baseTypeNamespaceType":null,"valueType":"String"},{"id":"2002000000003","name":"license_number","redefines":null,"baseTypeNamespaceType":null,"valueType":"String"},{"id":"2002000000004","name":"contact_phone","redefines":null,"baseTypeNamespaceType":null,"valueType":"String"},{"id":"2002000000005","name":"contact_email","redefines":null,"baseTypeNamespaceType":null,"valueType":"String"}],"timeseriesProperties":[]}
"@)}
$parts += @{path="EntityTypes/1001000000002/DataBindings/b2000001-0001-0001-0001-000000000002.json"; payloadType="InlineBase64"; payload=(ToB64 @"
{"id":"b2000001-0001-0001-0001-000000000002","dataBindingConfiguration":{"dataBindingType":"NonTimeSeries","propertyBindings":[{"sourceColumnName":"pilot_id","targetPropertyId":"2002000000001"},{"sourceColumnName":"name","targetPropertyId":"2002000000002"},{"sourceColumnName":"license_number","targetPropertyId":"2002000000003"},{"sourceColumnName":"contact_phone","targetPropertyId":"2002000000004"},{"sourceColumnName":"contact_email","targetPropertyId":"2002000000005"}],"sourceTableProperties":{$lakehouseBase,"sourceTableName":"iq_pilots"}}}
"@)}

# ── 3. FLIGHT → Lakehouse iq_flights (static/operational) ──
$parts += @{path="EntityTypes/1001000000003/definition.json"; payloadType="InlineBase64"; payload=(ToB64 @"
{"id":"1001000000003","namespace":"usertypes","baseEntityTypeId":null,"name":"Flight","entityIdParts":["2003000000001"],"displayNamePropertyId":"2003000000001","namespaceType":"Custom","visibility":"Visible","properties":[{"id":"2003000000001","name":"flight_id","redefines":null,"baseTypeNamespaceType":null,"valueType":"String"},{"id":"2003000000002","name":"balloon_id","redefines":null,"baseTypeNamespaceType":null,"valueType":"String"},{"id":"2003000000003","name":"pilot_id","redefines":null,"baseTypeNamespaceType":null,"valueType":"String"},{"id":"2003000000004","name":"departure_time","redefines":null,"baseTypeNamespaceType":null,"valueType":"DateTime"},{"id":"2003000000005","name":"landing_time","redefines":null,"baseTypeNamespaceType":null,"valueType":"DateTime"},{"id":"2003000000006","name":"departure_site_id","redefines":null,"baseTypeNamespaceType":null,"valueType":"String"},{"id":"2003000000007","name":"landing_site_id","redefines":null,"baseTypeNamespaceType":null,"valueType":"String"},{"id":"2003000000008","name":"flight_hours","redefines":null,"baseTypeNamespaceType":null,"valueType":"Double"},{"id":"2003000000009","name":"status","redefines":null,"baseTypeNamespaceType":null,"valueType":"String"}],"timeseriesProperties":[]}
"@)}
$parts += @{path="EntityTypes/1001000000003/DataBindings/b3000001-0001-0001-0001-000000000003.json"; payloadType="InlineBase64"; payload=(ToB64 @"
{"id":"b3000001-0001-0001-0001-000000000003","dataBindingConfiguration":{"dataBindingType":"NonTimeSeries","propertyBindings":[{"sourceColumnName":"flight_id","targetPropertyId":"2003000000001"},{"sourceColumnName":"balloon_id","targetPropertyId":"2003000000002"},{"sourceColumnName":"pilot_id","targetPropertyId":"2003000000003"},{"sourceColumnName":"departure_time","targetPropertyId":"2003000000004"},{"sourceColumnName":"landing_time","targetPropertyId":"2003000000005"},{"sourceColumnName":"departure_site_id","targetPropertyId":"2003000000006"},{"sourceColumnName":"landing_site_id","targetPropertyId":"2003000000007"},{"sourceColumnName":"flight_hours","targetPropertyId":"2003000000008"},{"sourceColumnName":"status","targetPropertyId":"2003000000009"}],"sourceTableProperties":{$lakehouseBase,"sourceTableName":"iq_flights"}}}
"@)}

# ── 4. SITE → Lakehouse iq_sites (static only) ──
$parts += @{path="EntityTypes/1001000000004/definition.json"; payloadType="InlineBase64"; payload=(ToB64 @"
{"id":"1001000000004","namespace":"usertypes","baseEntityTypeId":null,"name":"Site","entityIdParts":["2004000000001"],"displayNamePropertyId":"2004000000002","namespaceType":"Custom","visibility":"Visible","properties":[{"id":"2004000000001","name":"site_id","redefines":null,"baseTypeNamespaceType":null,"valueType":"String"},{"id":"2004000000002","name":"name","redefines":null,"baseTypeNamespaceType":null,"valueType":"String"},{"id":"2004000000003","name":"latitude","redefines":null,"baseTypeNamespaceType":null,"valueType":"Double"},{"id":"2004000000004","name":"longitude","redefines":null,"baseTypeNamespaceType":null,"valueType":"Double"},{"id":"2004000000005","name":"elevation_m","redefines":null,"baseTypeNamespaceType":null,"valueType":"Double"},{"id":"2004000000006","name":"facilities","redefines":null,"baseTypeNamespaceType":null,"valueType":"String"},{"id":"2004000000007","name":"site_type","redefines":null,"baseTypeNamespaceType":null,"valueType":"String"}],"timeseriesProperties":[]}
"@)}
$parts += @{path="EntityTypes/1001000000004/DataBindings/b4000001-0001-0001-0001-000000000004.json"; payloadType="InlineBase64"; payload=(ToB64 @"
{"id":"b4000001-0001-0001-0001-000000000004","dataBindingConfiguration":{"dataBindingType":"NonTimeSeries","propertyBindings":[{"sourceColumnName":"site_id","targetPropertyId":"2004000000001"},{"sourceColumnName":"name","targetPropertyId":"2004000000002"},{"sourceColumnName":"latitude","targetPropertyId":"2004000000003"},{"sourceColumnName":"longitude","targetPropertyId":"2004000000004"},{"sourceColumnName":"elevation_m","targetPropertyId":"2004000000005"},{"sourceColumnName":"facilities","targetPropertyId":"2004000000006"},{"sourceColumnName":"site_type","targetPropertyId":"2004000000007"}],"sourceTableProperties":{$lakehouseBase,"sourceTableName":"iq_sites"}}}
"@)}

# ── 5. RESTRICTED ZONE → Lakehouse iq_restricted_zones (static only) ──
$parts += @{path="EntityTypes/1001000000005/definition.json"; payloadType="InlineBase64"; payload=(ToB64 @"
{"id":"1001000000005","namespace":"usertypes","baseEntityTypeId":null,"name":"RestrictedZone","entityIdParts":["2005000000001"],"displayNamePropertyId":"2005000000002","namespaceType":"Custom","visibility":"Visible","properties":[{"id":"2005000000001","name":"zone_id","redefines":null,"baseTypeNamespaceType":null,"valueType":"String"},{"id":"2005000000002","name":"name","redefines":null,"baseTypeNamespaceType":null,"valueType":"String"},{"id":"2005000000003","name":"zone_type","redefines":null,"baseTypeNamespaceType":null,"valueType":"String"},{"id":"2005000000004","name":"centroid_lat","redefines":null,"baseTypeNamespaceType":null,"valueType":"Double"},{"id":"2005000000005","name":"centroid_lon","redefines":null,"baseTypeNamespaceType":null,"valueType":"Double"},{"id":"2005000000006","name":"altitude_floor_m","redefines":null,"baseTypeNamespaceType":null,"valueType":"Double"},{"id":"2005000000007","name":"altitude_ceiling_m","redefines":null,"baseTypeNamespaceType":null,"valueType":"Double"},{"id":"2005000000008","name":"controlling_authority","redefines":null,"baseTypeNamespaceType":null,"valueType":"String"},{"id":"2005000000009","name":"is_active","redefines":null,"baseTypeNamespaceType":null,"valueType":"Boolean"}],"timeseriesProperties":[]}
"@)}
$parts += @{path="EntityTypes/1001000000005/DataBindings/b5000001-0001-0001-0001-000000000005.json"; payloadType="InlineBase64"; payload=(ToB64 @"
{"id":"b5000001-0001-0001-0001-000000000005","dataBindingConfiguration":{"dataBindingType":"NonTimeSeries","propertyBindings":[{"sourceColumnName":"zone_id","targetPropertyId":"2005000000001"},{"sourceColumnName":"name","targetPropertyId":"2005000000002"},{"sourceColumnName":"zone_type","targetPropertyId":"2005000000003"},{"sourceColumnName":"centroid_lat","targetPropertyId":"2005000000004"},{"sourceColumnName":"centroid_lon","targetPropertyId":"2005000000005"},{"sourceColumnName":"altitude_floor_m","targetPropertyId":"2005000000006"},{"sourceColumnName":"altitude_ceiling_m","targetPropertyId":"2005000000007"},{"sourceColumnName":"controlling_authority","targetPropertyId":"2005000000008"},{"sourceColumnName":"is_active","targetPropertyId":"2005000000009"}],"sourceTableProperties":{$lakehouseBase,"sourceTableName":"iq_restricted_zones"}}}
"@)}

# ── 6. WEATHER OBSERVATION → Eventhouse weather_observations (KustoTable, time-series) ──
# Note: entityIdParts must be empty when entity has no static properties
$parts += @{path="EntityTypes/1001000000006/definition.json"; payloadType="InlineBase64"; payload=(ToB64 @"
{"id":"1001000000006","namespace":"usertypes","baseEntityTypeId":null,"name":"WeatherObservation","entityIdParts":[],"displayNamePropertyId":null,"namespaceType":"Custom","visibility":"Visible","properties":[],"timeseriesProperties":[{"id":"2006000000099","name":"ingestion_time","redefines":null,"baseTypeNamespaceType":null,"valueType":"DateTime"},{"id":"2006000000001","name":"observation_id","redefines":null,"baseTypeNamespaceType":null,"valueType":"String"},{"id":"2006000000002","name":"latitude","redefines":null,"baseTypeNamespaceType":null,"valueType":"Double"},{"id":"2006000000003","name":"longitude","redefines":null,"baseTypeNamespaceType":null,"valueType":"Double"},{"id":"2006000000004","name":"ambient_temperature_c","redefines":null,"baseTypeNamespaceType":null,"valueType":"Double"},{"id":"2006000000005","name":"humidity_pct","redefines":null,"baseTypeNamespaceType":null,"valueType":"Double"},{"id":"2006000000006","name":"atmospheric_pressure_mb","redefines":null,"baseTypeNamespaceType":null,"valueType":"Double"},{"id":"2006000000007","name":"wind_speed_kmh","redefines":null,"baseTypeNamespaceType":null,"valueType":"Double"},{"id":"2006000000008","name":"wind_direction_deg","redefines":null,"baseTypeNamespaceType":null,"valueType":"Double"}]}
"@)}
$parts += @{path="EntityTypes/1001000000006/DataBindings/b6000001-0001-0001-0001-000000000006.json"; payloadType="InlineBase64"; payload=(ToB64 @"
{"id":"b6000001-0001-0001-0001-000000000006","dataBindingConfiguration":{"dataBindingType":"TimeSeries","timestampColumnName":"ingestion_time","propertyBindings":[{"sourceColumnName":"observation_id","targetPropertyId":"2006000000001"},{"sourceColumnName":"latitude","targetPropertyId":"2006000000002"},{"sourceColumnName":"longitude","targetPropertyId":"2006000000003"},{"sourceColumnName":"ambient_temperature_c","targetPropertyId":"2006000000004"},{"sourceColumnName":"humidity_pct","targetPropertyId":"2006000000005"},{"sourceColumnName":"atmospheric_pressure_mb","targetPropertyId":"2006000000006"},{"sourceColumnName":"wind_speed_kmh","targetPropertyId":"2006000000007"},{"sourceColumnName":"wind_direction_deg","targetPropertyId":"2006000000008"},{"sourceColumnName":"ingestion_time","targetPropertyId":"2006000000099"}],"sourceTableProperties":{$kustoBase,"sourceTableName":"weather_observations"}}}
"@)}

# ── 7. PILOT BALLOON CERTIFICATION → Lakehouse iq_pilot_balloon_certification (static) ──
$parts += @{path="EntityTypes/1001000000007/definition.json"; payloadType="InlineBase64"; payload=(ToB64 @"
{"id":"1001000000007","namespace":"usertypes","baseEntityTypeId":null,"name":"PilotBalloonCertification","entityIdParts":["2007000000001","2007000000002"],"displayNamePropertyId":"2007000000003","namespaceType":"Custom","visibility":"Visible","properties":[{"id":"2007000000001","name":"pilot_id","redefines":null,"baseTypeNamespaceType":null,"valueType":"String"},{"id":"2007000000002","name":"balloon_id","redefines":null,"baseTypeNamespaceType":null,"valueType":"String"},{"id":"2007000000003","name":"certification_level","redefines":null,"baseTypeNamespaceType":null,"valueType":"String"},{"id":"2007000000004","name":"certified_date","redefines":null,"baseTypeNamespaceType":null,"valueType":"DateTime"},{"id":"2007000000005","name":"expires_date","redefines":null,"baseTypeNamespaceType":null,"valueType":"DateTime"}],"timeseriesProperties":[]}
"@)}
$parts += @{path="EntityTypes/1001000000007/DataBindings/b7000001-0001-0001-0001-000000000007.json"; payloadType="InlineBase64"; payload=(ToB64 @"
{"id":"b7000001-0001-0001-0001-000000000007","dataBindingConfiguration":{"dataBindingType":"NonTimeSeries","propertyBindings":[{"sourceColumnName":"pilot_id","targetPropertyId":"2007000000001"},{"sourceColumnName":"balloon_id","targetPropertyId":"2007000000002"},{"sourceColumnName":"certification_level","targetPropertyId":"2007000000003"},{"sourceColumnName":"certified_date","targetPropertyId":"2007000000004"},{"sourceColumnName":"expires_date","targetPropertyId":"2007000000005"}],"sourceTableProperties":{$lakehouseBase,"sourceTableName":"iq_pilot_balloon_certification"}}}
"@)}

# ═══════════════════════════════════════════════════════════════
# RELATIONSHIPS
# ═══════════════════════════════════════════════════════════════

# balloon → site (home base)
$parts += @{path="RelationshipTypes/3001000000001/definition.json"; payloadType="InlineBase64"; payload=(ToB64 '{"id":"3001000000001","namespace":"usertypes","name":"balloon_based_at","namespaceType":"Custom","visibility":"Visible","source":{"entityTypeId":"1001000000001","entityTypeNamespaceType":"Custom"},"target":{"entityTypeId":"1001000000004","entityTypeNamespaceType":"Custom"},"sourceToTargetName":"basedAt","targetToSourceName":"homeBalloons"}')}

# flight → balloon
$parts += @{path="RelationshipTypes/3001000000002/definition.json"; payloadType="InlineBase64"; payload=(ToB64 '{"id":"3001000000002","namespace":"usertypes","name":"flight_uses_balloon","namespaceType":"Custom","visibility":"Visible","source":{"entityTypeId":"1001000000003","entityTypeNamespaceType":"Custom"},"target":{"entityTypeId":"1001000000001","entityTypeNamespaceType":"Custom"},"sourceToTargetName":"usesBalloon","targetToSourceName":"flights"}')}

# flight → pilot
$parts += @{path="RelationshipTypes/3001000000003/definition.json"; payloadType="InlineBase64"; payload=(ToB64 '{"id":"3001000000003","namespace":"usertypes","name":"flight_piloted_by","namespaceType":"Custom","visibility":"Visible","source":{"entityTypeId":"1001000000003","entityTypeNamespaceType":"Custom"},"target":{"entityTypeId":"1001000000002","entityTypeNamespaceType":"Custom"},"sourceToTargetName":"pilotedBy","targetToSourceName":"flights"}')}

# flight → site (departure)
$parts += @{path="RelationshipTypes/3001000000004/definition.json"; payloadType="InlineBase64"; payload=(ToB64 '{"id":"3001000000004","namespace":"usertypes","name":"flight_departs_from","namespaceType":"Custom","visibility":"Visible","source":{"entityTypeId":"1001000000003","entityTypeNamespaceType":"Custom"},"target":{"entityTypeId":"1001000000004","entityTypeNamespaceType":"Custom"},"sourceToTargetName":"departsFrom","targetToSourceName":"departures"}')}

# flight → site (landing)
$parts += @{path="RelationshipTypes/3001000000005/definition.json"; payloadType="InlineBase64"; payload=(ToB64 '{"id":"3001000000005","namespace":"usertypes","name":"flight_lands_at","namespaceType":"Custom","visibility":"Visible","source":{"entityTypeId":"1001000000003","entityTypeNamespaceType":"Custom"},"target":{"entityTypeId":"1001000000004","entityTypeNamespaceType":"Custom"},"sourceToTargetName":"landsAt","targetToSourceName":"landings"}')}

# weather → site
$parts += @{path="RelationshipTypes/3001000000006/definition.json"; payloadType="InlineBase64"; payload=(ToB64 '{"id":"3001000000006","namespace":"usertypes","name":"weather_for_site","namespaceType":"Custom","visibility":"Visible","source":{"entityTypeId":"1001000000006","entityTypeNamespaceType":"Custom"},"target":{"entityTypeId":"1001000000004","entityTypeNamespaceType":"Custom"},"sourceToTargetName":"forSite","targetToSourceName":"weatherObservations"}')}

# certification → pilot
$parts += @{path="RelationshipTypes/3001000000007/definition.json"; payloadType="InlineBase64"; payload=(ToB64 '{"id":"3001000000007","namespace":"usertypes","name":"certification_for_pilot","namespaceType":"Custom","visibility":"Visible","source":{"entityTypeId":"1001000000007","entityTypeNamespaceType":"Custom"},"target":{"entityTypeId":"1001000000002","entityTypeNamespaceType":"Custom"},"sourceToTargetName":"forPilot","targetToSourceName":"certifications"}')}

# certification → balloon
$parts += @{path="RelationshipTypes/3001000000008/definition.json"; payloadType="InlineBase64"; payload=(ToB64 '{"id":"3001000000008","namespace":"usertypes","name":"certification_for_balloon","namespaceType":"Custom","visibility":"Visible","source":{"entityTypeId":"1001000000007","entityTypeNamespaceType":"Custom"},"target":{"entityTypeId":"1001000000001","entityTypeNamespaceType":"Custom"},"sourceToTargetName":"forBalloon","targetToSourceName":"certifications"}')}

# ═══════════════════════════════════════════════════════════════
# CONTEXTUALIZATIONS (relationship data bindings)
# Maps FK columns in source tables to entity ID properties
# ═══════════════════════════════════════════════════════════════

$ctxLakehouse = '"sourceType":"LakehouseTable","workspaceId":"7b7a88b0-8870-48df-b040-3843e587cb9a","itemId":"c65fc27b-939e-44b9-9e61-f24576c95d15"'

# flight_uses_balloon: iq_flights.balloon_id → Balloon.balloon_id
$parts += @{path="RelationshipTypes/3001000000002/Contextualizations/c2000001-0001-0001-0001-000000000001.json"; payloadType="InlineBase64"; payload=(ToB64 @"
{"id":"c2000001-0001-0001-0001-000000000001","dataBindingTable":{$ctxLakehouse,"sourceTableName":"iq_flights"},"sourceKeyRefBindings":[{"sourceColumnName":"flight_id","targetPropertyId":"2003000000001"}],"targetKeyRefBindings":[{"sourceColumnName":"balloon_id","targetPropertyId":"2001000000001"}]}
"@)}

# flight_piloted_by: iq_flights.pilot_id → Pilot.pilot_id
$parts += @{path="RelationshipTypes/3001000000003/Contextualizations/c3000001-0001-0001-0001-000000000001.json"; payloadType="InlineBase64"; payload=(ToB64 @"
{"id":"c3000001-0001-0001-0001-000000000001","dataBindingTable":{$ctxLakehouse,"sourceTableName":"iq_flights"},"sourceKeyRefBindings":[{"sourceColumnName":"flight_id","targetPropertyId":"2003000000001"}],"targetKeyRefBindings":[{"sourceColumnName":"pilot_id","targetPropertyId":"2002000000001"}]}
"@)}

# flight_departs_from: iq_flights.departure_site_id → Site.site_id
$parts += @{path="RelationshipTypes/3001000000004/Contextualizations/c4000001-0001-0001-0001-000000000001.json"; payloadType="InlineBase64"; payload=(ToB64 @"
{"id":"c4000001-0001-0001-0001-000000000001","dataBindingTable":{$ctxLakehouse,"sourceTableName":"iq_flights"},"sourceKeyRefBindings":[{"sourceColumnName":"flight_id","targetPropertyId":"2003000000001"}],"targetKeyRefBindings":[{"sourceColumnName":"departure_site_id","targetPropertyId":"2004000000001"}]}
"@)}

# flight_lands_at: iq_flights.landing_site_id → Site.site_id
$parts += @{path="RelationshipTypes/3001000000005/Contextualizations/c5000001-0001-0001-0001-000000000001.json"; payloadType="InlineBase64"; payload=(ToB64 @"
{"id":"c5000001-0001-0001-0001-000000000001","dataBindingTable":{$ctxLakehouse,"sourceTableName":"iq_flights"},"sourceKeyRefBindings":[{"sourceColumnName":"flight_id","targetPropertyId":"2003000000001"}],"targetKeyRefBindings":[{"sourceColumnName":"landing_site_id","targetPropertyId":"2004000000001"}]}
"@)}

# certification_for_pilot: iq_pilot_balloon_certification → Pilot.pilot_id
$parts += @{path="RelationshipTypes/3001000000007/Contextualizations/c7000001-0001-0001-0001-000000000001.json"; payloadType="InlineBase64"; payload=(ToB64 @"
{"id":"c7000001-0001-0001-0001-000000000001","dataBindingTable":{$ctxLakehouse,"sourceTableName":"iq_pilot_balloon_certification"},"sourceKeyRefBindings":[{"sourceColumnName":"pilot_id","targetPropertyId":"2007000000001"},{"sourceColumnName":"balloon_id","targetPropertyId":"2007000000002"}],"targetKeyRefBindings":[{"sourceColumnName":"pilot_id","targetPropertyId":"2002000000001"}]}
"@)}

# certification_for_balloon: iq_pilot_balloon_certification → Balloon.balloon_id
$parts += @{path="RelationshipTypes/3001000000008/Contextualizations/c8000001-0001-0001-0001-000000000001.json"; payloadType="InlineBase64"; payload=(ToB64 @"
{"id":"c8000001-0001-0001-0001-000000000001","dataBindingTable":{$ctxLakehouse,"sourceTableName":"iq_pilot_balloon_certification"},"sourceKeyRefBindings":[{"sourceColumnName":"pilot_id","targetPropertyId":"2007000000001"},{"sourceColumnName":"balloon_id","targetPropertyId":"2007000000002"}],"targetKeyRefBindings":[{"sourceColumnName":"balloon_id","targetPropertyId":"2001000000001"}]}
"@)}

# ═══════════════════════════════════════════════════════════════
# DEPLOY
# ═══════════════════════════════════════════════════════════════

Write-Host "Parts: $($parts.Count)"
$parts | ForEach-Object { Write-Host "  $($_.path)" }

$body = @{definition=@{parts=$parts}} | ConvertTo-Json -Depth 10 -Compress
Write-Host "`nPayload: $($body.Length) chars"

$resp = Invoke-WebRequest -Uri "https://api.fabric.microsoft.com/v1/workspaces/$wsId/ontologies/$ontologyId/updateDefinition" -Method POST -Headers $headers -Body $body -UseBasicParsing
$opId = $resp.Headers['x-ms-operation-id']
Write-Host "POST Status: $($resp.StatusCode) OpId: $opId"

Write-Host "`nPolling..."
for ($i = 0; $i -lt 12; $i++) {
    Start-Sleep -Seconds 10
    $op = Invoke-RestMethod -Uri "https://api.fabric.microsoft.com/v1/operations/$opId" -Headers $headers
    Write-Host "[$i] $($op.status)"
    if ($op.status -eq "Succeeded") {
        Write-Host "`nSUCCESS! Ontology deployed:"
        Write-Host "  - 6 static entities -> Lakehouse skynav_reference_data (NonTimeSeries)"
        Write-Host "  - Balloon telemetry -> Eventhouse KustoTable (TimeSeries)"
        Write-Host "  - WeatherObservation -> Eventhouse KustoTable (TimeSeries)"
        Write-Host "  - 8 relationships with 6 contextualizations"
        exit 0
    }
    if ($op.status -eq "Failed") {
        Write-Host "`nFAILED: $($op.error.errorCode)"
        Write-Host $op.error.message
        exit 1
    }
}
Write-Host "TIMEOUT"
