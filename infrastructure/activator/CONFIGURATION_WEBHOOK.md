# Configuration Fabric Activator avec Webhook SkyNav

## Vue d'ensemble

Ce guide explique comment configurer Fabric Activator pour envoyer des alertes vers l'endpoint webhook SkyNav Agent Backend.

**Configuration webhook :**
- URL : `https://skynav-agent-backend.azurewebsites.net/api/webhook`
- Header : `X-Webhook-Secret: 089be8c9e30f65f1ec6ba6e45d42a05710cf60335a4aa266601a6444fd7934a7`
- Format : JSON POST

## Prérequis

✅ Table `balloon_telemetry` vidée (0 lignes)  
✅ Simulation CesiumJS en cours d'exécution  
✅ Eventhouse `skynav-eventhouse` opérationnel  
✅ Webhook backend déployé sur Azure

## Types d'alertes configurés

| Alerte | Condition | Seuil | Type webhook |
|--------|-----------|-------|--------------|
| **Low Propane** | Niveau de propane < | 20% | `low_propane` |
| **Rapid Descent** | Vitesse verticale < | -3 m/s | `rapid_descent` |
| **Strong Wind** | Vitesse du vent > | 25 km/h | `strong_wind` |
| **Low Battery** | Niveau de batterie < | 15% | `low_battery` |

## Configuration manuelle dans Fabric

### Étape 1 : Créer l'objet Activator

1. Ouvrir le workspace **SkyNav** dans Fabric
2. Cliquer sur **+ New** → **Reflex**
3. Nommer : `skynav-fleet-alerts`
4. Sélectionner la source : **Eventstream**
   - Choisir : `skynav-telemetry-stream`

### Étape 2 : Définir l'objet Balloon

1. Dans l'Activator, créer un nouvel objet
2. **Nom** : `Balloon`
3. **Clé d'identification** : `balloon_id`
4. **Source** : Eventstream `skynav-telemetry-stream`

### Étape 3 : Créer les attributs de télémétrie

Créer 4 attributs numériques sur l'objet `Balloon` :

#### Attribut 1 : Propane Level
- **Nom** : `Propane Level (%)`
- **Champ source** : `propane_level_pct`
- **Type** : Number
- **Fenêtre** : Last 1 minute (hop 10s)

#### Attribut 2 : Vertical Speed
- **Nom** : `Vertical Speed (m/s)`
- **Champ source** : `vertical_speed_mps`
- **Type** : Number
- **Fenêtre** : Last 1 minute (hop 10s)

#### Attribut 3 : Wind Speed
- **Nom** : `Wind Speed (km/h)`
- **Champ source** : `wind_speed_kmh`
- **Type** : Number
- **Fenêtre** : Last 1 minute (hop 10s)

#### Attribut 4 : Battery
- **Nom** : `Battery (%)`
- **Champ source** : `battery_pct`
- **Type** : Number
- **Fenêtre** : Last 1 minute (hop 10s)

### Étape 4 : Créer les règles d'alerte

#### Règle 1 : Low Propane Alert

**Condition de déclenchement :**
```
Propane Level (%) becomes less than 20
```

**Action : Custom Webhook**
- **URL** : `https://skynav-agent-backend.azurewebsites.net/api/webhook`
- **Method** : POST
- **Headers** :
  ```
  X-Webhook-Secret: 089be8c9e30f65f1ec6ba6e45d42a05710cf60335a4aa266601a6444fd7934a7
  Content-Type: application/json
  ```
- **Body** :
  ```json
  {
    "alert_type": "low_propane",
    "alert_name": "Low Propane Alert",
    "message": "Balloon propane level has dropped below 20%. Immediate landing recommended.",
    "threshold": 20.0,
    "operator": "BecomesLessThan",
    "timestamp": "{{$timestamp}}",
    "balloon_id": "{{balloon_id}}",
    "value": "{{$value}}"
  }
  ```

**Occurrence** : Each time (pas de delay)

