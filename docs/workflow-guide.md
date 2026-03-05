# SkyNav — Guide du workflow de développement assisté par IA

> Ce document explique l'enchaînement complet des outils et étapes utilisés pour passer d'une **idée de projet** à des **tâches de code prêtes à implémenter**, en utilisant 3 outils complémentaires : Agent Forge, Spec-Kit et Squad.

---

## Vue d'ensemble

```
Vision (humain + Copilot Chat)
  → Contexte IA (Agent Forge) : Copilot comprend le projet
    → Règles (Constitution) : principes non-négociables
      → Exigences (Spec) : quoi construire, vérifiable
        → Architecture (Plan) : comment construire, décisions prises
          → Tâches (Tasks) : dans quel ordre coder, TDD
            → Code (implémentation)
```

Chaque étape **réduit l'ambiguïté**. On passe de "construire SkyNav" (infini) à "T001 : créer pyproject.toml avec ces dépendances exactes" (une action précise).

---

## Étape 0 — Vision et planification stratégique

| | |
|---|---|
| **Qui** | fredgis + GitHub Copilot Chat |
| **Outil** | Copilot Chat (conversation libre, pas de CLI) |
| **Quand** | Avant tout le reste |

### Ce qui a été fait

fredgis a ouvert une session Copilot Chat et décrit le projet SkyNav. Copilot a généré 3 documents de planification (~1 700 lignes) en une seule conversation :

| Fichier | Lignes | Rôle |
|---------|--------|------|
| `README.md` | 111 | Vision du projet, diagrammes d'architecture Mermaid |
| `plan.md` | 928 | Plan complet : scoring, architecture, 7 specs, 4 scénarios de démo |
| `feature-squads-plan.md` | 362 | Découpage en 5 squads, composition d'agents, graphe de dépendances |
| `toolchain-plan.md` | 391 | Plan d'utilisation des 3 outils (Agent Forge + Spec-Kit + Squad) |

### Pourquoi

Avant de coder, il faut un **cadre stratégique partagé**. Sans ça :
- Chaque développeur (humain ou IA) interprète le projet différemment
- Pas de vision commune de l'architecture
- Pas de découpage clair du travail

Ces documents servent de **contrat entre humains** sur ce qu'on construit et comment.

### Preuve

Le commit `a7440e2` porte le tag `Co-authored-by: Copilot`, confirmant que Copilot Chat a co-généré ces fichiers.

---

## Étape 1 — Issue GitHub + Branche

| | |
|---|---|
| **Qui** | Contributeur (flthibau) + Copilot Agent |
| **Outil** | `gh` CLI (GitHub CLI) |
| **Commande** | `gh issue create` + `git checkout -b feature/iot-simulator` |

### Ce qui a été fait

- Création de l'**Issue #1** : "Squad Simulator: IoT Python telemetry script"
- Création de la branche `feature/iot-simulator` depuis `main`

### Pourquoi

