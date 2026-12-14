import crypto from 'node:crypto';

const OLA_BASE = 'https://api.olamaps.io';

export function getOlaMapsConfig() {
  const apiKey = (process.env.OLA_MAPS_API_KEY || '').trim();
  return {
    apiKey,
    configured: apiKey.length > 0,
  };
}

export function getOlaMapsStatus() {
  const { configured } = getOlaMapsConfig();
  return {
    configured,
    provider: configured ? ('olamaps' as const) : ('corridor-fallback' as const),
  };
}

export function isAllowedOlaUrl(targetUrl: string): boolean {
  try {
    const parsed = new URL(targetUrl);
    return parsed.protocol === 'https:' && parsed.hostname === 'api.olamaps.io';
  } catch {
    return false;
  }
}

export function withOlaApiKey(targetUrl: string, apiKey: string): string {
  const u = new URL(targetUrl);
  if (!u.searchParams.has('api_key')) {
    u.searchParams.set('api_key', apiKey);
  }
  return u.toString();
}

export function rewriteOlaUrlsToProxy(obj: unknown, proxyPrefix = '/api/olamaps/upstream/'): unknown {
  if (typeof obj === 'string') {
    if (obj === OLA_BASE) {
      return proxyPrefix.replace(/\/$/, '');
    }
    if (obj.startsWith(`${OLA_BASE}/`)) {
      const upstreamUrl = new URL(obj);
      upstreamUrl.searchParams.delete('api_key');
      const path = upstreamUrl.pathname.slice(1).replace(/%7B/gi, '{').replace(/%7D/gi, '}');
      return `${proxyPrefix}${path}${upstreamUrl.search}${upstreamUrl.hash}`;
    }
    return obj;
  }
  if (Array.isArray(obj)) {
    return obj.map((item) => rewriteOlaUrlsToProxy(item, proxyPrefix));
  }
  if (obj && typeof obj === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(obj)) {
      out[k] = rewriteOlaUrlsToProxy(v, proxyPrefix);
    }
    return out;
  }
  return obj;
}

// Decode Google/Ola encoded polyline string to [lng, lat][] pairs for MapLibre GeoJSON
export function decodePolyline(encoded: string): Array<[number, number]> {
  const coords: Array<[number, number]> = [];
  let index = 0;
  let lat = 0;
  let lng = 0;

  while (index < encoded.length) {
    let shift = 0;
    let result = 0;
    let byte: number;
    do {
      byte = encoded.charCodeAt(index++) - 63;
      result |= (byte & 0x1f) << shift;
      shift += 5;
    } while (byte >= 0x20 && index < encoded.length);
    const dLat = (result & 1) !== 0 ? ~(result >> 1) : result >> 1;
    lat += dLat;

    shift = 0;
    result = 0;
    do {
      byte = encoded.charCodeAt(index++) - 63;
      result |= (byte & 0x1f) << shift;
      shift += 5;
    } while (byte >= 0x20 && index < encoded.length);
    const dLng = (result & 1) !== 0 ? ~(result >> 1) : result >> 1;
    lng += dLng;

    coords.push([lng / 1e5, lat / 1e5]);
  }
  return coords;
}

export const FALLBACK_NCR_PLACES = [
  {
    place_id: 'rs-place-1',
    description: 'Sector 18 Metro Station, Noida, Uttar Pradesh',
    lat: 28.5708,
    lng: 77.3261,
  },
  {
    place_id: 'rs-place-2',
    description: 'Botanical Garden Metro Station, Sector 38, Noida',
    lat: 28.5642,
    lng: 77.3342,
  },
  {
    place_id: 'rs-place-3',
    description: 'Okhla Bird Sanctuary Metro, Noida Expressway',
    lat: 28.5561,
    lng: 77.3094,
  },
  {
    place_id: 'rs-place-4',
    description: 'Mahamaya Flyover Transit Hub, Noida',
    lat: 28.5450,
    lng: 77.3422,
  },
  {
    place_id: 'rs-place-5',
    description: 'Noida City Centre, Sector 32, Noida',
    lat: 28.5747,
    lng: 77.3560,
  },
  {
    place_id: 'rs-place-6',
    description: 'Pari Chowk Bus Terminal, Greater Noida',
    lat: 28.4651,
    lng: 77.5105,
  },
  {
    place_id: 'rs-place-7',
    description: 'Sharda University Main Gate, Knowledge Park III, Greater Noida',
    lat: 28.4729,
    lng: 77.4844,
  },
  {
    place_id: 'rs-place-8',
    description: 'Advant Navis Business Park, Sector 142, Noida Expressway',
    lat: 28.5008,
    lng: 77.4105,
  },
];