---

#### Règle 2 : Rapid Descent Alert

**Condition de déclenchement :**
```
Vertical Speed (m/s) becomes less than -3
```

**Action : Custom Webhook**
- **URL** : `https://skynav-agent-backend.azurewebsites.net/api/webhook`
- **Method** : POST
- **Headers** : (mêmes que ci-dessus)
- **Body** :
  ```json
  {
    "alert_type": "rapid_descent",
    "alert_name": "Rapid Descent Alert",
    "message": "Balloon is descending rapidly (> 3 m/s). Check for emergency situation.",
    "threshold": -3.0,
    "operator": "BecomesLessThan",
    "timestamp": "{{$timestamp}}",
    "balloon_id": "{{balloon_id}}",
    "value": "{{$value}}"
  }
  ```

**Occurrence** : Each time

---

#### Règle 3 : Strong Wind Alert

**Condition de déclenchement :**
```
Wind Speed (km/h) becomes greater than 25
```

**Action : Custom Webhook**
- **URL** : `https://skynav-agent-backend.azurewebsites.net/api/webhook`
- **Method** : POST
- **Headers** : (mêmes que ci-dessus)
- **Body** :
  ```json
  {
    "alert_type": "strong_wind",
    "alert_name": "Strong Wind Alert",
    "message": "Wind speed exceeds 25 km/h. Consider landing or altitude change.",
    "threshold": 25.0,
    "operator": "BecomesGreaterThan",
    "timestamp": "{{$timestamp}}",
    "balloon_id": "{{balloon_id}}",
    "value": "{{$value}}"
  }
  ```

**Occurrence** : Each time

---

#### Règle 4 : Low Battery Alert

**Condition de déclenchement :**
```
Battery (%) becomes less than 15
```

**Action : Custom Webhook**
- **URL** : `https://skynav-agent-backend.azurewebsites.net/api/webhook`
- **Method** : POST
- **Headers** : (mêmes que ci-dessus)
- **Body** :
  ```json
  {
    "alert_type": "low_battery",
    "alert_name": "Low Battery Alert",
    "message": "Balloon battery level is critically low (< 15%). Telemetry may be lost soon.",
    "threshold": 15.0,
    "operator": "BecomesLessThan",
    "timestamp": "{{$timestamp}}",
    "balloon_id": "{{balloon_id}}",
    "value": "{{$value}}"
  }
  ```

**Occurrence** : Each time

### Étape 5 : Activer les règles

1. Pour chaque règle, cliquer sur le toggle **Start**
2. Vérifier que l'indicateur passe à "Running"
3. Les alertes sont maintenant actives

## Test de la configuration

### Option 1 : Attendre des conditions réelles
Laisser la simulation s'exécuter et observer les déclenchements naturels d'alertes.

