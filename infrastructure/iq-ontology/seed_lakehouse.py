"""
SkyNav Seed Data Script — Populate Fabric Lakehouse with 20-Balloon Fleet
Uses PySpark + Azure credentials to write Delta tables directly to Fabric Lakehouse
"""

import os
from pyspark.sql import SparkSession
from pyspark.sql.types import *
from azure.identity import DefaultAzureCredential

# Fabric Lakehouse SQL endpoint (from previous query)
LAKEHOUSE_SQL_ENDPOINT = "https://trd-ffprrd00faf5j0ujxf.z4.kusto.fabric.microsoft.com"
LAKEHOUSE_ONELAKE_PATH = "abfss://7b7a88b0-8870-48df-b040-3843e587cb9a@onelake.dfs.fabric.microsoft.com/c65fc27b-939e-44b9-9e61-f24576c95d15"

print("🎈 SkyNav Lakehouse Seed Script")
print(f"📍 Target: skynav_reference_data Lakehouse")
print(f"🔗 OneLake Path: {LAKEHOUSE_ONELAKE_PATH}")

# Get Azure credentials
credential = DefaultAzureCredential()
token = credential.get_token("https://storage.azure.com/.default").token

# Initialize Spark session with Azure authentication
spark = (
    SparkSession.builder
    .appName("SkyNav-Seed-Data")
    .config("spark.hadoop.fs.azure.account.auth.type.onelake.dfs.fabric.microsoft.com", "OAuth")
    .config("spark.hadoop.fs.azure.account.oauth.provider.type.onelake.dfs.fabric.microsoft.com", 
            "org.apache.hadoop.fs.azurebfs.oauth2.MsiTokenProvider")
    .config("spark.hadoop.fs.azure.account.oauth2.client.id.onelake.dfs.fabric.microsoft.com", 
            os.environ.get("AZURE_CLIENT_ID", ""))
    .config("spark.sql.extensions", "io.delta.sql.DeltaSparkSessionExtension")
    .config("spark.sql.catalog.spark_catalog", "org.apache.spark.sql.delta.catalog.DeltaCatalog")
    .getOrCreate()
)

print("✅ Spark session initialized")

# 1. IQ_BALLOONS (20 rows)
print("\n📊 Creating iq_balloons...")
balloons_schema = StructType([
    StructField("balloon_id", StringType(), False),
    StructField("balloon_name", StringType(), False),
    StructField("model", StringType(), False),
    StructField("manufacturer", StringType(), False),
    StructField("envelope_volume_m3", DoubleType(), False),
    StructField("max_altitude_m", DoubleType(), False),
    StructField("registration", StringType(), False),
    StructField("status", StringType(), False),
    StructField("home_site_id", StringType(), False),
])

balloons_data = [
    ("B-001", "Le Roi Soleil", "A-210", "Cameron", 5950.0, 3000.0, "F-HBRS", "active", "S-001"),
    ("B-002", "Belle Etoile", "N-355", "Ultramagic", 10050.0, 3500.0, "F-HBEL", "active", "S-002"),
    ("B-003", "Loire Majestueuse", "BB30Z", "Kubicek", 8500.0, 3200.0, "F-HLMJ", "active", "S-003"),
    ("B-004", "Chateau Volant", "A-180", "Cameron", 4250.0, 2800.0, "F-HCVO", "active", "S-001"),
    ("B-005", "Vent d'Ouest", "S-130", "Ultramagic", 3700.0, 2600.0, "F-HVDO", "active", "S-002"),
    ("B-006", "Ciel de Loire", "BB22", "Kubicek", 2200.0, 2500.0, "F-HCDL", "active", "S-003"),
    ("B-007", "Aurore Doree", "LBL 260A", "Lindstrand", 7400.0, 3400.0, "F-HADR", "active", "S-001"),
    ("B-008", "Nuage d'Argent", "A-180", "Cameron", 4250.0, 2800.0, "F-HNAR", "active", "S-002"),
    ("B-009", "Flamme Royale", "S-130", "Ultramagic", 3700.0, 2600.0, "F-HFRO", "active", "S-003"),
    ("B-010", "Eclat du Matin", "BB22", "Kubicek", 2200.0, 2500.0, "F-HEDM", "active", "S-001"),
    ("B-011", "Brise Legere", "LBL 260A", "Lindstrand", 7400.0, 3400.0, "F-HBLG", "active", "S-002"),
    ("B-012", "Horizon Bleu", "A-180", "Cameron", 4250.0, 2800.0, "F-HHBL", "active", "S-003"),
    ("B-013", "Reve du Ciel", "S-130", "Ultramagic", 3700.0, 2600.0, "F-HRDC", "active", "S-001"),
    ("B-014", "Perle du Val", "BB22", "Kubicek", 2200.0, 2500.0, "F-HPDV", "active", "S-002"),
    ("B-015", "Azur Royal", "A-210", "Cameron", 5950.0, 3000.0, "F-HARZ", "active", "S-003"),
    ("B-016", "Nuage Rose", "N-355", "Ultramagic", 10050.0, 3500.0, "F-HNRS", "active", "S-001"),
    ("B-017", "Fleur de Lys", "BB30Z", "Kubicek", 8500.0, 3200.0, "F-HFDL", "active", "S-002"),
    ("B-018", "Soleil Couchant", "LBL 260A", "Lindstrand", 7400.0, 3400.0, "F-HSLC", "active", "S-003"),
    ("B-019", "Etoile Filante", "S-130", "Ultramagic", 3700.0, 2600.0, "F-HETF", "active", "S-001"),
    ("B-020", "Ciel Dore", "A-180", "Cameron", 4250.0, 2800.0, "F-HCDR", "active", "S-002"),
]

