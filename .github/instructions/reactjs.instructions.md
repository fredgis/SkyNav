---
name: "reactjs-instructions"
description: "React frontend conventions: CopilotKit hooks (useCopilotChat, useCopilotAction) for conversational UI, Leaflet map components for geospatial visualization, React Testing Library with MSW, spec-kit TDD workflow"
applyTo: "**/*.{tsx,jsx,css}"
---

## CopilotKit Integration

- Use `useCopilotChat` for the conversational agent panel — provides message history, streaming responses, and context injection
- Register fleet actions with `useCopilotAction` including typed parameter schemas — enables natural language commands like "show balloon B-001 weather"
- Wrap the app in `<CopilotKit publicApiKey={...}>` at the root — all child components can access CopilotKit hooks
- Use `useCopilotReadable` to expose dashboard state (selected balloon, active filters) as context — the agent sees what the user sees

```tsx
import { useCopilotAction } from "@copilotkit/react-core";

function FleetDashboard() {
  useCopilotAction({
    name: "showBalloonWeather",
    description: "Display weather conditions at a balloon's current position",
    parameters: [
      { name: "balloonId", type: "string", description: "Balloon identifier (e.g., B-001)", required: true },
    ],
    handler: async ({ balloonId }) => {
      const balloon = fleet.find((b) => b.balloon_id === balloonId);
      if (!balloon) return "Balloon not found";
      setSelectedBalloon(balloon);
      setShowWeatherPanel(true);
      return `Showing weather for ${balloonId}`;
    },
  });
}
```

## Leaflet Map Components

- Use `react-leaflet` with `MapContainer`, `TileLayer`, and custom markers — lightweight alternative to Google Maps with no API key required
- Create a `BalloonMarker` component with custom icon reflecting balloon status (airborne/grounded/alert) — visual feedback at a glance
- Implement `useMap()` hook for programmatic pan/zoom when a balloon is selected — keeps the UI responsive to user actions
- Add `Polyline` for flight path history and `Circle` for restricted zones — overlays provide spatial context

```tsx
import { MapContainer, TileLayer, Marker, Popup } from "react-leaflet";
import L from "leaflet";

const balloonIcon = (status: "airborne" | "grounded" | "alert") =>
  L.divIcon({
    className: `balloon-marker balloon-marker--${status}`,
    iconSize: [32, 32],
  });

function FleetMap({ balloons }: { balloons: BalloonPosition[] }) {
  return (
    <MapContainer center={[45.0, 2.0]} zoom={6} style={{ height: "100%", width: "100%" }}>
      <TileLayer url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png" />
      {balloons.map((b) => (
        <Marker key={b.balloon_id} position={[b.latitude, b.longitude]} icon={balloonIcon(b.status)}>
          <Popup>{b.balloon_id} — {b.altitude_m}m</Popup>
        </Marker>
      ))}
    </MapContainer>
  );
}
```

## WebSocket Telemetry

- Manage WebSocket connections in a custom `useTelemetryStream` hook with `useEffect` cleanup — prevents memory leaks on unmount
- Implement reconnection with exponential backoff (1s, 2s, 4s, max 30s) — handles transient network failures gracefully
- Parse incoming JSON messages with a Zod schema matching the Python `BalloonTelemetry` model — catches schema drift early
- Update balloon positions via `useReducer` dispatch for predictable state updates — avoids stale closure issues with `useState`

```tsx
function useTelemetryStream(url: string) {
  const [balloons, dispatch] = useReducer(telemetryReducer, new Map());

  useEffect(() => {
    let ws: WebSocket;
    let retryDelay = 1000;

    function connect() {
      ws = new WebSocket(url);
      ws.onmessage = (event) => {
        const telemetry = BalloonTelemetrySchema.parse(JSON.parse(event.data));
        dispatch({ type: "UPDATE", payload: telemetry });
        retryDelay = 1000;
      };
      ws.onclose = () => {
        setTimeout(connect, retryDelay);
        retryDelay = Math.min(retryDelay * 2, 30000);
      };
    }

    connect();
    return () => ws?.close();
  }, [url]);

  return balloons;
}
```

## Component Architecture

- One component per file with a matching `.test.tsx` file — co-located tests are easier to maintain
- Export TypeScript `interface` for component props at the top of each file — enables type checking in parent components
- Use composition over deep prop drilling — pass data via context providers for fleet state and user preferences
- Keep components under 150 lines — extract hooks and utilities into separate files when they grow

## Testing with React Testing Library

- Test user-visible behavior, not implementation details — query by role, label, or text, never by CSS class or test ID
- Use MSW to mock MCP server tool responses — `http.get()` handlers return known JSON fixtures
- Test CopilotKit actions by verifying side effects (state changes, panel visibility) — not by asserting on hook internals
- Follow red-green-refactor: write the test describing expected behavior, implement the component, refactor for accessibility

```tsx
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { FleetDashboard } from "./FleetDashboard";

test("displays balloon details when marker is clicked", async () => {
  render(<FleetDashboard balloons={mockBalloons} />);
  const marker = screen.getByRole("button", { name: /B-001/i });
  await userEvent.click(marker);
  expect(screen.getByText(/altitude/i)).toBeInTheDocument();
});
```

## Styling

- Use CSS Modules (`.module.css`) for component-scoped styles — prevents class name collisions across dashboard panels
- Follow a consistent color palette for balloon status: green (airborne), gray (grounded), red (alert) — matches map marker icons
- Use CSS custom properties for theme values (`--color-primary`, `--spacing-md`) — enables future dark mode support
- Responsive layout with CSS Grid for the dashboard and Flexbox for panels — works on tablet and desktop viewports
