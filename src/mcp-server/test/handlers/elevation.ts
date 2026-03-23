import { http, HttpResponse } from "msw";

export const elevationHandlers = [
  http.get("https://api.open-elevation.com/api/v1/lookup", ({ request }) => {
    const url = new URL(request.url);
    const locations = url.searchParams.get("locations") ?? "";
    const [lat, lon] = locations.split(",").map(Number);

    // Simulate ocean coordinates (negative elevation)
    const isOcean = (lat !== undefined && lon !== undefined &&
      Math.abs(lat) < 1 && Math.abs(lon) > 170);
    const elevation = isOcean ? -50 : 65;

    return HttpResponse.json({
      results: [
        {
          latitude: lat,
          longitude: lon,
          elevation,
        },
      ],
    });
  }),
];
