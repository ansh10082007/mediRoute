/**
 * Routing & Simulated Mumbai Traffic / Flooding Service
 *
 * Uses OSRM public driving API when available (3s timeout).
 * If OSRM fails or is disabled, falls back to a documented Haversine model:
 *   roadDistanceKm = haversineKm * 1.35 (Mumbai road factor)
 *   baseEtaMinutes = max(4, round((roadDistanceKm / 28) * 60))
 *
 * Deterministic simulated traffic multiplier model (NOT live traffic):
 *   - normal   : 1.00x multiplier, +0 min penalty
 *   - moderate : 1.30x multiplier, +4 min note
 *   - heavy    : 1.65x multiplier, +8 min note
 *   - closed   : +18 min detour penalty & closure warning
 */

const OSRM_BASE_URL = 'https://router.project-osrm.org/route/v1/driving';
const OSRM_TIMEOUT_MS = 3000;
const MUMBAI_ROAD_FACTOR = 1.35;
const BASE_URBAN_SPEED_KMH = 28;

export const TRAFFIC_MODEL = {
  normal: { multiplier: 1.0, penaltyMinutes: 0 },
  moderate: { multiplier: 1.3, penaltyMinutes: 4 },
  heavy: { multiplier: 1.65, penaltyMinutes: 8 },
  closed: { multiplier: 2.0, penaltyMinutes: 18 },
};

export function haversineKm(a, b) {
  const toRad = (deg) => (deg * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const sinLat = Math.sin(dLat / 2);
  const sinLng = Math.sin(dLng / 2);
  const h =
    sinLat * sinLat + Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * sinLng * sinLng;
  return 2 * R * Math.asin(Math.sqrt(h));
}

function pointNearSegment(pt, a, b, radiusKm) {
  const distA = haversineKm(pt, a);
  const distB = haversineKm(pt, b);
  const mid = { lat: (a.lat + b.lat) / 2, lng: (a.lng + b.lng) / 2 };
  const distMid = haversineKm(pt, mid);
  return Math.min(distA, distB, distMid) <= radiusKm;
}

function routeHitsCorridor(origin, destination, corridor) {
  const pts = corridor.coordinates || [];
  const radius = corridor.radiusKm || 1.5;
  return pts.some((p) => pointNearSegment(p, origin, destination, radius));
}

function applyTrafficAdjustments(origin, destination, baseEtaMinutes, trafficConditions = []) {
  let highestMultiplier = 1.0;
  let penaltyMinutes = 0;
  const affectedCorridors = [];
  let hasClosedCorridor = false;

  for (const corridor of trafficConditions) {
    if (!routeHitsCorridor(origin, destination, corridor)) continue;

    const model = TRAFFIC_MODEL[corridor.status] || TRAFFIC_MODEL.normal;
    const mult = corridor.multiplier ?? model.multiplier;
    const pen = corridor.penaltyMinutes ?? model.penaltyMinutes;

    if (corridor.status === 'closed') {
      hasClosedCorridor = true;
      penaltyMinutes += pen;
      affectedCorridors.push(`${corridor.name} (CLOSED/WATERLOGGED +${pen}m detour)`);
    } else if (corridor.status === 'heavy' || corridor.status === 'moderate') {
      highestMultiplier = Math.max(highestMultiplier, mult);
      affectedCorridors.push(`${corridor.name} (${corridor.status})`);
    }
  }

  const etaMinutes = Math.max(
    4,
    Math.round(baseEtaMinutes * highestMultiplier + penaltyMinutes)
  );

  const trafficNote =
    affectedCorridors.length > 0
      ? `Simulated conditions: ${affectedCorridors.join(', ')}.`
      : 'Simulated normal corridor flow.';

  return { etaMinutes, trafficNote, affectedCorridors, hasClosedCorridor };
}

function buildFallbackRoute(origin, destination) {
  const straightKm = haversineKm(origin, destination);
  const distanceKm = Number((straightKm * MUMBAI_ROAD_FACTOR).toFixed(1));
  const baseEtaMinutes = Math.max(
    4,
    Math.round((distanceKm / BASE_URBAN_SPEED_KMH) * 60)
  );

  // Simple intermediate curve point for clean visualization
  const midLat = (origin.lat + destination.lat) / 2;
  const midLng = (origin.lng + destination.lng) / 2;
  const geometry = [
    [origin.lat, origin.lng],
    [Number((midLat + 0.002).toFixed(5)), Number((midLng + 0.002).toFixed(5))],
    [destination.lat, destination.lng],
  ];

  return {
    distanceKm,
    baseEtaMinutes,
    geometry,
    altGeometry: null,
    isFallback: true,
  };
}

async function fetchOsrmRoute(origin, destination) {
  const coords = `${origin.lng},${origin.lat};${destination.lng},${destination.lat}`;
  const url = `${OSRM_BASE_URL}/${coords}?overview=full&geometries=geojson&alternatives=true`;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), OSRM_TIMEOUT_MS);

  try {
    const res = await fetch(url, { signal: controller.signal });
    if (!res.ok) return null;
    const data = await res.json();
    if (!data?.routes?.length) return null;

    const primary = data.routes[0];
    const alt = data.routes[1] || null;
    const toLatLng = (line) => line.map(([lng, lat]) => [lat, lng]);

    return {
      distanceKm: Number((primary.distance / 1000).toFixed(1)),
      baseEtaMinutes: Math.max(3, Math.round(primary.duration / 60)),
      geometry: primary.geometry?.coordinates ? toLatLng(primary.geometry.coordinates) : null,
      altGeometry: alt?.geometry?.coordinates ? toLatLng(alt.geometry.coordinates) : null,
      isFallback: false,
    };
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

export async function calculateRoute(
  origin,
  destination,
  trafficConditions = [],
  { useExternalOsrm = true } = {}
) {
  const route =
    (useExternalOsrm ? await fetchOsrmRoute(origin, destination) : null) ||
    buildFallbackRoute(origin, destination);

  const traffic = applyTrafficAdjustments(
    origin,
    destination,
    route.baseEtaMinutes,
    trafficConditions
  );

  return {
    distanceKm: route.distanceKm,
    baseEtaMinutes: route.baseEtaMinutes,
    etaMinutes: traffic.etaMinutes,
    trafficNote: traffic.trafficNote,
    affectedCorridors: traffic.affectedCorridors,
    hasClosedCorridor: traffic.hasClosedCorridor,
    isFallback: route.isFallback,
    geometry: route.geometry,
    altGeometry: route.altGeometry,
    dataSource: 'SIMULATED DATA',
  };
}
