# 🎈 SkyNav Agent — Plan de Développement Complet

## Problème & Objectif

Créer le **workload Microsoft Fabric "SkyNav Agent"** (feature 006) qui intègre :
1. Une **carte interactive** affichant en temps réel les montgolfières (positions, trajets, statuts) depuis la télémétrie KQL
2. Un **agent IA conversationnel** (sidebar) pour interroger la flotte, planifier des vols, gérer les alertes
3. Le tout packagé comme un **workload Fabric** avec Extensibility Toolkit (pattern FabricPRA)

**Repos de référence :**
- `fredgis/SkyNav` — projet principal, plan global, specs, simulateur IoT
- `fredgis/foot-agui-sample` — pattern AG-UI + Copilot SDK + MCP (architecture agent)
- `fredgis/FabricPRA` — pattern workload Fabric (Frontend/Backend/Manifest + NuGet + Azure deploy)

---

## Architecture Cible

```
SkyNav Fabric Workload
├── Workload/
│   ├── Frontend/          (Vite + React 18 + Fluent UI + Leaflet/MapLibre + CopilotKit)
│   │   ├── src/
│   │   │   ├── index.ui.tsx           → Point d'entrée Fabric iframe
│   │   │   ├── index.worker.ts        → Worker Fabric SDK
│   │   │   ├── App.tsx                → Layout principal (carte + sidebar agent)
│   │   │   ├── components/
│   │   │   │   ├── FleetMap.tsx        → Carte interactive Leaflet (positions, trajets)
│   │   │   │   ├── BalloonMarker.tsx   → Marqueur montgolfière avec popup
│   │   │   │   ├── BalloonDetail.tsx   → Panel détails complet d'une montgolfière
│   │   │   │   ├── FlightPath.tsx      → Tracé de trajectoire historique
│   │   │   │   ├── AlertPanel.tsx      → Panneau d'alertes actives
│   │   │   │   └── AgentSidebar.tsx    → CopilotSidebar avec actions génératives
│   │   │   ├── lib/
│   │   │   │   ├── types.ts            → Types TypeScript (TelemetryPayload, AgentState)
│   │   │   │   ├── kql-client.ts       → Client KQL pour Eventhouse
│   │   │   │   └── copilot-sdk-agent.ts → Bridge AG-UI ↔ Copilot SDK (pattern foot-agui)
│   │   │   ├── hooks/
│   │   │   │   ├── useTelemetry.ts     → Hook temps réel KQL polling/SSE
│   │   │   │   ├── useFleetState.ts    → useCoAgent pour état partagé agent↔carte
│   │   │   │   └── useFabricContext.ts → Hook contexte Fabric (workspace, item)
│   │   │   ├── services/
│   │   │   │   └── fabric-api.ts       → Service API Fabric (OneLake, workspaces)
│   │   │   └── context/
│   │   │       └── WorkloadContext.tsx  → Context provider Fabric
│   │   ├── package.json
│   │   └── vite.config.ts
│   │
│   ├── Backend/           (Node.js Express + AG-UI endpoint + MCP)
│   │   ├── src/
│   │   │   ├── index.ts               → Express server
│   │   │   ├── routes/
│   │   │   │   ├── copilotkit.ts       → POST /api/copilotkit (AG-UI SSE)
│   │   │   │   ├── telemetry.ts        → GET /api/telemetry (KQL proxy)
│   │   │   │   └── health.ts           → GET /health
│   │   │   ├── services/
│   │   │   │   ├── kql-service.ts      → Queries KQL Eventhouse
│   │   │   │   └── agent-tools.ts      → 8 custom tools pour l'agent
│   │   │   ├── middleware/
│   │   │   │   └── fabric-auth.ts      → Auth Fabric token validation
│   │   │   └── types/
│   │   │       └── index.ts            → Types partagés
│   │   ├── package.json
│   │   └── tsconfig.json
│   │
│   └── Manifest/          (Fabric Extensibility Toolkit)
│       ├── WorkloadManifest.xml        → Config workload (nom, AAD app, endpoint)
│       ├── Product.json                → Metadata produit (nom, description, icône)
│       ├── items/
│       │   └── SkyNavDashboard/
│       │       ├── SkyNavDashboardItem.json  → Item type definition
│       │       └── SkyNavDashboardItem.xml   → Item XML config
│       └── assets/
│           └── icon.png                → Icône workload
│
├── build/
│   └── scripts/
│       ├── build-nuget.ps1             → Script packaging NuGet
│       └── deploy.ps1                  → Script déploiement Azure
│
├── mcp.json                            → Config MCP servers (weather, NOTAM, geocoding)
├── AGENTS.md                           → Instructions agent SkyNav
└── specs/006-skynav-agent/
    ├── spec.md                         → Spécification fonctionnelle complète
    ├── plan.md                         → Ce plan de développement
    ├── tasks.md                        → Tâches Squad détaillées
    └── contracts/
        ├── agent-tools.contract.md     → Contrat des 8 tools de l'agent
        └── agent-state.contract.md     → Contrat état partagé AG-UI
```

