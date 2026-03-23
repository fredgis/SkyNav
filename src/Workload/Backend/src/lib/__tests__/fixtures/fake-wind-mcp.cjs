const readline = require("node:readline");

const rl = readline.createInterface({
  input: process.stdin,
  output: process.stdout,
  terminal: false,
});

function send(message) {
  process.stdout.write(`${JSON.stringify(message)}\n`);
}

rl.on("line", (line) => {
  let message;
  try {
    message = JSON.parse(line);
  } catch {
    return;
  }

  if (message.method === "initialize") {
    send({
      jsonrpc: "2.0",
      id: message.id,
      result: {
        protocolVersion: "2024-11-05",
        capabilities: { tools: { listChanged: true } },
        serverInfo: { name: "fake-wind", version: "1.0.0" },
      },
    });
    return;
  }

  if (message.method === "tools/call") {
    const { name, arguments: args = {} } = message.params ?? {};
    let payload;

    switch (name) {
      case "get_current_weather":
        payload = {
          observation: {
            timestamp: "2026-03-20T14:00",
            latitude: args.latitude,
            longitude: args.longitude,
            temperature_c: 13.6,
            humidity_pct: 72,
            pressure_hpa: 1014.2,
            wind_speed_kmh: 18.4,
            wind_direction_deg: 64,
          },
        };
        break;
      case "get_wind_at_altitude":
        payload = {
          profile: [
            { altitude_m: 200, pressure_hpa: 1000, speed_kmh: 12.3, direction_deg: 70 },
            { altitude_m: 500, pressure_hpa: 950, speed_kmh: 15.5, direction_deg: 90 },
          ],
        };
        break;
      case "get_wind_forecast":
        payload = {
          forecast: [
            { timestamp: "2026-03-20T15:00", speed_kmh: 19.1, direction_deg: 95 },
            { timestamp: "2026-03-20T16:00", speed_kmh: 20.4, direction_deg: 98 },
          ],
        };
        break;
      default:
        send({
          jsonrpc: "2.0",
          id: message.id,
          error: { code: -32601, message: `Unknown tool: ${name}` },
        });
        return;
    }

    send({
      jsonrpc: "2.0",
      id: message.id,
      result: {
        content: [{ type: "text", text: JSON.stringify(payload) }],
      },
    });
  }
});
