<!--
  Sync Impact Report
  ==================
  Version change: N/A → 1.0.0 (initial ratification)
  
  Added principles:
    I.   Spec-Driven TDD (NON-NEGOTIABLE)
    II.  No Hardcoded Secrets
    III. Data Contract Alignment
    IV.  Co-located Tests
    V.   Strict Typing
    VI.  Realistic Simulation
    VII. Async-First
  
  Added sections:
    - Tech Stack Constraints
    - Development Workflow
    - Governance
  
  Removed sections: (none — initial version)
  
  Templates requiring updates:
    ✅ plan-template.md — Constitution Check section aligns
       with all 7 principles; no changes needed.
    ✅ spec-template.md — User scenarios / acceptance criteria
       compatible with spec-driven TDD workflow; no changes needed.
    ✅ tasks-template.md — Test-first task ordering and
       phase structure compatible; no changes needed.
    ✅ checklist-template.md — Generic; no principle-specific
       references; no changes needed.
  
  Follow-up TODOs: (none)
-->

# SkyNav Constitution

## Core Principles

### I. Spec-Driven TDD (NON-NEGOTIABLE)

Every feature MUST begin with a spec-kit specification written
before any implementation code. The red-green-refactor cycle
is strictly enforced across all domains:

- Tests MUST be written first and submitted for approval.
- Approved tests MUST fail (red) before implementation begins.
- Implementation MUST make failing tests pass (green) with
  the minimum code required.
- Refactoring MUST NOT change external behavior; all tests
  MUST remain green.
- No pull request may merge code that was written before its
  corresponding tests.

### II. No Hardcoded Secrets

All credentials, connection strings, API keys, and tokens
MUST be externalized. Secrets MUST NEVER appear in source
code, configuration files committed to version control, or
log output.

- Environment variables MUST use the `SKYNAV_*` prefix
  (e.g., `SKYNAV_EVENTHUB_CONNECTION_STRING`).
- Production secrets MUST be stored in Azure Key Vault.
- `.env` files MUST be listed in `.gitignore`.
- CI/CD pipelines MUST use secret variables or vault
  references — never inline values.

### III. Data Contract Alignment

The telemetry schema is the single source of truth across
every layer of the stack. Field names, types, and units
MUST be identical in:

- **Python**: Pydantic v2 models (IoT simulator).
- **KQL**: Eventhouse table columns
  (`balloon_telemetry`, `weather_observations`,
  `flight_alerts`).
- **TypeScript**: Zod schemas and TypeScript interfaces
  (MCP server, React frontend).
- **Fabric IQ**: Ontology entity definitions.

Any schema change MUST be propagated to all four layers
in the same pull request. A breaking schema change MUST
include a migration plan.

### IV. Co-located Tests

Test files MUST live adjacent to the source files they
cover. This applies to every domain:

- **Python** (IoT simulator): `pytest` test files
  alongside modules (e.g., `telemetry.py` →
  `test_telemetry.py` in the same directory).
- **TypeScript** (MCP server): `Vitest` test files
  co-located with tool implementations
  (e.g., `weather.ts` → `weather.test.ts`).
- **React** (frontend): React Testing Library specs
  next to components (e.g., `FleetMap.tsx` →
  `FleetMap.test.tsx`).

Shared test fixtures and helpers MAY live in a
`__fixtures__` or `test-utils` directory at the domain
root.

### V. Strict Typing

All code MUST be statically typed with zero escape hatches:

- **Python**: Type hints MUST use PEP 604 union syntax
  (`X | None`) and pass `mypy --strict` or equivalent.
- **TypeScript**: `tsconfig.json` MUST enable `strict: true`.
  The `any` type is forbidden — use `unknown` with type
  guards instead.
- **Zod**: All external data (API responses, user input,
  message payloads) MUST be validated through Zod schemas
  before use.

### VI. Realistic Simulation

The IoT simulator MUST produce geographically and
physically plausible telemetry:

- GPS trajectories MUST follow real Vallée de la Loire
  geography (coordinates within the Loire Valley region,
  approximately 47.0°–47.7° N, 0.0°–2.5° E).
- Wind physics MUST be plausible: wind speed affects drift,
  altitude changes follow thermal and burner models.
- Telemetry frequency MUST be every 5 seconds per balloon.
- Propane levels, envelope temperature, and passenger
  counts MUST stay within physically realistic ranges.

### VII. Async-First

All I/O-bound operations MUST use `async`/`await`:

- Python: `asyncio` event loop with `async def` for all
  Event Hubs producers, HTTP calls, and file I/O.
  The `azure-eventhub` SDK MUST use its async producer
  (`EventHubProducerClient` from
  `azure.eventhub.aio`).
- TypeScript: Async functions for all MCP tool handlers,
  API calls, and data fetching.
- Blocking I/O calls inside async contexts are forbidden.

## Tech Stack Constraints

The following technology choices are fixed for this project
and MUST NOT be substituted without a constitutional
amendment:

| Domain | Stack |
|---|---|
| IoT Simulator | Python 3.11+, Pydantic v2, `azure-eventhub`, `pytest` with `hypothesis` |
| MCP Server | TypeScript, `@modelcontextprotocol/sdk`, Zod, Vitest with MSW |
| Data Queries | KQL (Kusto Query Language) against Fabric Eventhouse |
| Data Platform | Microsoft Fabric (Real-Time Intelligence, Fabric IQ, Custom Workloads) |
| Frontend | React, CopilotKit, `react-leaflet`, WebSocket telemetry |

## Development Workflow

All contributors (human and agent) MUST follow this workflow:

- **Branching**: Feature branches off `main`. Branch names
  MUST follow the pattern `<issue-number>-<short-name>`
  (e.g., `42-telemetry-schema`).
- **Issue-driven**: Every branch MUST reference a GitHub
  Issue. No work without a tracking issue.
- **Pull Requests**: All changes MUST go through a PR.
  Direct pushes to `main` are forbidden.
- **Code Review**: At least one approval MUST be obtained
  before merge. Reviews MUST verify principle compliance
  (especially Principles I, III, and V).
- **Squad Collaboration**: Agent squads coordinate via
  contracts and shared specs. Cross-squad dependencies
  MUST be declared in the feature plan.
- **CI Gates**: Tests MUST pass, types MUST check, and
  linting MUST be clean before merge is allowed.

## Governance

This constitution is the supreme authority for the SkyNav
project. In case of conflict between this document and any
other project guidance, this constitution prevails.

- **Compliance**: Every PR review MUST verify adherence to
  the Core Principles. Violations MUST be flagged and
  resolved before merge.
- **Amendments**: Any change to this constitution MUST be:
  1. Proposed as a dedicated PR with rationale.
  2. Reviewed and approved by at least one project lead.
  3. Accompanied by a migration plan if the change affects
     existing code or workflows.
  4. Versioned according to semantic versioning (see below).
- **Versioning**:
  - MAJOR: Principle removal, redefinition, or backward-
    incompatible governance change.
  - MINOR: New principle added, existing principle
    materially expanded.
  - PATCH: Wording clarification, typo fix, non-semantic
    refinement.
- **Runtime Guidance**: See `copilot-instructions.md` and
  domain-specific instruction files in `.github/instructions/`
  for day-to-day development guidance that implements these
  principles.

**Version**: 1.0.0 | **Ratified**: 2026-03-05 | **Last Amended**: 2026-03-05