---

## Sources de données

### Source principale : KQL Eventhouse (`balloon_telemetry`)

14 champs par enregistrement, émis toutes les 5s par montgolfière :

| Champ | Type | Description |
|-------|------|-------------|
| `balloon_id` | string | ID unique flotte (ex: "B-001") |
| `timestamp` | datetime | Heure capture UTC ISO 8601 |
| `latitude` | float | Latitude GPS décimale |
| `longitude` | float | Longitude GPS décimale |
| `altitude_m` | float | Altitude en mètres |
| `heading_deg` | float | Cap compas en degrés |
| `speed_kmh` | float | Vitesse sol km/h |
| `wind_speed_kmh` | float | Vitesse vent à altitude courante |
| `wind_direction_deg` | float | Direction vent |
| `temperature_c` | float | Température ambiante °C |
| `propane_level_pct` | float | Niveau propane % |
| `passenger_count` | int | Nombre de passagers |
| `flight_phase` | enum | preflight/ascending/cruising/descending/landed |
| `pilot_name` | string | Nom du pilote |

**Bounding box** : Loire Valley (lat 47.0–47.5, lon 0.5–1.5)

### Sources externes (via MCP) :
- **Open-Meteo** : météo temps réel + prévisions
- **NOTAM/SIA** : zones aériennes restreintes
- **OSM/Nominatim** : géocodage
- **Éphémérides** : lever/coucher de soleil

---

## Pattern d'Intégration Agent (issu de foot-agui-sample)

### Les 4 couches

| Couche | Technologie | Rôle dans SkyNav |
|--------|-------------|------------------|
| **Frontend Fabric** | React 18 + Vite + Fluent UI + CopilotKit | Carte interactive + sidebar agent dans iframe Fabric |
| **AG-UI Protocol** | SSE (Server-Sent Events) | Communication streaming agent ↔ frontend |
| **GitHub Copilot SDK** | `@github/copilot-sdk` Node.js runtime | Agent IA avec tools custom, zero API key |
| **MCP Servers** | Model Context Protocol | Météo, NOTAM, géocodage en plug-and-play |

### Bridge AG-UI ↔ Copilot SDK

Même pattern que `foot-agui-sample/src/lib/copilot-sdk-agent.ts` :
- `CopilotSDKAgent` extends `AbstractAgent` de `@ag-ui/client`
- Traduit les events Copilot SDK → events AG-UI
- 8 custom tools (vs 6 dans foot-agui)
- `useCoAgent<SkyNavAgentState>` pour état bidirectionnel carte ↔ agent

### 8 Custom Tools de l'Agent SkyNav

