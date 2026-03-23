import { http, HttpResponse } from "msw";

export const overpassHandlers = [
  http.post("https://overpass-api.de/api/interpreter", async ({ request }) => {
    const body = await request.text();

    // Return empty results if query contains "nonexistent"
    if (body.includes("nonexistent")) {
      return HttpResponse.json({ elements: [] });
    }

    return HttpResponse.json({
      elements: [
        {
          type: "node",
          id: 123456,
          lat: 47.4045,
          lon: 0.9712,
          tags: {
            name: "Parc des Mini-Châteaux",
            leisure: "park",
          },
        },
        {
          type: "node",
          id: 789012,
          lat: 47.4150,
          lon: 0.9900,
          tags: {
            name: "Jardin Public",
            amenity: "park",
          },
        },
      ],
    });
  }),
];
