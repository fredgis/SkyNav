import { http, HttpResponse } from "msw";

export const sunriseSunsetHandlers = [
  http.get("https://api.sunrise-sunset.org/json", () => {
    return HttpResponse.json({
      results: {
        sunrise: "2026-03-05T07:15:00+00:00",
        sunset: "2026-03-05T18:49:00+00:00",
        solar_noon: "2026-03-05T13:02:00+00:00",
        civil_twilight_begin: "2026-03-05T06:42:00+00:00",
        civil_twilight_end: "2026-03-05T19:22:00+00:00",
      },
      status: "OK",
    });
  }),
];