| Tool | Type | Description |
|------|------|-------------|
| `get_fleet_status` | Server → STATE_DELTA | Récupère toutes les positions courantes → met à jour la carte |
| `get_balloon_detail` | Server + Generative UI | Détails complets d'une montgolfière (carte info dans le chat) |
| `get_flight_history` | Server → STATE_DELTA | Historique trajectoire d'un vol → affiche trace sur la carte |
| `get_active_alerts` | Server + Generative UI | Alertes actives (Activator) → carte alertes dans le chat |
| `plan_flight` | Server + Generative UI | Planification de vol (météo + ontologie) → fiche de vol |
| `get_weather_at_position` | MCP (Open-Meteo) | Météo temps réel à une position GPS |
| `check_restricted_zones` | Server (KQL + Ontology) | Vérifier zones restreintes sur un trajet |
| `recommend_landing_site` | Server (Ontology) | Recommander un site d'atterrissage optimal |

---

## Pattern Workload Fabric (issu de FabricPRA)

### Infrastructure Azure

| Ressource | Usage |
|-----------|-------|
| **Azure Static Web App** | Héberge le Frontend (iframe dans Fabric) |
| **Azure App Service** | Héberge le Backend (Express + AG-UI endpoint) |
| **CosmosDB** (optionnel) | Stockage config workload / sessions agent |
| **Entra ID App Registration** | Auth AAD pour le workload |

### Manifest Fabric

- `WorkloadManifest.xml` : déclare `Org.SkyNavAgent`, type `FERemote`, AAD app, endpoint frontend
- `Product.json` : metadata (nom "SkyNav Fleet Manager", catégorie "IoT & Analytics")
- `items/SkyNavDashboard/` : définition de l'item type Fabric

### Packaging & Déploiement

1. `npm run build` (Frontend Vite → dist/)
2. `npm run build` (Backend TypeScript → dist/)
3. `nuget pack` (Manifest + Frontend dist → .nupkg)
4. Upload NuGet → Fabric Admin Portal
5. Deploy Backend → Azure App Service
6. Deploy Frontend → Azure Static Web App

---

## Todos de Développement

### Phase 0 — Scaffolding & Configuration

| ID | Titre | Description |
|----|-------|-------------|
| `scaffold-workload` | Scaffolder la structure workload | Créer l'arborescence Workload/ (Frontend, Backend, Manifest) identique au pattern FabricPRA |
| `manifest-config` | Configurer le Manifest Fabric | WorkloadManifest.xml, Product.json, item SkyNavDashboard adapté au domaine SkyNav |
| `frontend-init` | Initialiser le Frontend | Vite + React 18 + TypeScript + Fluent UI + `@ms-fabric/workload-client` |
| `backend-init` | Initialiser le Backend | Express + TypeScript + routes placeholder (health, copilotkit, telemetry) |
| `types-shared` | Définir les types partagés | TypeScript interfaces alignées sur le contrat telemetry-payload.md (14 champs) |

### Phase 1 — Carte Interactive & UI Riche

| ID | Titre | Description |
|----|-------|-------------|
| `map-component` | Composant carte Leaflet/MapLibre | FleetMap.tsx avec fond de carte OSM centré Loire Valley, zoom adaptatif |
| `balloon-markers` | Marqueurs montgolfières | BalloonMarker.tsx : icône orientée (heading), couleur par phase de vol, popup résumé |
| `animated-markers` | Marqueurs animés | Rotation SVG selon heading, pulse CSS pour alertes actives, trail d'ombre direction, transitions smooth |
| `balloon-detail` | Panel détails montgolfière | BalloonDetail.tsx : clic sur marqueur → panel latéral avec toutes les 14 infos + historique |
| `detail-tabs` | Panel détails 4 onglets | Onglets : Infos (14 champs), Historique (sparkline altitude), Alertes (timeline), Météo (Open-Meteo) |
| `flight-path` | Tracé trajectoire | FlightPath.tsx : polyline colorée par altitude, animation du trajet |
| `alert-overlay` | Overlay alertes carte | Zones alertes (vent fort, zone restreinte) affichées comme polygones translucides |
| `toolbar-map` | Toolbar carte interactive | Filtres phase de vol (chips), toggle alertes/zones, recherche ballon nom/ID, bouton centrer flotte |
| `hover-popups` | Popups riches au survol | Fluent UI popup avec mini-sparklines, phase badge, propane gauge, wind indicator. Délai 200ms |
| `sparkline-charts` | Sparklines temps réel | Mini-graphiques altitude, propane, vitesse (recharts/visx). Données KQL 5-min rolling window |
| `status-bar` | Barre de statut globale | Header : compteurs ballons vol/sol/alertes, dernière MAJ, indicateur connexion KQL, badges animés |
| `kql-client` | Client KQL | kql-client.ts : requêtes Eventhouse (positions courantes, historique, alertes) |
| `realtime-hook` | Hook temps réel | useTelemetry.ts : polling KQL toutes les 5s ou SSE pour mise à jour continue |
| `theme-fabric` | Thème Fluent UI Fabric | Dark/light sync Fabric, tokens couleurs phases (vert/orange/rouge), CSS variables cohérentes |
| `resizable-layout` | Layout redimensionnable | Split carte 70% + sidebar agent 30% avec drag handle, collapse fullscreen, responsive tablet |

