#!/usr/bin/env bash
# infrastructure/eventhub/provision.sh
# Provisions Azure Event Hub namespace, hub, and access policies for SkyNav.
# Idempotent — safe to re-run without errors.
#
# Prerequisites:
#   - Azure CLI installed and logged in (az login)
#   - Subscription set: az account set --subscription "$SUBSCRIPTION"
#
# Usage:
#   chmod +x infrastructure/eventhub/provision.sh
#   ./infrastructure/eventhub/provision.sh

set -euo pipefail

# ---------------------------------------------------------------------------
# Configuration (override via environment variables if needed)
# ---------------------------------------------------------------------------
SUBSCRIPTION="${SKYNAV_SUBSCRIPTION:-ME-MngEnvMCAP294737-frgisber-1}"
RG="${SKYNAV_RESOURCE_GROUP:-SKYNAV}"
LOCATION="${SKYNAV_LOCATION:-francecentral}"
NS_NAME="${SKYNAV_EVENTHUB_NS:-skynav-eventhub-ns}"
HUB_NAME="${SKYNAV_EVENTHUB_HUB:-balloon-telemetry}"
PARTITION_COUNT=4
MESSAGE_RETENTION_DAYS=7  # Standard SKU default retention

echo "============================================"
echo " SkyNav Event Hub Provisioning"
echo "============================================"
echo "Subscription : $SUBSCRIPTION"
echo "Resource Group: $RG"
echo "Location     : $LOCATION"
echo "Namespace    : $NS_NAME"
echo "Hub          : $HUB_NAME"
echo "Partitions   : $PARTITION_COUNT"
echo "Retention    : ${MESSAGE_RETENTION_DAYS}d"
echo "============================================"

# ---------------------------------------------------------------------------
# Step 1: Register Microsoft.EventHub provider (idempotent)
# ---------------------------------------------------------------------------
echo ""
echo "[1/6] Registering Microsoft.EventHub provider..."
PROVIDER_STATE=$(az provider show --namespace Microsoft.EventHub --query registrationState -o tsv 2>/dev/null || echo "NotRegistered")
if [ "$PROVIDER_STATE" = "Registered" ]; then
    echo "  ✓ Microsoft.EventHub already registered"
else
    az provider register --namespace Microsoft.EventHub --wait
    echo "  ✓ Microsoft.EventHub registered"
fi

# ---------------------------------------------------------------------------
# Step 2: Create Event Hub namespace (Standard SKU, idempotent)
# ---------------------------------------------------------------------------
echo ""
echo "[2/6] Creating Event Hub namespace '$NS_NAME'..."
NS_EXISTS=$(az eventhubs namespace show --name "$NS_NAME" --resource-group "$RG" --query name -o tsv 2>/dev/null || echo "")
if [ -n "$NS_EXISTS" ]; then
    echo "  ✓ Namespace '$NS_NAME' already exists"
else
    az eventhubs namespace create \
        --name "$NS_NAME" \
        --resource-group "$RG" \
        --location "$LOCATION" \
        --sku Standard \
        --output none
    echo "  ✓ Namespace '$NS_NAME' created"
fi

# ---------------------------------------------------------------------------
# Step 3: Create Event Hub entity (4 partitions, 24h retention)
# ---------------------------------------------------------------------------
echo ""
echo "[3/6] Creating Event Hub '$HUB_NAME'..."
HUB_EXISTS=$(az eventhubs eventhub show --name "$HUB_NAME" --namespace-name "$NS_NAME" --resource-group "$RG" --query name -o tsv 2>/dev/null || echo "")
if [ -n "$HUB_EXISTS" ]; then
    echo "  ✓ Event Hub '$HUB_NAME' already exists"
else
    az eventhubs eventhub create \
        --name "$HUB_NAME" \
        --namespace-name "$NS_NAME" \
        --resource-group "$RG" \
        --partition-count "$PARTITION_COUNT" \
        --output none
    echo "  ✓ Event Hub '$HUB_NAME' created (${PARTITION_COUNT} partitions, ${MESSAGE_RETENTION_DAYS}d retention)"
