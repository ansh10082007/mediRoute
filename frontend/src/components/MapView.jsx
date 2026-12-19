import { useEffect, useRef } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';

function pinHtml(color, label) {
  return `<div style="display:flex;align-items:center;justify-content:center;width:28px;height:28px;border-radius:9999px;background:${color};color:#fff;font-size:11px;font-weight:700;border:2px solid #fff;box-shadow:0 2px 6px rgba(10,22,40,.35);">${label}</div>`;
}

const CORRIDOR_COLORS = {
  normal: '#16a34a',
  moderate: '#d97706',
  heavy: '#ea580c',
  closed: '#dc2626',
};

export default function MapView({
  hospitals = [],
  ambulances = [],
  emergency = null,
  primaryRoute = null,
  altRoute = null,
  trafficCorridors = [],
  routeMeta = null,
  center = [19.095, 72.885],
  zoom = 12,
  heightClass = 'h-[400px]',
}) {
  const containerRef = useRef(null);
  const mapRef = useRef(null);
  const layerGroupRef = useRef(null);

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const map = L.map(containerRef.current, {
      center,
      zoom,
      zoomControl: true,
    });

    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap contributors (Real Map)',
      maxZoom: 18,
    }).addTo(map);

    layerGroupRef.current = L.layerGroup().addTo(map);
    mapRef.current = map;

    return () => {
      map.remove();
      mapRef.current = null;
      layerGroupRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const group = layerGroupRef.current;
    const map = mapRef.current;
    if (!group || !map) return;

    group.clearLayers();

    // Simulated Mumbai traffic corridors & waterlogging closures
    trafficCorridors.forEach((corridor) => {
      const color = CORRIDOR_COLORS[corridor.status] || '#64748b';
      const coords =
        corridor.coordinates?.map((p) => [p.lat, p.lng]) ||
        (corridor.center ? [[corridor.center.lat, corridor.center.lng]] : []);

      if (corridor.status === 'closed' && coords.length >= 1) {
        L.circle(coords[0], {
          radius: (corridor.radiusKm || 1.0) * 1000,
          color: '#dc2626',
          fillColor: '#ef4444',
          fillOpacity: 0.2,
          weight: 2,
          dashArray: '6,4',
        })
          .bindPopup(
            `<div style="font-size:12px;"><strong>${corridor.name}</strong><br/><span style="color:#b91c1c;font-weight:600;">Waterlogging / Road Closure</span><br/><span style="color:#b45309;">SIMULATED TRAFFIC DATA</span></div>`
          )
          .addTo(group);
      } else if (coords.length >= 2) {
        L.polyline(coords, {
          color,
          weight: 6,
          opacity: 0.35,
        })
          .bindPopup(
            `<div style="font-size:12px;"><strong>${corridor.name}</strong><br/>Status: ${corridor.status}<br/><span style="color:#b45309;">SIMULATED TRAFFIC DATA</span></div>`
          )
          .addTo(group);
      }
    });

    // Alternative route
    if (altRoute && altRoute.length >= 2) {
      L.polyline(altRoute, {
        color: '#475569',
        weight: 4,
        dashArray: '8,8',
        opacity: 0.85,
      })
        .bindPopup('Alternative Route (if primary corridor congested/closed)')
        .addTo(group);
    }

    // Primary selected route
    if (primaryRoute && primaryRoute.length >= 2) {
      L.polyline(primaryRoute, {
        color: '#1d6fa5',
        weight: 5,
        opacity: 0.95,
      })
        .bindPopup(
          `<div style="font-size:12px;"><strong>Selected Route</strong>${
            routeMeta?.etaMinutes ? `<br/>ETA: ${routeMeta.etaMinutes} min (${routeMeta.distanceKm} km)` : ''
          }${routeMeta?.isFallback ? '<br/><em>Haversine fallback</em>' : '<br/><em>OSRM driving geometry</em>'}</div>`
        )
        .addTo(group);
    }

    // Hospital markers
    hospitals.forEach((h) => {
      if (!h.coordinates) return;
      const color =
        h.readinessStatus === 'ready'
          ? '#059669'
          : h.readinessStatus === 'limited'
            ? '#d97706'
            : h.readinessStatus === 'unavailable'
              ? '#dc2626'
              : '#64748b';
      const icon = L.divIcon({
        className: 'mediroute-pin',
        html: pinHtml(color, 'H'),
        iconSize: [28, 28],
        iconAnchor: [14, 14],
      });
      const icuText =
        h.resources?.availableIcuBeds === null
          ? 'Unknown'
          : `${h.resources?.availableIcuBeds ?? 'Unknown'} / ${h.resources?.totalIcuBeds ?? '?'}`;
      L.marker([h.coordinates.lat, h.coordinates.lng], { icon })
        .bindPopup(
          `<div style="font-size:12px;line-height:1.4;">
            <strong>${h.name}</strong><br/>
            <span>${h.area || ''} • ICU: ${icuText}</span><br/>
            <span style="color:#b45309;font-weight:600;">SIMULATED HOSPITAL DATA</span>
          </div>`
        )
        .addTo(group);
    });

    // Ambulance markers
    ambulances.forEach((a) => {
      if (!a.location) return;
      const icon = L.divIcon({
        className: 'mediroute-pin',
        html: pinHtml('#0f213d', 'A'),
        iconSize: [28, 28],
        iconAnchor: [14, 14],
      });
      L.marker([a.location.lat, a.location.lng], { icon })
        .bindPopup(
          `<div style="font-size:12px;line-height:1.4;">
            <strong>${a.id || a.ambulanceId}</strong><br/>
            <span>${a.location.label || ''}</span><br/>
            <span>Status: ${a.status}</span>
          </div>`
        )
        .addTo(group);
    });

    // Emergency marker
    if (emergency?.location) {
      const icon = L.divIcon({
        className: 'mediroute-pin',
        html: pinHtml('#dc2626', '!'),
        iconSize: [30, 30],
        iconAnchor: [15, 15],
      });
      L.marker([emergency.location.lat, emergency.location.lng], { icon })
        .bindPopup(
          `<div style="font-size:12px;line-height:1.4;">
            <strong>${emergency.emergencyId}</strong><br/>
            <span>${emergency.emergencyType}</span><br/>
            <span>${emergency.location.address}</span>
          </div>`
        )
        .addTo(group);
    }

    setTimeout(() => map.invalidateSize(), 100);
  }, [hospitals, ambulances, emergency, primaryRoute, altRoute, trafficCorridors, routeMeta]);

  return (
    <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
      {routeMeta && (routeMeta.etaMinutes != null || routeMeta.distanceKm != null) && (
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-slate-50 px-4 py-2 text-xs">
          <div className="flex flex-wrap items-center gap-4">
            <span>
              <strong>ETA:</strong>{' '}
              <span className="font-semibold text-navy-950">
                {routeMeta.etaMinutes != null ? `${routeMeta.etaMinutes} min` : '—'}
              </span>
            </span>
            <span>
              <strong>Distance:</strong>{' '}
              <span className="font-semibold text-navy-950">
                {routeMeta.distanceKm != null ? `${routeMeta.distanceKm} km` : '—'}
              </span>
            </span>
            {routeMeta.trafficNote && (
              <span className="text-slate-600">{routeMeta.trafficNote}</span>
            )}
          </div>
          <span
            className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
              routeMeta.isFallback
                ? 'bg-amber-100 text-amber-800'
                : 'bg-sky-100 text-sky-800'
            }`}
          >
            {routeMeta.isFallback ? 'Fallback Estimate (Haversine)' : 'OSRM Route'}
          </span>
        </div>
      )}

      <div className={`relative z-0 w-full ${heightClass}`} ref={containerRef} />

      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 bg-slate-50 px-4 py-2 text-[11px] text-slate-600">
        <div className="flex flex-wrap items-center gap-3">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-emerald-600" /> Ready Hospital
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-amber-600" /> Limited
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-red-600" /> Unavailable / Emergency
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-navy-900" /> Ambulance
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-0.5 w-4 bg-health-600" /> Route
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-0.5 w-4 border-t-2 border-dashed border-slate-500" /> Alternative
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full border border-red-600 bg-red-500/30" /> Flood Closure
          </span>
        </div>
        <span className="font-semibold text-amber-700">
          Real Map: OpenStreetMap • Simulated: Hospitals &amp; Traffic
        </span>
      </div>
    </div>
  );
}