### Phase 1b — Couches Météo Temps Réel (style radar US)

| ID | Titre | Description |
|----|-------|-------------|
| `weather-toolbar` | Toolbar couches météo | Groupe boutons toggle : 🌧️ Radar, 💨 Vent, 🌡️ Température, ☁️ Nuages. Icônes Fluent UI état actif/inactif |
| `weather-radar-overlay` | Overlay radar précipitations | Couche tile RainViewer (radar pluie animé). Toggle on/off, opacité ajustable, animation loop 1h |
| `wind-layer` | Couche vent animée (particules) | Visualisation style windy.com : particules animées direction + force. Palette couleur vitesse (vert < 10, jaune 10–20, rouge > 25 km/h) |
| `temperature-heatmap` | Heatmap température | Overlay température en heatmap (bleu froid → rouge chaud). Données Open-Meteo interpolées Loire Valley |
| `cloud-cover-overlay` | Overlay couverture nuageuse | Couche semi-transparente nébulosité. Gris gradué par %. Critique pour visibilité vol |
| `weather-legend` | Légende météo dynamique | Panel légende contextuel adapté aux couches activées : échelle couleurs vent, temp, précipitations |

### Phase 2 — Agent IA (AG-UI + Copilot SDK)

| ID | Titre | Description |
|----|-------|-------------|
| `agui-bridge` | Bridge AG-UI ↔ Copilot SDK | copilot-sdk-agent.ts adapté de foot-agui-sample, avec les 8 tools SkyNav |
| `agent-tools` | Implémenter les 8 tools | get_fleet_status, get_balloon_detail, get_flight_history, get_active_alerts, plan_flight, get_weather_at_position, check_restricted_zones, recommend_landing_site |
| `agent-sidebar` | Sidebar CopilotKit | AgentSidebar.tsx avec CopilotSidebar, actions génératives (cartes info dans le chat) |
| `state-sync` | Synchronisation état agent↔carte | useCoAgent<SkyNavAgentState> : quand l'agent sélectionne un balloon, la carte zoome |
| `generative-ui` | Cartes génératives dans le chat | useCopilotAction + render pour BalloonInfoCard, FlightPlanCard, AlertCard |
| `mcp-integration` | Intégration MCP servers | mcp.json avec Open-Meteo, config dans session Copilot SDK |
| `agent-persona` | System prompt & persona | AGENTS.md : persona "SkyNav" expert aérien Vallée de la Loire |

### Phase 3 — Intégration Fabric

| ID | Titre | Description |
|----|-------|-------------|
| `fabric-entrypoints` | Entry points Fabric | index.ui.tsx + index.worker.ts pattern FabricPRA pour initialisation workload SDK |
| `fabric-context` | Contexte Fabric | WorkloadContext.tsx + useFabricContext.ts : workspace ID, item ID, auth token |
| `fabric-auth` | Auth middleware | fabric-auth.ts : validation token Fabric dans le backend pour requêtes sécurisées |
| `api-routes` | Routes API backend | Routes Express : /api/copilotkit (AG-UI SSE), /api/telemetry (KQL proxy), /health |
| `kql-service` | Service KQL backend | kql-service.ts : exécution requêtes KQL via Azure Data Explorer SDK |