fi

# ---------------------------------------------------------------------------
# Step 4: Create shared access policies (minimum permissions)
# ---------------------------------------------------------------------------
echo ""
echo "[4/6] Creating shared access policies..."

# simulator-send: Send-only permission for IoT simulator
SEND_EXISTS=$(az eventhubs eventhub authorization-rule show --name "simulator-send" --eventhub-name "$HUB_NAME" --namespace-name "$NS_NAME" --resource-group "$RG" --query name -o tsv 2>/dev/null || echo "")
if [ -n "$SEND_EXISTS" ]; then
    echo "  ✓ Policy 'simulator-send' already exists"
else
    az eventhubs eventhub authorization-rule create \
        --name "simulator-send" \
        --eventhub-name "$HUB_NAME" \
        --namespace-name "$NS_NAME" \
        --resource-group "$RG" \
        --rights Send \
        --output none
    echo "  ✓ Policy 'simulator-send' created (Send-only)"
fi

# fabric-listen: Listen-only permission for Fabric Eventstream
LISTEN_EXISTS=$(az eventhubs eventhub authorization-rule show --name "fabric-listen" --eventhub-name "$HUB_NAME" --namespace-name "$NS_NAME" --resource-group "$RG" --query name -o tsv 2>/dev/null || echo "")
if [ -n "$LISTEN_EXISTS" ]; then
    echo "  ✓ Policy 'fabric-listen' already exists"
else
    az eventhubs eventhub authorization-rule create \
        --name "fabric-listen" \
        --eventhub-name "$HUB_NAME" \
        --namespace-name "$NS_NAME" \
        --resource-group "$RG" \
        --rights Listen \
        --output none
    echo "  ✓ Policy 'fabric-listen' created (Listen-only)"
fi

# ---------------------------------------------------------------------------
# Step 5: Retrieve connection strings
# ---------------------------------------------------------------------------
echo ""
echo "[5/6] Retrieving connection strings..."

SEND_CONN=$(az eventhubs eventhub authorization-rule keys list \
    --name "simulator-send" \
    --eventhub-name "$HUB_NAME" \
    --namespace-name "$NS_NAME" \
    --resource-group "$RG" \
    --query primaryConnectionString -o tsv)

LISTEN_CONN=$(az eventhubs eventhub authorization-rule keys list \
    --name "fabric-listen" \
    --eventhub-name "$HUB_NAME" \
    --namespace-name "$NS_NAME" \
    --resource-group "$RG" \
    --query primaryConnectionString -o tsv)

echo ""
echo "  Set the following environment variables:"
echo ""
echo "  export SKYNAV_EVENTHUB_CONNECTION_STRING=\"${SEND_CONN}\""
echo "  export SKYNAV_EVENTHUB_LISTEN_CONNECTION_STRING=\"${LISTEN_CONN}\""
echo "  export SKYNAV_EVENTHUB_NAME=\"${HUB_NAME}\""
echo ""

# ---------------------------------------------------------------------------
# Step 6: Verification
# ---------------------------------------------------------------------------
echo "[6/6] Verifying provisioned resources..."
echo ""

echo "  Namespace:"
az eventhubs namespace show --name "$NS_NAME" --resource-group "$RG" \
    --query "{name:name, location:location, sku:sku.name, status:status}" -o table

echo ""
echo "  Event Hub:"
az eventhubs eventhub show --name "$HUB_NAME" --namespace-name "$NS_NAME" --resource-group "$RG" \
    --query "{name:name, partitionCount:partitionCount, messageRetention:messageRetentionInDays, status:status}" -o table

echo ""
echo "  Authorization Rules:"
az eventhubs eventhub authorization-rule list \
    --eventhub-name "$HUB_NAME" \
    --namespace-name "$NS_NAME" \
    --resource-group "$RG" \
    --query "[].{name:name, rights:rights}" -o table

echo ""
echo "============================================"
echo " ✓ SkyNav Event Hub provisioning complete!"
echo "============================================"
