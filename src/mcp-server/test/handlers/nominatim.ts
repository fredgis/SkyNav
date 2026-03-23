import { http, HttpResponse } from "msw";

export const nominatimHandlers = [
  // Forward geocoding
  http.get("https://nominatim.openstreetmap.org/search", () => {
    return HttpResponse.json([
      {
        lat: "47.4133",
        lon: "0.9847",
        display_name: "Amboise, Indre-et-Loire, Centre-Val de Loire, France",
      },
    ]);
  }),

  // Reverse geocoding
  http.get("https://nominatim.openstreetmap.org/reverse", () => {
    return HttpResponse.json({
      lat: "47.4133",
      lon: "0.9847",
      display_name: "2 Rue Victor Hugo, 37400 Amboise, France",
    });
  }),
];