### Phase 4 — Build, Package & Deploy

| ID | Titre | Description |
|----|-------|-------------|
| `build-scripts` | Scripts de build | build-nuget.ps1 pour packaging NuGet (Manifest + Frontend dist) |
| `deploy-scripts` | Scripts de déploiement | deploy.ps1 : création ressources Azure + déploiement Frontend/Backend |
| `azure-config` | Configuration Azure | .env.example avec toutes les variables (AAD app, CosmosDB, Eventhouse endpoint) |
| `nuget-package` | Package NuGet workload | Assembly du .nupkg prêt pour upload Fabric Admin Portal |

### Phase 5 — Specs & Documentation

| ID | Titre | Description |
|----|-------|-------------|
| `spec-006` | Rédiger spec.md | Spécification fonctionnelle complète (scénarios, acceptance criteria) |
| `tasks-006` | Rédiger tasks.md | Tâches détaillées pour Squad Agent (Zephyr, Cumulus, Tornade, Mistral) |
| `contracts-tools` | Contrat agent-tools | JSON Schema des 8 tools + exemples requête/réponse |
| `contracts-state` | Contrat agent-state | Interface AgentState partagé AG-UI (selectedBalloon, fleetData, alerts) |
| `agents-md` | AGENTS.md | Instructions persona agent SkyNav |

---

## Dépendances entre Phases

```
Phase 0 (Scaffolding) ──▶ Phase 1 (Carte) ──┐
                      ──▶ Phase 2 (Agent) ──┤──▶ Phase 4 (Build & Deploy)
                      ──▶ Phase 3 (Fabric) ──┘
Phase 5 (Specs) peut être en parallèle de tout
```

- Phase 1 et Phase 2 peuvent être développées **en parallèle** après Phase 0
- Phase 3 peut démarrer après Phase 0 (indépendant de 1 et 2)
- Phase 4 nécessite que 1, 2, 3 soient terminées
- Phase 5 (specs/docs) se fait en parallèle continu

---

## Stack Technique

| Couche | Technologie | Version |
|--------|-------------|---------|
| Frontend | Vite + React + TypeScript + Fluent UI | 5 + 18 + 5 + 9 |
| Carte | Leaflet ou MapLibre GL | 1.9+ / 4+ |
| Chat UI | CopilotKit (Sidebar) | 1.50+ |
| Protocol | AG-UI (SSE events) | 0.0.46+ |
| Agent Runtime | GitHub Copilot SDK | 0.1.29+ |
| MCP | Open-Meteo + custom servers | — |
| Backend | Express + TypeScript | 4.18 + 5.3 |
| Fabric SDK | @ms-fabric/workload-client | 3.0+ |
| KQL | Azure Data Explorer SDK | latest |
| Deploy | Azure Static Web App + App Service | — |
| Packaging | NuGet (Fabric Extensibility Toolkit) | — |

---

## Notes Importantes

1. **Pattern FabricPRA** : Le workload utilise `FERemote` (pas DevGateway local) → frontend hébergé sur Azure Static Web App, affiché dans Fabric via iframe
2. **Pattern foot-agui-sample** : Le bridge `CopilotSDKAgent` est la pièce centrale — il traduit events Copilot SDK → AG-UI pour que CopilotKit React fonctionne
3. **Source de vérité KQL** : Toutes les données temps réel viennent de l'Eventhouse `balloon_telemetry` via requêtes KQL
4. **Contrat télémétrie** : Les 14 champs du payload IoT sont gelés (frozen contract) — les types TypeScript doivent être alignés
5. **Squad Assignment** : Ce plan couvre le périmètre de Squad Agent (Zephyr, Cumulus, Tornade, Mistral) du feature-squads-plan.md