**Traçabilité et isolation.** Chaque feature doit être liée à une issue GitHub pour :
- Savoir **pourquoi** un changement existe (l'issue décrit le besoin)
- **Suivre l'avancement** (issue ouverte → PR → merge → issue fermée)
- **Travailler en parallèle** sans casser la branche principale (branches isolées)

C'est la base de **GitHub Flow**. Sans ça, deux personnes qui pushent sur `main` créent des conflits et de la confusion.

---

## Étape 2 — Agent Forge

| | |
|---|---|
| **Qui** | Contributeur manuellement (interactif, menus avec flèches) |
| **Outil** | `npx @agent-forge-copilot/cli forge init --mode create` |
| **Repo** | https://github.com/nicepkg/agent-forge |
| **Prérequis** | Node.js, npm, GitHub Copilot CLI |

### Ce qui a été généré

```
.github/
├── copilot-instructions.md          ← instructions globales pour Copilot
├── agents/
│   ├── coordinator.agent.md         ← orchestrateur multi-domaines
│   ├── iot-telemetry.agent.md       ← agent Python IoT
│   ├── mcp.agent.md                 ← agent MCP/Fabric
│   └── reactjs.agent.md             ← agent React/CopilotKit
├── instructions/
│   ├── iot-telemetry.instructions.md  ← règles pour fichiers .py
│   ├── mcp.instructions.md            ← règles pour fichiers .ts/.kql/.yaml
│   └── reactjs.instructions.md        ← règles pour fichiers .tsx/.jsx/.css
├── skills/
│   ├── iot-telemetry/SKILL.md       ← connaissances Python IoT
│   ├── mcp/SKILL.md                 ← connaissances MCP/Fabric
│   └── reactjs/SKILL.md             ← connaissances React/CopilotKit
└── prompts/
    └── iot-hot-air.prompt.md        ← prompt réutilisable
```

### Pourquoi

**Donner une mémoire persistante à GitHub Copilot.**

Par défaut, Copilot ne connaît rien de ton projet. Il ne sait pas que SkyNav utilise Pydantic v2, que les tests sont co-localisés, que les secrets passent par des variables d'environnement `SKYNAV_*`.

Agent Forge génère des fichiers que Copilot lit **automatiquement** à chaque conversation :

| Type de fichier | Rôle | Exemple |
|-----------------|------|---------|
| **Instructions** (`.instructions.md`) | Règles à suivre selon le type de fichier | "Pour les `.py`, utiliser Pydantic v2 avec `ConfigDict(frozen=True)`" |
| **Skills** (`SKILL.md`) | Connaissances spécialisées chargées selon le contexte | "Quand on parle de MCP, charger les patterns @modelcontextprotocol/sdk + Zod" |
| **Agents** (`.agent.md`) | Modes spécialisés invocables | "Agent IoT = Python + Pydantic + pytest + Event Hubs" |

**Résultat** : Sans Agent Forge, il faudrait rappeler le contexte projet à chaque conversation Copilot. Avec, Copilot connaît déjà les conventions, le stack technique, et les contraintes.

### Note technique

Agent Forge est **interactif** (menus terminal avec flèches, sélection de modèle). Il doit être exécuté manuellement, pas via un agent automatisé.

---

## Étape 3 — Spec-Kit initialisation

| | |
|---|---|
| **Qui** | Contributeur manuellement |
| **Outil** | `specify init . --ai copilot --script ps --no-git --force` |
| **Repo** | https://github.com/github/spec-kit |
| **Prérequis** | Python, uv (`uv tool install specify-cli --from git+https://github.com/github/spec-kit.git`) |

### Ce qui a été généré

```
.specify/
├── scripts/powershell/
│   ├── check-prerequisites.ps1
│   ├── common.ps1
│   ├── create-new-feature.ps1
│   ├── setup-plan.ps1
│   └── update-agent-context.ps1
└── templates/
    ├── constitution-template.md
    ├── spec-template.md
    ├── plan-template.md
    ├── tasks-template.md
    ├── checklist-template.md
    └── agent-file-template.md
```

### Pourquoi

**Installer le framework de spécification** dans le projet.

Coder directement depuis un `plan.md` de 928 lignes, c'est ingérable. Il manque :
- Des user stories précises avec critères d'acceptation
- Un modèle de données formel
- Des contrats d'interface entre composants
- Des tâches ordonnées avec dépendances

Spec-Kit fournit un workflow structuré en 4 étapes (**constitution → spec → plan → tasks**) qui transforme une idée vague en tâches de code précises et testables.

L'init installe les **templates** et **scripts** — c'est comme installer un framework avant de l'utiliser.

---

## Étape 4 — Squad

| | |
|---|---|
| **Qui** | Contributeur manuellement (interactif) |
| **Outil** | `npx squad init` puis `npx squad` |
| **Repo** | https://github.com/bradygaster/squad |
| **Prérequis** | Node.js **22+** (nécessite `node:sqlite` natif) |

### Ce qui a été généré

```
.squad/
├── team.md                 ← définition de l'équipe
├── config.json             ← configuration
├── routing.md              ← règles de routage des tâches
├── agents/
│   ├── tempest/            ← Lead — revoit l'architecture
│   ├── nimbus/             ← Simulator Dev — code Python/Pydantic
│   ├── sirocco/            ← Data Engineer — Event Hubs
│   ├── cirrus/             ← Tester — pytest
│   ├── scribe/             ← Logger — documentation
│   └── ralph/              ← Monitor — surveillance
└── templates/              ← templates de workflows
```

### Pourquoi

**Organiser le travail en équipe d'agents spécialisés.**

Un seul agent généraliste qui fait tout = qualité médiocre. Il code, teste, documente, revoit, le tout sans expertise profonde dans aucun domaine.

Squad crée des agents avec des **rôles distincts** :

| Agent | Rôle | Spécialité |
|-------|------|------------|
| **Tempest** | Lead | Revoit l'architecture, valide les décisions |
| **Nimbus** | Simulator Dev | Code Python, Pydantic, simulation |
| **Sirocco** | Data Engineer | Event Hubs, intégration données |
| **Cirrus** | Tester | pytest, tests property-based |
| **Scribe** | Logger | Documentation, changelog |
| **Ralph** | Monitor | Surveillance, métriques |

C'est le même principe qu'une vraie équipe : un développeur frontend ne devrait pas écrire les requêtes KQL.

### Note technique

Squad v0.8.20 nécessite Node.js 22+ pour le module natif `node:sqlite`. Node.js 20 provoque une erreur.

---

## Étape 5 — Spec-Kit slash commands (la chaîne de valeur)

| | |
|---|---|
| **Qui** | Copilot Agent (via subagents automatisés) |
| **Outil** | Slash commands `/speckit.constitution`, `/speckit.specify`, `/speckit.plan`, `/speckit.tasks` |
| **Mode** | Automatisé — pas d'interaction humaine requise |

C'est la partie la plus importante. Les 4 commandes s'enchaînent, chacune dépendant de la précédente.

### 5a. `/speckit.constitution` — Les règles du jeu

**Input** : Principes extraits du plan.md et copilot-instructions.md
**Output** : `.specify/memory/constitution.md`

7 principes fondamentaux définis :

1. **Spec-first TDD** — Écrire les spécifications avant le code, puis red-green-refactor
2. **No hardcoded secrets** — Variables d'environnement `SKYNAV_*` ou Azure Key Vault
3. **Data contract alignment** — Noms de champs Pydantic = colonnes KQL = interfaces TypeScript
4. **Co-located tests** — Fichiers de test à côté des fichiers source
5. **Strict typing** — Type hints Python (PEP 604), TypeScript strict, Zod validation
6. **Realistic simulation** — Modèles physiques plausibles (vent, thermique, propane)
7. **Async-first** — Architecture asynchrone pour l'IoT et les publishers

**Pourquoi** : Avant d'écrire une spec, s'accorder sur les **principes non-négociables**. Si quelqu'un génère du code avec une clé API en dur, c'est rejeté automatiquement. Sans constitution, chaque agent fait ses propres choix. Avec, tous suivent les mêmes règles.

---

### 5b. `/speckit.specify` — Quoi construire exactement

**Input** : Description du feature "IoT Telemetry Simulator" + constitution
**Output** : `specs/001-iot-telemetry-simulator/spec.md` + `checklists/requirements.md`

Contenu généré :
- **5 user stories** (P1 à P3) avec critères d'acceptation
- **17 exigences fonctionnelles**
- **6 entités clés**
- **10 critères de succès**

Exemples de user stories :
| Priorité | Story |
|----------|-------|
| P1 | Console Telemetry — voir les métriques en temps réel dans le terminal |
| P1 | Configurable Fleet — définir la flotte via YAML |
| P2 | Wind & Propane Physics — simulation physique réaliste |
| P2 | Event Hubs Streaming — envoyer les données vers Azure |
| P3 | Flight Scenarios — scénarios complets de vol |

**Pourquoi** : "Simuler des ballons" n'est pas testable. "Le simulateur génère un payload JSON toutes les 5 secondes avec 14 champs conformes au contrat telemetry-payload" est testable. La spec transforme des idées vagues en **exigences vérifiables**.

---

### 5c. `/speckit.plan` — Comment le construire

**Input** : spec.md + constitution
**Output** : Plusieurs fichiers dans `specs/001-iot-telemetry-simulator/`

| Fichier | Rôle |
|---------|------|
| `plan.md` | Plan d'implémentation avec structure de projet |
| `research.md` | 8 décisions techniques documentées |
| `data-model.md` | 8 entités Pydantic formelles |
| `contracts/telemetry-payload.md` | Contrat de données 14 champs (Python ↔ KQL ↔ TypeScript ↔ Fabric IQ) |
| `quickstart.md` | Guide de démarrage rapide |

Exemples de décisions techniques prises :
- Modèle de vent : 3 couches (sol, thermique, altitude)
- Machine à états : 5 états (preflight → ascending → cruising → descending → landed)
- Publisher abstraction : interface commune avec ConsolePublisher et EventHubPublisher

**Pourquoi** : Prendre les **décisions techniques avant de coder, pas pendant**. Le plan produit aussi le data-model et le contrat de données. Sans ça, le code Python et le code TypeScript utiliseraient des noms de champs différents, brisant l'intégration.

---

### 5d. `/speckit.tasks` — Dans quel ordre coder

**Input** : spec.md + plan.md + constitution
**Output** : `specs/001-iot-telemetry-simulator/tasks.md` — **37 tâches TDD**

| Phase | Tâches | Description |
|-------|--------|-------------|
| 1 — Setup | T001-T004 | Projet Python, dépendances, config |
| 2 — Fondations | T005-T011 | Modèles Pydantic (Balloon, Wind, GPS, etc.) |
| 3 — Console MVP | T012-T020 | Moteur de simulation, boucle, sortie console |
| 4 — Fleet | T021-T023 | Flotte configurable via YAML |
| 5 — Physique | T024-T027 | Vent multicouche, propane |
| 6 — Event Hubs | T028-T031 | Intégration Azure Event Hubs |
| 7 — Scénarios | T032-T034 | Scénarios complets de vol |
| 8 — Polish | T035-T037 | CLI, logging, documentation |

Chaque tâche suit le cycle **TDD** :
1. Écrire un test qui échoue (red)
2. Écrire le code minimal pour passer le test (green)
3. Refactorer (refactor)

Les tâches marquées `[P]` sont parallélisables (ex: T005, T006, T007 = trois modèles indépendants).

**Pourquoi** : Les tâches sont ordonnées par **dépendance**. Coder T028 (EventHubPublisher) avant T005 (BalloonState) serait impossible — le publisher a besoin des modèles. L'ordre élimine les blocages. Le MVP (Phases 1-3, 20 tâches) fonctionne sans Azure, permettant de valider la logique en local.

---

## Résumé : qui fait quoi

```
┌─────────────────────────────────────────────────────────────┐
│                    QUI A FAIT QUOI                          │
├─────────────────────────────────────────────────────────────┤
│                                                             │
│  fredgis + Copilot Chat                                     │
│    └── README.md, plan.md, feature-squads-plan.md,          │
│        toolchain-plan.md                                    │
│         │                                                   │
│  Contributeur + Copilot Agent                               │
│    └── Clone, Issue #1, branche feature/iot-simulator       │
│         │                                                   │
│  Contributeur (manuellement, interactif)                    │
│    ├── Agent Forge  → .github/                              │
│    │   (agents, instructions, skills, prompts)              │
│    ├── Spec-Kit init → .specify/                            │
│    │   (templates, scripts)                                 │
│    └── Squad init   → .squad/                               │
│        (équipe de 6 agents spécialisés)                     │
│         │                                                   │
│  Copilot Agent (via subagents automatisés)                  │
│    └── Spec-Kit slash commands                              │
│        → specs/001-iot-telemetry-simulator/                 │
│        ├── constitution.md (7 principes)                    │
│        ├── spec.md (5 stories, 17 requirements)             │
│        ├── plan.md + research.md + data-model.md            │
│        ├── contracts/telemetry-payload.md                   │
│        └── tasks.md (37 tâches TDD)                         │
│                                                             │
└─────────────────────────────────────────────────────────────┘
```

## Résumé : pourquoi chaque étape

| Étape | Outil | Ce qu'on obtient | Sans cette étape... |
|-------|-------|------------------|---------------------|
| 0 — Vision | Copilot Chat | Cadre stratégique partagé | Chacun interprète le projet différemment |
| 1 — Issue/Branche | gh CLI | Traçabilité et isolation | Conflits sur main, pas de suivi |
| 2 — Agent Forge | forge CLI | Mémoire projet pour Copilot | Copilot ne connaît pas les conventions |
| 3 — Spec-Kit init | specify CLI | Framework de spécification | Pas de structure pour les specs |
| 4 — Squad | squad CLI | Équipe d'agents spécialisés | Un seul agent généraliste médiocre |
| 5a — Constitution | /speckit.constitution | Principes non-négociables | Chaque agent fait ses propres choix |
| 5b — Specify | /speckit.specify | Exigences vérifiables | Impossible de valider le résultat |
| 5c — Plan | /speckit.plan | Décisions techniques prises | Décisions ad hoc pendant le code |
| 5d — Tasks | /speckit.tasks | Tâches ordonnées, TDD | Blocages, ordre de dev incohérent |

---

## Prérequis techniques

| Outil | Version min. | Installation |
|-------|-------------|-------------|
| Node.js | **22+** | https://nodejs.org (Squad nécessite `node:sqlite`) |
| npm | 10+ | Inclus avec Node.js |
| Python | 3.11+ | https://python.org |
| uv | 0.4+ | `pip install uv` ou https://docs.astral.sh/uv/ |
| gh CLI | 2.x | https://cli.github.com |
| Agent Forge | 0.2+ | `npm install -g @agent-forge-copilot/cli` |
| Spec-Kit | latest | `uv tool install specify-cli --from git+https://github.com/github/spec-kit.git` |
| Squad | 0.8+ | `npm install -g @bradygaster/squad-cli` |
| GitHub Copilot | Extension VS Code | Marketplace VS Code |

---

## Commandes de référence rapide

```bash
# Étape 1 — Issue + Branche
gh issue create --title "Feature: ..." --body "..."
git checkout -b feature/nom-feature

# Étape 2 — Agent Forge (interactif)
npx @agent-forge-copilot/cli forge init --mode create

# Étape 3 — Spec-Kit init
specify init . --ai copilot --script ps --no-git --force

# Étape 4 — Squad init (interactif)
npx squad init
npx squad

# Étape 5 — Spec-Kit slash commands (dans Copilot Chat)
# /speckit.constitution
# /speckit.specify
# /speckit.plan
# /speckit.tasks

# Étape 6 — Implémentation
# /speckit.implement
```

---

## Prochaines étapes après ce workflow

1. **Commiter** tous les fichiers générés sur la branche feature
2. **Implémenter** les 37 tâches (MVP = Phases 1-3, 20 tâches, sans Azure)
3. **Créer une PR** vers `main` pour review par fredgis
4. **Répéter** pour les autres features (MCP Server, React Frontend, etc.)