df_balloons = spark.createDataFrame(balloons_data, schema=balloons_schema)
df_balloons.write.format("delta").mode("overwrite").save(f"{LAKEHOUSE_ONELAKE_PATH}/Tables/iq_balloons")
print(f"✅ Created iq_balloons: {df_balloons.count()} rows")

# 2. IQ_PILOTS (11 rows)
print("\n📊 Creating iq_pilots...")
pilots_schema = StructType([
    StructField("pilot_id", StringType(), False),
    StructField("first_name", StringType(), False),
    StructField("last_name", StringType(), False),
    StructField("license_number", StringType(), False),
    StructField("license_class", StringType(), False),
    StructField("phone", StringType(), True),
    StructField("email", StringType(), True),
    StructField("total_flight_hours", DoubleType(), False),
    StructField("certification_date", StringType(), False),
])

pilots_data = [
    ("P-001", "Jean-Pierre", "Blanchard", "FR-BPL-12345", "Commercial", "+33 6 1234 5678", "jp.blanchard@skynav.fr", 2500.0, "2020-03-15"),
    ("P-002", "Sophie", "Duval", "FR-BPL-12346", "Commercial", "+33 6 2345 6789", "sophie.duval@skynav.fr", 1800.0, "2021-06-20"),
    ("P-003", "Antoine", "Lefèvre", "FR-BPL-12347", "Commercial", "+33 6 3456 7890", "antoine.lefevre@skynav.fr", 2200.0, "2020-09-10"),
    ("P-004", "Marie", "Dupont", "FR-BPL-12348", "Private", "+33 6 4567 8901", "marie.dupont@skynav.fr", 950.0, "2022-01-12"),
    ("P-005", "Pierre", "Martin", "FR-BPL-12349", "Commercial", "+33 6 5678 9012", "pierre.martin@skynav.fr", 3100.0, "2019-11-05"),
    ("P-006", "Isabelle", "Moreau", "FR-BPL-12350", "Commercial", "+33 6 6789 0123", "isabelle.moreau@skynav.fr", 2700.0, "2020-07-22"),
    ("P-007", "François", "Bernard", "FR-BPL-12351", "Private", "+33 6 7890 1234", "francois.bernard@skynav.fr", 1200.0, "2021-10-08"),
    ("P-008", "Camille", "Petit", "FR-BPL-12352", "Commercial", "+33 6 8901 2345", "camille.petit@skynav.fr", 1950.0, "2021-03-18"),
    ("P-009", "Lucas", "Roux", "FR-BPL-12353", "Commercial", "+33 6 9012 3456", "lucas.roux@skynav.fr", 2400.0, "2020-05-30"),
    ("P-010", "Emma", "Girard", "FR-BPL-12354", "Private", "+33 6 0123 4567", "emma.girard@skynav.fr", 850.0, "2022-08-14"),
    ("P-011", "Thomas", "Rousseau", "FR-BPL-12355", "Commercial", "+33 6 1230 5678", "thomas.rousseau@skynav.fr", 3300.0, "2019-04-25"),
]

df_pilots = spark.createDataFrame(pilots_data, schema=pilots_schema)
df_pilots.write.format("delta").mode("overwrite").save(f"{LAKEHOUSE_ONELAKE_PATH}/Tables/iq_pilots")
print(f"✅ Created iq_pilots: {df_pilots.count()} rows")

# 3. IQ_SITES (6 rows)
print("\n📊 Creating iq_sites...")
sites_schema = StructType([
    StructField("site_id", StringType(), False),
    StructField("site_name", StringType(), False),
    StructField("latitude", DoubleType(), False),
    StructField("longitude", DoubleType(), False),
    StructField("site_type", StringType(), False),
    StructField("max_capacity", IntegerType(), False),
])

