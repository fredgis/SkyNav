interface NominatimResult {
  lat?: string;
  lon?: string;
  display_name?: string;
}

export interface GeocodedLocation {
  lat: number;
  lng: number;
  displayName: string;
}

export async function geocodeLocation(query: string): Promise<GeocodedLocation | null> {
  const trimmedQuery = query.trim();
  if (!trimmedQuery) {
    return null;
  }

  const url = new URL("https://nominatim.openstreetmap.org/search");
  url.searchParams.set("q", trimmedQuery.includes("France") ? trimmedQuery : `${trimmedQuery}, France`);
  url.searchParams.set("format", "jsonv2");
  url.searchParams.set("limit", "1");
  url.searchParams.set("countrycodes", "fr");
  url.searchParams.set("addressdetails", "0");

  const response = await fetch(url, {
    headers: {
      Accept: "application/json",
      "User-Agent": "SkyNavAgent/1.0 (map focus geocoder)",
    },
  });

  if (!response.ok) {
    throw new Error(`Geocoding failed with status ${response.status}`);
  }

  const results = (await response.json()) as NominatimResult[];
  const first = results[0];
  const lat = Number(first?.lat);
  const lng = Number(first?.lon);

  if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
    return null;
  }

  return {
    lat,
    lng,
    displayName: first?.display_name?.trim() || trimmedQuery,
  };
}