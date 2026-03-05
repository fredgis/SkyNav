import { http, HttpResponse } from "msw";

export const faaHandlers = [
  http.get("https://external-api.faa.gov/notamapi/v1/notams", ({ request }) => {
    const clientId = request.headers.get("client_id");

    if (!clientId) {
      return new HttpResponse(JSON.stringify({ error: "Unauthorized" }), {
        status: 401,
        headers: { "Content-Type": "application/json" },
      });
    }

    return HttpResponse.json({
      items: [
        {
          properties: {
            coreNOTAMData: {
              notam: {
                id: "A0123/26",
                text: "TEMPORARY FLIGHT RESTRICTION - AIRSHOW",
                effectiveStart: "2026-03-05T06:00:00Z",
                effectiveEnd: "2026-03-05T18:00:00Z",
                location: "LFOT Amboise",
                coordinates: { latitude: 47.4133, longitude: 0.9847 },
                affectedFIR: "LFFF",
              },
              notamTranslation: [
                { simpleText: "TEMPORARY FLIGHT RESTRICTION - AIRSHOW" },
              ],
            },
          },
        },
      ],
      totalCount: 1,
    });
  }),
];