sites_data = [
    ("S-001", "Amboise Royal", 47.413, 0.985, "launch", 10),
    ("S-002", "Chenonceau", 47.325, 1.070, "launch", 8),
    ("S-003", "Chaumont", 47.479, 1.182, "launch", 6),
    ("S-004", "Tours Aeroport", 47.430, 0.725, "landing", 15),
    ("S-005", "Blois Centre", 47.586, 1.329, "landing", 12),
    ("S-006", "Azay-le-Rideau", 47.261, 0.467, "landing", 8),
]

df_sites =spark.createDataFrame(sites_data, schema=sites_schema)
df_sites.write.format("delta").mode("overwrite").save(f"{LAKEHOUSE_ONELAKE_PATH}/Tables/iq_sites")
print(f"✅ Created iq_sites: {df_sites.count()} rows")

# 4. IQ_RESTRICTED_ZONES (3 rows)
print("\n📊 Creating iq_restricted_zones...")
zones_schema = StructType([
    StructField("zone_id", StringType(), False),
    StructField("zone_name", StringType(), False),
    StructField("zone_type", StringType(), False),
    StructField("center_latitude", DoubleType(), False),
    StructField("center_longitude", DoubleType(), False),
    StructField("radius_km", DoubleType(), False),
    StructField("max_altitude_m", DoubleType(), True),
])

zones_data = [
    ("Z-001", "Tours Airport CTR", "controlled_airspace", 47.430, 0.725, 8.0, 1000.0),
    ("Z-002", "Chambord Wildlife Reserve", "nature_reserve", 47.617, 1.517, 5.0, 500.0),
    ("Z-003", "Nuclear Site Buffer", "restricted", 47.352, 0.698, 3.0, 300.0),
]

df_zones = spark.createDataFrame(zones_data, schema=zones_schema)
df_zones.write.format("delta").mode("overwrite").save(f"{LAKEHOUSE_ONELAKE_PATH}/Tables/iq_restricted_zones")
print(f"✅ Created iq_restricted_zones: {df_zones.count()} rows")

# 5. IQ_FLIGHTS (20 rows - today's flights)
print("\n📊 Creating iq_flights...")
flights_schema = StructType([
    StructField("flight_id", StringType(), False),
    StructField("balloon_id", StringType(), False),
    StructField("pilot_id", StringType(), False),
    StructField("launch_site_id", StringType(), False),
    StructField("landing_site_id", StringType(), True),
    StructField("scheduled_departure", StringType(), False),
    StructField("actual_departure", StringType(), True),
    StructField("scheduled_arrival", StringType(), False),
    StructField("actual_arrival", StringType(), True),
    StructField("flight_status", StringType(), False),
    StructField("passenger_count", IntegerType(), False),
])

flights_data = [
    ("F-001", "B-001", "P-001", "S-001", "S-004", "2026-03-20T08:00:00Z", "2026-03-20T08:05:00Z", "2026-03-20T10:30:00Z", None, "in_flight", 2),
    ("F-002", "B-002", "P-002", "S-002", "S-005", "2026-03-20T08:15:00Z", None, "2026-03-20T10:45:00Z", None, "scheduled", 3),
    ("F-003", "B-003", "P-003", "S-003", "S-006", "2026-03-20T08:30:00Z", None, "2026-03-20T11:00:00Z", None, "scheduled", 2),
    ("F-004", "B-004", "P-004", "S-001", "S-004", "2026-03-20T09:00:00Z", None, "2026-03-20T11:30:00Z", None, "scheduled", 2),
    ("F-005", "B-005", "P-005", "S-002", "S-005", "2026-03-20T09:15:00Z", None, "2026-03-20T11:30:00Z", None, "scheduled", 2),
    ("F-006", "B-006", "P-006", "S-003", "S-006", "2026-03-20T09:30:00Z", None, "2026-03-20T11:45:00Z", None, "scheduled", 1),
    ("F-007", "B-007", "P-007", "S-001", "S-004", "2026-03-20T10:00:00Z", None, "2026-03-20T12:15:00Z", None, "scheduled", 2),
    ("F-008", "B-008", "P-008", "S-002", "S-005", "2026-03-20T10:15:00Z", None, "2026-03-20T12:30:00Z", None, "scheduled", 3),
    ("F-009", "B-009", "P-009", "S-003", "S-006", "2026-03-20T10:30:00Z", None, "2026-03-20T13:00:00Z", None, "scheduled", 2),
    ("F-010", "B-010", "P-010", "S-001", "S-004", "2026-03-20T11:00:00Z", None, "2026-03-20T13:15:00Z", None, "scheduled", 1),
    ("F-011", "B-011", "P-011", "S-002", "S-005", "2026-03-20T11:15:00Z", None, "2026-03-20T13:30:00Z", None, "scheduled", 2),
    ("F-012", "B-012", "P-001", "S-003", "S-006", "2026-03-20T11:30:00Z", None, "2026-03-20T13:45:00Z", None, "scheduled", 2),
    ("F-013", "B-013", "P-002", "S-001", "S-004", "2026-03-20T12:00:00Z", None, "2026-03-20T14:15:00Z", None, "scheduled", 3),
    ("F-014", "B-014", "P-003", "S-002", "S-005", "2026-03-20T12:15:00Z", None, "2026-03-20T14:30:00Z", None, "scheduled", 2),
    ("F-015", "B-015", "P-005", "S-003", "S-006", "2026-03-20T12:30:00Z", None, "2026-03-20T14:45:00Z", None, "scheduled", 2),
    ("F-016", "B-016", "P-006", "S-001", "S-004", "2026-03-20T13:00:00Z", None, "2026-03-20T15:15:00Z", None, "scheduled", 4),
    ("F-017", "B-017", "P-008", "S-002", "S-005", "2026-03-20T13:15:00Z", None, "2026-03-20T15:30:00Z", None, "scheduled", 2),
    ("F-018", "B-018", "P-009", "S-003", "S-006", "2026-03-20T13:30:00Z", None, "2026-03-20T15:45:00Z", None, "scheduled", 3),
    ("F-019", "B-019", "P-010", "S-001", "S-004", "2026-03-20T14:00:00Z", None, "2026-03-20T16:15:00Z", None, "scheduled", 2),
    ("F-020", "B-020", "P-011", "S-002", "S-005", "2026-03-20T14:15:00Z", None, "2026-03-20T16:30:00Z", None, "scheduled", 2),
]

