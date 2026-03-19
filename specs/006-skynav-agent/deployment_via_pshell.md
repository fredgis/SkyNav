# 🚀 SkyNav Agent — Déploiement Automatisé via PowerShell

> **Audience** : Administrateur Azure + Entra ID + Microsoft Fabric  
> **Durée estimée** : ~30 min (script) + ~15 min (étapes manuelles)  
> **Branche** : `006-SkyNav-Agent`

---

## Table des matières

1. [Pré-requis](#-pré-requis)
2. [Paramètres à renseigner](#-paramètres-à-renseigner)
3. [Script de déploiement complet](#-script-de-déploiement-complet)
4. [Étapes manuelles post-script](#-étapes-manuelles-post-script)
5. [Vérification du déploiement](#-vérification-du-déploiement)
6. [Rollback / Nettoyage](#-rollback--nettoyage)
7. [Référence des phases](#-référence-des-phases)

---

## 📋 Pré-requis

| Outil | Version min | Vérification |
|-------|-------------|--------------|
| PowerShell | 7+ | `$PSVersionTable.PSVersion` |
| Node.js | 18+ | `node --version` |
| npm | 9+ | `npm --version` |
| Azure CLI | 2.60+ | `az --version` |
| NuGet CLI | 6+ | `nuget help` (ou `dotnet nuget`) |
| Git | 2.40+ | `git --version` |

**Permissions requises** :
- ✅ Azure Subscription Owner ou Contributor + User Access Administrator
- ✅ Entra ID — Application Administrator (ou Global Admin)
- ✅ Fabric Capacity Administrator
- ✅ DNS — Accès pour ajouter un CNAME sur le domaine cible

---

## 🔧 Paramètres à renseigner

Avant d'exécuter le script, copiez et remplissez ce bloc de variables.
**Seuls ces paramètres doivent être modifiés** — tout le reste est automatisé.

```powershell
# ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
# PARAMÈTRES À REMPLIR AVANT EXÉCUTION
# ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
$RESOURCE_GROUP       = "rg-skynav-agent"
$LOCATION             = "westeurope"
$APP_SERVICE_PLAN     = "plan-skynav-agent"
$BACKEND_APP_NAME     = "skynav-agent-backend"     # → {name}.azurewebsites.net
$SWA_NAME             = "skynav-agent-frontend"
$CUSTOM_DOMAIN        = "skynav.fredgis.com"        # Domaine custom vérifié dans Entra ID
$ENTRA_APP_NAME       = "SkyNav Fleet Manager"

# Fabric resources (PROVIDED — déjà existants dans le workspace)
$EVENTHOUSE_CLUSTER_URL = "https://YOUR-CLUSTER.westeurope.kusto.data.microsoft.com"
$EVENTHOUSE_DATABASE    = "skynav_telemetry"
$ONTOLOGY_API_URL       = "https://api.fabric.microsoft.com/v1/workspaces/YOUR-WORKSPACE-ID/iq"
$ONTOLOGY_NAME          = "SkyNav_Fleet_Ontology"

# Chemin vers le repo cloné
$REPO_ROOT            = "C:\Users\fredg\repo-skynav\SkyNav"

# Version du package NuGet
$NUGET_VERSION        = "1.0.0"
```

> ⚠️ **Ne pas committer ce fichier avec des valeurs réelles** — les secrets sont générés automatiquement par le script.

---

## 🖥️ Script de déploiement complet

Le script exécute les phases dans l'ordre des dépendances du
[Deployment Dependency Graph](./README.md#deployment-dependency-graph).

📄 **Fichier** : [`build/scripts/deploy-skynav.ps1`](../../build/scripts/deploy-skynav.ps1)

### Exécution

```powershell
# Depuis la racine du repo
.\build\scripts\deploy-skynav.ps1 `
    -EventhouseClusterUrl "https://your-cluster.westeurope.kusto.data.microsoft.com" `
    -EventhouseDatabase "skynav_telemetry" `
    -OntologyApiUrl "https://api.fabric.microsoft.com/v1/workspaces/YOUR-WORKSPACE-ID/iq" `
    -OntologyName "SkyNav_Fleet_Ontology"
```

### Paramètres optionnels (avec valeurs par défaut)

| Paramètre | Défaut | Description |
|-----------|--------|-------------|
| `-ResourceGroup` | `rg-skynav-agent` | Nom du resource group |
| `-Location` | `westeurope` | Région Azure |
| `-AppServicePlan` | `plan-skynav-agent` | Nom du plan |
| `-BackendAppName` | `skynav-agent-backend` | Nom App Service backend |
| `-SwaName` | `skynav-agent-frontend` | Nom Static Web App |
| `-CustomDomain` | `skynav.fredgis.com` | Domaine custom |
| `-EntraAppName` | `SkyNav Fleet Manager` | Nom app Entra ID |
| `-NuGetVersion` | `1.0.0` | Version du package |
| `-RepoRoot` | *(auto-détecté)* | Chemin du repo local |
| `-Only` | `all` | Mode ciblé : `frontend`, `backend`, `nuget`, ou `all` |

### Redéploiement ciblé (`-Only`)

Après le déploiement initial, utilisez `-Only` pour ne rebuilder/redéployer qu'un composant.
L'infra Azure et Entra ID ne sont pas touchés — seuls le build et le deploy du composant ciblé sont exécutés.

```powershell
# Redéployer uniquement le frontend (après un changement UI)
.\build\scripts\deploy-skynav.ps1 -Only frontend

# Redéployer le backend + MCP servers (après un changement API/agent)
.\build\scripts\deploy-skynav.ps1 -Only backend

# Regénérer le NuGet package (après un changement manifest/items)
.\build\scripts\deploy-skynav.ps1 -Only nuget
```

| `-Only` | Build | Deploy | Phases exécutées |
|---------|-------|--------|------------------|
| `all` *(défaut)* | MCP + Backend + Frontend | Tout | 0 → 8 |
| `frontend` | Frontend uniquement | SWA CLI | 0, 1, 5 (FE), 7 |
| `backend` | MCP + Backend | App Service ZIP | 0, 1, 5 (MCP+BE), 6 |
| `nuget` | Frontend uniquement | — | 0, 1, 5 (FE), 8 |

> ℹ️ En mode ciblé, `-EventhouseClusterUrl` et `-OntologyApiUrl` ne sont pas requis
> (les env vars existantes sur l'App Service sont conservées).

### Phases exécutées

| Phase | Action | Durée est. |
|-------|--------|-----------|
| 0 | Validation pré-requis (Node 18+, PS7+, Az CLI) | ~5s |
| 1 | Login Azure + récupération tenant | ~10s |
| 2 | Entra ID App Registration + permissions PBI + admin consent | ~30s |
| 3 | Infrastructure Azure (RG, Plan, App Service, MI, SWA) | ~3 min |
| 4 | Custom Domain (prompt interactif pour le CNAME DNS) | ~30s |
| 5 | Build MCP Servers + Backend + Frontend | ~2 min |
| 6 | Config env vars + deploy Backend ZIP sur App Service | ~2 min |
| 7 | Deploy Frontend via SWA CLI | ~1 min |
| 8 | Build NuGet package (.nupkg) | ~30s |

---

## ✋ Étapes manuelles post-script

Le script automatise 95% du processus. Les étapes suivantes **ne peuvent pas être automatisées**
car elles nécessitent une action dans un portail web ou un outil spécifique :

### 1. 🔑 Grant KQL Viewer Role (Eventhouse)

> **Pourquoi manuel ?** L'API KQL `.add database viewers` n'est pas accessible via Azure CLI.
> Il faut l'exécuter dans l'éditeur KQL de l'Eventhouse.

```kql
-- Exécutez dans votre Eventhouse (Azure Data Explorer Query Editor)
-- Remplacez les valeurs par celles affichées en fin de script

.add database skynav_telemetry viewers ('aadapp=<MI_PRINCIPAL_ID>;<TENANT_ID>')
```

**Où exécuter** : Azure Portal → Eventhouse → Query Editor, ou Fabric → Eventhouse → KQL Queryset.

### 2. 🏢 Grant Fabric Workspace Role (Ontology / IQ API)

> **Pourquoi manuel ?** L'API Fabric workspace role assignment n'est pas exposée via Azure CLI.
> La Managed Identity du backend utilise `DefaultAzureCredential` pour appeler l'API Ontology (IQ)
> et doit être **Member** ou **Contributor** du workspace Fabric contenant le Knowledge Graph.

1. Aller sur **[app.fabric.microsoft.com](https://app.fabric.microsoft.com)**
2. Ouvrir le **workspace** contenant le Knowledge Graph / Ontology
3. **Settings** → **Manage access** → **Add people or groups**
4. Coller le **Principal ID** de la Managed Identity (affiché en fin de script : `MI_PRINCIPAL_ID`)
5. Sélectionner le rôle **Member** (ou **Contributor**)
6. Cliquer **Add**

> ⚠️ Sans cette étape, les appels à l'API Ontology retourneront **HTTP 401 Unauthorized**.

### 3. 📤 Upload NuGet Package (Fabric Admin Portal)

> **Pourquoi manuel ?** L'API Fabric Workload Publishing n'est pas exposée publiquement
> via CLI. Le upload se fait via le portail admin.

1. Aller sur **[admin.fabric.microsoft.com](https://admin.fabric.microsoft.com)**
2. **Workload Publishing** → **Upload**
3. Sélectionner le fichier `.nupkg` généré dans `build/output/`
4. Attendre la validation (quelques secondes)

### 4. ✅ Activer le Workload (Fabric Tenant & Capacity Settings)

> **Pourquoi manuel ?** Les API Fabric Admin pour l'activation des workloads custom
> ne sont pas encore disponibles via CLI.

1. **Fabric Admin Portal** → **Tenant Settings**
2. Activer **"Additional workloads"** (ou **"Capacity admins can add additional workloads"**)
3. Aller dans **Capacity Settings** de votre capacité
4. Activer **`Org.SkyNavAgent`**
5. Rafraîchir le portail Fabric — **SkyNav Fleet Manager** apparaît dans le menu Create

### 5. ⚡ Configurer Fabric Activator (Optionnel)

> **Pourquoi manuel ?** L'API Fabric Activator webhook n'est pas exposée via CLI.

1. Dans votre workspace Fabric, créer un **Activator** sur la table `flight_alerts`
2. Configurer l'action webhook :
   - **URL** : `https://<BACKEND_APP_NAME>.azurewebsites.net/api/webhook/activator`
   - **Header** : `X-Webhook-Secret` = valeur affichée en fin de script
3. Les alertes seront poussées en temps réel aux sessions connectées via SSE

### 6. 🌐 Vérification du domaine dans Entra ID

> **Pourquoi potentiellement manuel ?** Si le domaine custom n'est pas encore vérifié
> dans Entra ID, il faut ajouter un enregistrement TXT dans le DNS.

1. Aller sur **[entra.microsoft.com](https://entra.microsoft.com)** → Identity → Settings → Domain names
2. Cliquer **Add custom domain** → saisir le domaine
3. Ajouter l'enregistrement **TXT** dans votre DNS
4. Cliquer **Verify**

> ℹ️ Cette étape n'est nécessaire que si le domaine n'a jamais été vérifié dans ce tenant.

---

## 🧪 Vérification du déploiement

Après avoir complété les étapes manuelles, vérifiez le déploiement :

```powershell
# 1. Health check Backend
Invoke-RestMethod "https://skynav-agent-backend.azurewebsites.net/health"

# 2. Vérifier que le frontend répond
Invoke-WebRequest "https://skynav.fredgis.com" -UseBasicParsing | Select-Object StatusCode

# 3. Tester dans Fabric
#    → Ouvrir un workspace Fabric
#    → Cliquer + New → SkyNav Dashboard devrait apparaître sous SkyNav Fleet Manager
```

**Checklist de validation** :

| Test | Attendu | Commande / Action |
|------|---------|-------------------|
| Backend health | HTTP 200 + JSON `{ status: "healthy" }` | `GET /health` |
| Frontend accessible | HTTP 200 | `GET https://skynav.fredgis.com` |
| Workload visible | "SkyNav Dashboard" dans le menu Create | Fabric Portal → + New |
| Map affiche des ballons | Icônes SVG sur la carte | Ouvrir le dashboard |
| Agent répond | Réponse à "Show me fleet status" | Sidebar agent → chat |
| Weather layers | Toggle ON → overlay visible | Contrôles carte |
| Ontology tab | Graphe d3-force avec entités | Onglet Ontology |

---

## 🔄 Rollback / Nettoyage

Pour supprimer toutes les ressources créées par le script :

```powershell
# ⚠️ ATTENTION : Supprime TOUT le resource group et son contenu

# 1. Supprimer les ressources Azure
az group delete --name rg-skynav-agent --yes --no-wait

# 2. Supprimer l'app registration Entra ID
$APP_ID = "votre-client-id"
az ad app delete --id $APP_ID

# 3. Supprimer le workload dans Fabric Admin Portal
#    → admin.fabric.microsoft.com → Workload Publishing → Supprimer Org.SkyNavAgent
```

---

## 📖 Référence des phases

| Phase | Nom | Automatisé | Dépend de |
|-------|-----|------------|-----------|
| 0 | Validation pré-requis | ✅ Script | — |
| 1 | Login Azure | ✅ Script | Phase 0 |
| 2 | Entra ID App Registration | ✅ Script | Phase 1 |
| 3 | Infrastructure Azure (RG, App Service, SWA, MI) | ✅ Script | Phase 1 |
| 4 | Custom Domain (CNAME) | ⚡ Semi-auto | Phase 3 + DNS |
| 5 | Build (Frontend, Backend, MCP) | ✅ Script | Phase 2, 3 |
| 6 | Config + Deploy Backend | ✅ Script | Phase 2, 3, 5 |
| 7 | Deploy Frontend (SWA) | ✅ Script | Phase 4, 5 |
| 8 | Build NuGet Package | ✅ Script | Phase 5, 6 |
| 9 | Grant KQL Viewer Role | ✋ Manuel | Phase 3 (MI) |
| 10 | Grant Fabric Workspace Role (Ontology) | ✋ Manuel | Phase 3 (MI) |
| 11 | Upload NuGet | ✋ Manuel | Phase 8 |
| 12 | Activer Workload Fabric | ✋ Manuel | Phase 11 |
| 13 | Configurer Activator | ✋ Manuel (optionnel) | Phase 6, 12 |

> Voir le [Deployment Dependency Graph](./README.md#deployment-dependency-graph) pour la vue visuelle complète.
