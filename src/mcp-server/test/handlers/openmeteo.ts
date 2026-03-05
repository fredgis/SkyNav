import { http, HttpResponse } from "msw";

export const openmeteoHandlers = [
  // Current weather + hourly forecast
  http.get("https://api.open-meteo.com/v1/forecast", ({ request }) => {
    const url = new URL(request.url);
    const hourlyParams = url.searchParams.get("hourly") ?? "";

    // Wind profile request (pressure-level data)
    if (hourlyParams.includes("wind_speed_925hPa")) {
      return HttpResponse.json({
        latitude: Number(url.searchParams.get("latitude")),
        longitude: Number(url.searchParams.get("longitude")),
        hourly: {
          time: ["2026-03-05T12:00"],
          wind_speed_925hPa: [15.2],
          wind_direction_925hPa: [200],
          wind_speed_850hPa: [22.8],
          wind_direction_850hPa: [210],
          wind_speed_700hPa: [35.1],
          wind_direction_700hPa: [240],
          wind_speed_500hPa: [50.3],
          wind_direction_500hPa: [260],
        },
      });
    }

    // Standard weather forecast
    return HttpResponse.json({
      latitude: Number(url.searchParams.get("latitude")),
      longitude: Number(url.searchParams.get("longitude")),
      current: {
        temperature_2m: 22.5,
        wind_speed_10m: 12.3,
        wind_direction_10m: 180,
        precipitation: 0.0,
      },
      hourly: {
        time: [
          "2026-03-05T08:00",
          "2026-03-05T09:00",
          "2026-03-05T10:00",
        ],
        temperature_2m: [18.2, 19.1, 20.0],
        wind_speed_10m: [10.5, 11.0, 11.5],
        wind_direction_10m: [175, 178, 180],
        precipitation_probability: [10, 15, 20],
      },
    });
  }),

  // Air quality endpoint
  http.get("https://air-quality-api.open-meteo.com/v1/air-quality", ({ request }) => {
    const url = new URL(request.url);
    return HttpResponse.json({
      latitude: Number(url.searchParams.get("latitude")),
      longitude: Number(url.searchParams.get("longitude")),
      current: {
        pm2_5: 8.3,
        pm10: 15.7,
        european_aqi: 25,
      },
    });
  }),
];