export async function fetchOlaAutocomplete(input: string) {
  const q = input.trim();
  if (!q) return [];
  const { apiKey, configured } = getOlaMapsConfig();
  if (!configured) {
    const lower = q.toLowerCase();
    return FALLBACK_NCR_PLACES.filter((p) => p.description.toLowerCase().includes(lower));
  }
  try {
    const url = `${OLA_BASE}/places/v1/autocomplete?input=${encodeURIComponent(q)}&location=28.5200,77.4000&api_key=${encodeURIComponent(apiKey)}`;
    const res = await fetch(url, {
      headers: { 'X-Request-Id': crypto.randomUUID() },
    });
    if (!res.ok) {
      const lower = q.toLowerCase();
      return FALLBACK_NCR_PLACES.filter((p) => p.description.toLowerCase().includes(lower));
    }
    const data = (await res.json()) as {
      predictions?: Array<{
        place_id?: string;
        description?: string;
        geometry?: { location?: { lat?: number; lng?: number } };
      }>;
    };
    return (data.predictions || []).map((p, idx) => ({
      place_id: p.place_id || `ola-${idx}`,
      description: p.description || 'Unknown Location',
      lat: p.geometry?.location?.lat,
      lng: p.geometry?.location?.lng,
    }));
  } catch {
    const lower = q.toLowerCase();
    return FALLBACK_NCR_PLACES.filter((p) => p.description.toLowerCase().includes(lower));
  }
}

export async function fetchOlaDirections(
  originLatLng: string,
  destLatLng: string,
  waypoints?: string
): Promise<{ coordinates: Array<[number, number]>; distanceText?: string; durationText?: string; source: 'olamaps' | 'fallback' }> {
  const { apiKey, configured } = getOlaMapsConfig();
  if (configured) {
    try {
      const params = new URLSearchParams({
        origin: originLatLng,
        destination: destLatLng,
        mode: 'driving',
        api_key: apiKey,
      });
      if (waypoints) params.set('waypoints', waypoints);
      const res = await fetch(`${OLA_BASE}/routing/v1/directions?${params.toString()}`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Request-Id': crypto.randomUUID(),
        },
      });
      if (res.ok) {
        const json = (await res.json()) as {
          routes?: Array<{
            overview_polyline?: string;
            legs?: Array<{ readable_distance?: string; readable_duration?: string }>;
          }>;
        };
        const route = json.routes?.[0];
        if (route?.overview_polyline) {
          const coordinates = decodePolyline(route.overview_polyline);
          if (coordinates.length >= 2) {
            return {
              coordinates,
              distanceText: route.legs?.[0]?.readable_distance,
              durationText: route.legs?.[0]?.readable_duration,
              source: 'olamaps',
            };
          }
        }
      }
    } catch {
      // Fall back to corridor geometry cleanly
    }
  }

  // Corridor fallback along Noida-Greater Noida Expressway
  return {
    coordinates: [
      [77.3261, 28.5708], // Sector 18
      [77.3342, 28.5642], // Botanical Garden
      [77.3422, 28.5450], // Mahamaya Flyover
      [77.4105, 28.5008], // Sector 142 Expressway
      [77.4630, 28.4775], // Knowledge Park II
      [77.4844, 28.4729], // Sharda University
    ],
    distanceText: '24.8 km',
    durationText: '43 mins',
    source: 'fallback',
  };
}