### Option 2 : Tests manuels via l'interface CesiumJS
Le viewer CesiumJS (http://localhost:8080) a des boutons de test d'alerte :

1. Ouvrir le panneau "Alert Simulator"
2. Sélectionner un ballon
3. Cliquer sur un bouton d'alerte :
   - **Low Propane** → Force propane_level_pct = 10%
   - **Rapid Descent** → Force vertical_speed_mps = -5 m/s
   - **Strong Wind** → Force wind_speed_kmh = 30 km/h

Les événements de télémétrie modifiés seront envoyés à Event Hub → Eventhouse → Activator → Webhook.

### Vérification des webhooks reçus

Consulter les logs Azure App Service du backend :

```bash
az webapp log tail --name skynav-agent-backend --resource-group skynav-rg
```

Rechercher les lignes :
```
[INFO] Webhook received: alert_type=low_propane, balloon_id=BALLOON-001
```

## Structure du payload webhook reçu

Le backend recevra des requêtes POST avec :

**Headers :**
```
X-Webhook-Secret: 089be8c9e30f65f1ec6ba6e45d42a05710cf60335a4aa266601a6444fd7934a7
Content-Type: application/json
```

**Body (exemple Low Propane) :**
```json
{
  "alert_type": "low_propane",
  "alert_name": "Low Propane Alert",
  "message": "Balloon propane level has dropped below 20%. Immediate landing recommended.",
  "threshold": 20.0,
  "operator": "BecomesLessThan",
  "timestamp": "2026-03-23T09:15:42.123Z",
  "balloon_id": "BALLOON-003",
  "value": 18.5
}
```

## Dépannage

### Les règles ne se déclenchent pas

1. **Vérifier l'ingestion dans Eventhouse** :
   ```kql
   balloon_telemetry
   | where ingestion_time() > ago(5m)
   | count
   ```
   → Doit retourner > 0

2. **Vérifier la réception Event Hub** :
   - Portail Azure → Event Hub `balloon-telemetry`
   - Métriques → Incoming Messages (dernières 5 minutes)

3. **Vérifier les valeurs de télémétrie** :
   ```kql
   balloon_telemetry
   | where ingestion_time() > ago(5m)
   | project timestamp, balloon_id, propane_level_pct, vertical_speed_mps
   | order by timestamp desc
   | take 20
   ```

4. **Logs Activator** :
   - Interface Activator → View → Activity log
   - Rechercher les erreurs de déclenchement

### Erreur de webhook (HTTP 401, 403, 500)

1. **Tester le webhook manuellement** :
   ```bash
   curl -X POST https://skynav-agent-backend.azurewebsites.net/api/webhook \
     -H "X-Webhook-Secret: 089be8c9e30f65f1ec6ba6e45d42a05710cf60335a4aa266601a6444fd7934a7" \
     -H "Content-Type: application/json" \
     -d '{"alert_type":"test","balloon_id":"TEST-001","value":15.0}'
   ```

2. **Vérifier le backend** :
   ```bash
   az webapp show --name skynav-agent-backend --resource-group skynav-rg \
     --query state
   ```
   → Doit retourner `"Running"`

3. **Consulter les logs détaillés** :
   ```bash
   az webapp log download --name skynav-agent-backend \
     --resource-group skynav-rg --log-file logs.zip
   ```

### Variables de template non remplacées

Si `{{balloon_id}}` apparaît tel quel dans le webhook :
- Vérifier que l'attribut `balloon_id` est bien défini comme **clé d'identification**
- Recréer la règle en sélectionnant explicitement les variables dynamiques

## Métriques de monitoring

### Alertes déclenchées (dernières 24h)
```kql
balloon_telemetry
| where ingestion_time() > ago(24h)
| where propane_level_pct < 20 or vertical_speed_mps < -3 
        or wind_speed_kmh > 25 or battery_pct < 15
| summarize AlertCount = count() by bin(timestamp, 1h), 
    AlertType = case(
        propane_level_pct < 20, "Low Propane",
        vertical_speed_mps < -3, "Rapid Descent",
        wind_speed_kmh > 25, "Strong Wind",
        battery_pct < 15, "Low Battery",
        "Unknown"
    )
| render timechart
```

### Ballons avec propane critique
```kql
balloon_telemetry
| where ingestion_time() > ago(1h)
| summarize LastPropane = arg_max(timestamp, propane_level_pct) by balloon_id
| where LastPropane < 20
| project balloon_id, LastPropane
```

## Fichiers générés

- `reflex_entities_webhook.json` : Entités Activator complètes (référence JSON)
- `CONFIGURATION_WEBHOOK.md` : Ce guide de configuration

## Références

- [Fabric Activator Documentation](https://learn.microsoft.com/fabric/real-time-intelligence/reflex-overview)
- [Custom Webhook Actions](https://learn.microsoft.com/fabric/real-time-intelligence/reflex-actions)
- SkyNav Simulator : `C:\Users\flthibau\OneDrive - Microsoft\Desktop\FY26\EPS\SkyNav-iot`
- Backend webhook : Azure App Service `skynav-agent-backend`