df_flights = spark.createDataFrame(flights_data, schema=flights_schema)
df_flights.write.format("delta").mode("overwrite").save(f"{LAKEHOUSE_ONELAKE_PATH}/Tables/iq_flights")
print(f"✅ Created iq_flights: {df_flights.count()} rows")

# 6. IQ_PILOT_BALLOON_CERTIFICATION (20 rows)
print("\n📊 Creating iq_pilot_balloon_certification...")
cert_schema = StructType([
    StructField("pilot_id", StringType(), False),
    StructField("balloon_id", StringType(), False),
    StructField("certified_date", StringType(), False),
    StructField("expiry_date", StringType(), True),
])

cert_data = [
    ("P-001", "B-001", "2020-04-01", "2026-04-01"),
    ("P-002", "B-002", "2021-07-01", "2027-07-01"),
    ("P-003", "B-003", "2020-10-01", "2026-10-01"),
    ("P-004", "B-004", "2022-02-01", "2028-02-01"),
    ("P-005", "B-005", "2019-12-01", "2025-12-01"),
    ("P-006", "B-006", "2020-08-01", "2026-08-01"),
    ("P-007", "B-007", "2021-11-01", "2027-11-01"),
    ("P-008", "B-008", "2021-04-01", "2027-04-01"),
    ("P-009", "B-009", "2020-06-01", "2026-06-01"),
    ("P-010", "B-010", "2022-09-01", "2028-09-01"),
    ("P-011", "B-011", "2019-05-01", "2025-05-01"),
    ("P-001", "B-012", "2020-12-01", "2026-12-01"),
    ("P-002", "B-013", "2021-08-01", "2027-08-01"),
    ("P-003", "B-014", "2022-03-01", "2028-03-01"),
    ("P-005", "B-015", "2020-11-01", "2026-11-01"),
    ("P-006", "B-016", "2021-02-01", "2027-02-01"),
    ("P-008", "B-017", "2021-09-01", "2027-09-01"),
    ("P-009", "B-018", "2020-07-01", "2026-07-01"),
    ("P-010", "B-019", "2022-10-01", "2028-10-01"),
    ("P-011", "B-020", "2019-06-01", "2025-06-01"),
]

df_cert = spark.createDataFrame(cert_data, schema=cert_schema)
df_cert.write.format("delta").mode("overwrite").save(f"{LAKEHOUSE_ONELAKE_PATH}/Tables/iq_pilot_balloon_certification")
print(f"✅ Created iq_pilot_balloon_certification: {df_cert.count()} rows")

print("\n🎉 All 6 tables created successfully in skynav_reference_data Lakehouse!")
print("\n📋 Summary:")
print("  - iq_balloons: 20 rows")
print("  - iq_pilots: 11 rows")
print("  - iq_sites: 6 rows")
print("  - iq_restricted_zones: 3 rows")
print("  - iq_flights: 20 rows")
print("  - iq_pilot_balloon_certification: 20 rows")

spark.stop()
