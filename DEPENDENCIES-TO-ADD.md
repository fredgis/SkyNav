# Dependencies to Add

## Frontend (src/Workload/Frontend/package.json)

Add to `dependencies`:
```json
"@ag-ui/client": "^1.0.0",
"@ag-ui/core": "^1.0.0",
"@github/copilot-sdk": "^1.0.0",
"rxjs": "^7.8.0"
```

Full command:
```bash
cd src/Workload/Frontend
npm install @ag-ui/client@^1.0.0 @ag-ui/core@^1.0.0 @github/copilot-sdk@^1.0.0 rxjs@^7.8.0
```

## Backend (src/Workload/Backend/package.json)

Add to `dependencies`:
```json
"@ag-ui/client": "^1.0.0",
"@ag-ui/core": "^1.0.0",
"@github/copilot-sdk": "^1.0.0",
"rxjs": "^7.8.0"
```

Full command:
```bash
cd src/Workload/Backend
npm install @ag-ui/client@^1.0.0 @ag-ui/core@^1.0.0 @github/copilot-sdk@^1.0.0 rxjs@^7.8.0
```

## Note

The backend needs these packages because `copilotkit.ts` imports `CopilotSDKAgent` from the frontend codebase.
