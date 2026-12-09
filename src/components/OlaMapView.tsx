import React, { useEffect, useRef, useState } from 'react';
import * as maplibregl from 'maplibre-gl';
import maplibreWorkerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?url';
import 'maplibre-gl/dist/maplibre-gl.css';
import { useApp } from '../context/AppContext';
import type { RouteStop, Vehicle } from '../types/routesync';

maplibregl.setWorkerUrl(maplibreWorkerUrl);

export interface OlaMapViewProps {
  mode: 'overview' | 'fleet' | 'route-builder' | 'playback';
  vehicles?: Vehicle[];
  stops?: Array<Pick<RouteStop, 'id' | 'name'> & { lat?: number; lng?: number; designation?: string }>;
  selectedVehicleId?: string;
  onSelectVehicle?: (vehicleId: string) => void;
  routeCoordinates?: Array<[number, number]>;
  playbackMarker?: {
    lat: number;
    lng: number;
    label: string;
    progressPct: number;
  };
  heightClass?: string;
  showControls?: boolean;
  label?: string;
}

const DEFAULT_CORRIDOR: Array<[number, number]> = [
  [77.3261, 28.5708], // Sector 18 Metro
  [77.3342, 28.5642], // Botanical Garden
  [77.3422, 28.5450], // Mahamaya Flyover
  [77.4105, 28.5008], // Sector 142
  [77.4844, 28.4729], // Sharda University
];

export function OlaMapView({
  mode,
  vehicles = [],
  stops = [],
  selectedVehicleId,
  onSelectVehicle,
  routeCoordinates,
  playbackMarker,
  heightClass = 'h-72',
  showControls = false,
  label = 'Greater Noida & Noida Corridor',
}: OlaMapViewProps) {
  const { workspace, token, navigate } = useApp();
  const olaConfigured = Boolean(workspace?.olaMaps?.configured);

  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<maplibregl.Map | null>(null);
  const markersRef = useRef<maplibregl.Marker[]>([]);

  const [mapFailed, setMapFailed] = useState(false);
  const [mapReady, setMapReady] = useState(false);
  const [mapErrorStatus, setMapErrorStatus] = useState<string | null>(null);
  const [fallbackZoom, setFallbackZoom] = useState(1);

  const useLiveOlaTiles = olaConfigured && !mapFailed && Boolean(token);
  const activeRouteCoords =
    routeCoordinates && routeCoordinates.length >= 2 ? routeCoordinates : DEFAULT_CORRIDOR;

  // Initialize MapLibre GL with secure server-proxied Ola Maps vector style
  useEffect(() => {
    const container = containerRef.current;
    if (!useLiveOlaTiles || !container || !token) return;

    let disposed = false;
    let map: maplibregl.Map | null = null;
    setMapReady(false);
    setMapErrorStatus(null);

    const loadMap = async () => {
      try {
        const styleResponse = await fetch('/api/olamaps/style', {
          headers: { Authorization: `Bearer ${token}` },
        });
        if (!styleResponse.ok) {
          if (!disposed) {
            setMapErrorStatus(`HTTP ${styleResponse.status}`);
            setMapFailed(true);
          }
          return;
        }

        const style = await styleResponse.json();
        if (disposed) return;

        map = new maplibregl.Map({
          container,
          style,
          center: [77.402, 28.522],
          zoom: mode === 'overview' ? 10.7 : 11.2,
          attributionControl: false,
          transformRequest: (url: string) => {
            if (url.startsWith('/api/olamaps/') || url.includes('/api/olamaps/')) {
              return {
                url,
                headers: {
                  Authorization: `Bearer ${token}`,
                },
              };
            }
            return { url };
          },
        });

        map.on('load', () => {
          if (disposed || !map) return;
          setMapReady(true);

          if (!map.getSource('routesync-corridor')) {
            map.addSource('routesync-corridor', {
              type: 'geojson',
              data: {
                type: 'Feature',
                properties: {},
                geometry: {
                  type: 'LineString',
                  coordinates: activeRouteCoords,
                },
              },
            });

            map.addLayer({
              id: 'routesync-corridor-casing',
              type: 'line',
              source: 'routesync-corridor',
              layout: { 'line-cap': 'round', 'line-join': 'round' },
              paint: {
                'line-color': '#171A19',
                'line-width': 6,
              },
            });

            map.addLayer({
              id: 'routesync-corridor-lime',
              type: 'line',
              source: 'routesync-corridor',
              layout: { 'line-cap': 'round', 'line-join': 'round' },
              paint: {
                'line-color': '#D4F36A',
                'line-width': 3,
              },
            });
          }
        });

        map.on('error', (event) => {
          if (!disposed) {
            const statusMatch = event.error.message.match(/\b([45]\d\d)\b/);
            setMapErrorStatus(statusMatch ? `HTTP ${statusMatch[1]}` : 'network or tile error');
            setMapFailed(true);
          }
        });

        mapRef.current = map;
      } catch {
        if (!disposed) {
          setMapErrorStatus('network or invalid style response');
          setMapFailed(true);
        }
      }
    };

    void loadMap();

    return () => {
      disposed = true;
      markersRef.current.forEach((m) => m.remove());
      markersRef.current = [];
      map?.remove();
      mapRef.current = null;
    };
  }, [useLiveOlaTiles, token, mode]);

  // Update GeoJSON route polyline dynamically when routeCoordinates change
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReady) return;
    const src = map.getSource('routesync-corridor') as maplibregl.GeoJSONSource | undefined;
    if (src) {
      src.setData({
        type: 'Feature',
        properties: {},
        geometry: {
          type: 'LineString',
          coordinates: activeRouteCoords,
        },
      });
    }
  }, [activeRouteCoords, mapReady]);

  // Sync HTML markers for stops, vehicles, and playback bus
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReady) return;

    markersRef.current.forEach((m) => m.remove());
    markersRef.current = [];

    // Stop markers
    for (const st of stops) {
      if (typeof st.lat !== 'number' || typeof st.lng !== 'number') continue;
      const el = document.createElement('div');
      el.className = 'flex items-center gap-1.5 pointer-events-auto';
      const dot = document.createElement('span');
      dot.style.width = '11px';
      dot.style.height = '11px';
      dot.style.borderRadius = '9999px';
      dot.style.background = st.designation === 'Drop-off' ? '#171A19' : '#FFFFFF';
      dot.style.border = '2.5px solid #171A19';
      dot.style.display = 'inline-block';
      const tag = document.createElement('span');
      tag.textContent = st.name;
      tag.style.fontSize = '10px';
      tag.style.fontWeight = '600';
      tag.style.padding = '2px 6px';
      tag.style.borderRadius = '4px';
      tag.style.background = 'rgba(255,255,255,0.94)';
      tag.style.color = '#171A19';
      tag.style.border = '1px solid #E4E5DE';
      el.appendChild(dot);
      el.appendChild(tag);

      const m = new maplibregl.Marker({ element: el, anchor: 'left' })
        .setLngLat([st.lng, st.lat])
        .addTo(map);
      markersRef.current.push(m);
    }

    // Vehicle markers
    for (const v of vehicles) {
      if (typeof v.lat !== 'number' || typeof v.lng !== 'number') continue;
      const isSel = selectedVehicleId === v.id;
      const el = document.createElement('button');
      el.type = 'button';
      el.style.cursor = 'pointer';
      el.style.display = 'flex';
      el.style.flexDirection = 'column';
      el.style.alignItems = 'center';
      el.style.gap = '2px';
      el.style.background = 'transparent';
      el.style.border = 'none';

      const pill = document.createElement('span');
      pill.textContent = v.registration;
      pill.style.fontSize = '10px';
      pill.style.fontWeight = '700';
      pill.style.padding = '2px 7px';
      pill.style.borderRadius = '6px';
      pill.style.whiteSpace = 'nowrap';
      pill.style.background = isSel ? '#171A19' : v.status === 'Delayed' ? '#FFEDEA' : '#FFFFFF';
      pill.style.color = isSel ? '#D4F36A' : v.status === 'Delayed' ? '#852317' : '#171A19';
      pill.style.border = isSel ? '1px solid #171A19' : '1px solid #E4E5DE';

      const pin = document.createElement('span');
      pin.style.width = isSel ? '16px' : '12px';
      pin.style.height = isSel ? '16px' : '12px';
      pin.style.borderRadius = '9999px';
      pin.style.border = '2.5px solid #171A19';
      pin.style.background =
        v.status === 'On Route' ? '#D4F36A' : v.status === 'Delayed' ? '#E76B58' : '#777F78';

      el.appendChild(pill);
      el.appendChild(pin);
      el.addEventListener('click', () => {
        if (onSelectVehicle) onSelectVehicle(v.id);
        else if (mode === 'overview') navigate('/live-fleet');
      });

      const m = new maplibregl.Marker({ element: el, anchor: 'bottom' })
        .setLngLat([v.lng, v.lat])
        .addTo(map);
      markersRef.current.push(m);
    }

    // Playback marker
    if (playbackMarker) {
      const el = document.createElement('div');
      el.style.display = 'flex';
      el.style.flexDirection = 'column';
      el.style.alignItems = 'center';
      el.style.gap = '3px';
      const badge = document.createElement('span');
      badge.textContent = playbackMarker.label;
      badge.style.background = '#171A19';
      badge.style.color = '#D4F36A';
      badge.style.fontSize = '10px';
      badge.style.fontWeight = '700';
      badge.style.padding = '2px 8px';
      badge.style.borderRadius = '6px';
      const dot = document.createElement('span');
      dot.style.width = '16px';
      dot.style.height = '16px';
      dot.style.borderRadius = '9999px';
      dot.style.background = '#D4F36A';
      dot.style.border = '3px solid #171A19';
      el.appendChild(badge);
      el.appendChild(dot);
      const m = new maplibregl.Marker({ element: el, anchor: 'bottom' })
        .setLngLat([playbackMarker.lng, playbackMarker.lat])
        .addTo(map);
      markersRef.current.push(m);
    }
  }, [vehicles, stops, selectedVehicleId, playbackMarker, mapReady, mode, navigate, onSelectVehicle]);

  const handleZoomIn = () => {
    if (mapRef.current && useLiveOlaTiles) {
      mapRef.current.zoomIn({ duration: 200 });
    } else {
      setFallbackZoom((z) => Math.min(1.5, Number((z + 0.15).toFixed(2))));
    }
  };

  const handleZoomOut = () => {
    if (mapRef.current && useLiveOlaTiles) {
      mapRef.current.zoomOut({ duration: 200 });
    } else {
      setFallbackZoom((z) => Math.max(0.85, Number((z - 0.15).toFixed(2))));
    }
  };

  const handleRecenter = () => {
    if (mapRef.current && useLiveOlaTiles) {
      mapRef.current.flyTo({ center: [77.402, 28.522], zoom: mode === 'overview' ? 10.7 : 11.2 });
    } else {
      setFallbackZoom(1);
    }
  };

  return (
    <div className={`relative w-full ${heightClass} bg-warm-ivory overflow-hidden`}>
      {useLiveOlaTiles ? (
        <div ref={containerRef} className="w-full h-full" aria-label="Ola Maps live vector map" />
      ) : (
        <CorridorFallbackSvg
          mode={mode}
          vehicles={vehicles}
          stops={stops}
          selectedVehicleId={selectedVehicleId}
          onSelectVehicle={(id) => {
            if (onSelectVehicle) onSelectVehicle(id);
            else if (mode === 'overview') navigate('/live-fleet');
          }}
          playbackMarker={playbackMarker}
          zoom={fallbackZoom}
        />
      )}

      {/* Top-Left Map Provider & Corridor Badge */}
      <div className="absolute top-3 left-3 z-10 flex flex-wrap items-center gap-2 pointer-events-none">
        <div className="px-3 py-1.5 rounded-md bg-pure-white/95 border border-border-grey font-label text-label-sm text-graphite flex items-center gap-2">
          <span
            className="w-2 h-2 rounded-full bg-electric-lime border border-graphite"
            aria-hidden="true"
          />
          <span>{label}</span>
          <span className="text-sage-text font-normal">
            · {useLiveOlaTiles ? 'Ola Maps Live' : 'Ola Maps Corridor View'}
          </span>
        </div>
      </div>

      {mapFailed && olaConfigured && (
        <div
          role="status"
          className="absolute bottom-3 left-3 z-10 max-w-[calc(100%-1.5rem)] rounded-md border border-border-grey bg-pure-white/95 px-3 py-2 font-label text-label-sm text-graphite"
        >
          Ola Maps failed to load ({mapErrorStatus || 'unknown error'}). Showing corridor view.
        </div>
      )}

      {/* Top-Right Zoom Controls */}
      {showControls && (
        <div className="absolute top-3 right-3 z-10 flex flex-col gap-1">
          <button
            type="button"
            onClick={handleZoomIn}
            aria-label="Zoom in"
            className="w-9 h-9 rounded-md bg-pure-white border border-border-grey flex items-center justify-center text-graphite hover:bg-light-sage cursor-pointer"
          >
            <span className="material-symbols-outlined text-lg" aria-hidden="true">
              add
            </span>
          </button>
          <button
            type="button"
            onClick={handleZoomOut}
            aria-label="Zoom out"
            className="w-9 h-9 rounded-md bg-pure-white border border-border-grey flex items-center justify-center text-graphite hover:bg-light-sage cursor-pointer"
          >
            <span className="material-symbols-outlined text-lg" aria-hidden="true">
              remove
            </span>
          </button>
          <button
            type="button"
            onClick={handleRecenter}
            aria-label="Recenter map"
            className="w-9 h-9 rounded-md bg-pure-white border border-border-grey flex items-center justify-center text-graphite hover:bg-light-sage cursor-pointer"
          >
            <span className="material-symbols-outlined text-lg" aria-hidden="true">
              center_focus_strong
            </span>
          </button>
        </div>
      )}
    </div>
  );
}

function CorridorFallbackSvg({
  mode,
  vehicles,
  stops,
  selectedVehicleId,
  onSelectVehicle,
  playbackMarker,
  zoom,
}: {
  mode: OlaMapViewProps['mode'];
  vehicles: Vehicle[];
  stops: NonNullable<OlaMapViewProps['stops']>;
  selectedVehicleId?: string;
  onSelectVehicle: (id: string) => void;
  playbackMarker?: OlaMapViewProps['playbackMarker'];
  zoom: number;
}) {
  const ratio = playbackMarker ? Math.max(0, Math.min(1, playbackMarker.progressPct / 100)) : 0.42;
  const playX = Math.round(70 + ratio * (720 - 70));
  const playY = Math.round(408 - ratio * (408 - 120));

  return (
    <svg
      viewBox="0 0 820 520"
      className="w-full h-full block transition-transform duration-200 origin-center"
      style={{ transform: `scale(${zoom})` }}
      role="img"
      aria-label="Corridor transit map"
    >
      <rect width="820" height="520" fill="#F5F3EB" />
      <g stroke="#E4E5DE" strokeWidth="1.5">
        <line x1="0" y1="100" x2="820" y2="100" />
        <line x1="0" y1="220" x2="820" y2="220" />
        <line x1="0" y1="340" x2="820" y2="340" />
        <line x1="0" y1="440" x2="820" y2="440" />
        <line x1="140" y1="0" x2="140" y2="520" />
        <line x1="300" y1="0" x2="300" y2="520" />
        <line x1="480" y1="0" x2="480" y2="520" />
        <line x1="660" y1="0" x2="660" y2="520" />
      </g>

      <path
        d="M 40 420 L 220 350 L 420 240 L 720 120"
        fill="none"
        stroke="#E7EAE2"
        strokeWidth="14"
        strokeLinecap="round"
      />
      <path
        d="M 70 408 L 220 350 L 380 262 L 560 185 L 720 120"
        fill="none"
        stroke="#171A19"
        strokeWidth="3.5"
        strokeLinecap="round"
      />
      <path
        d={mode === 'playback' ? `M 70 408 L ${playX} ${playY}` : 'M 70 408 L 220 350 L 380 262'}
        fill="none"
        stroke="#D4F36A"
        strokeWidth="5"
        strokeLinecap="round"
      />

      {stops.length > 0 ? (
        stops.map((st, idx) => {
          const coords = [
            [70, 408],
            [220, 350],
            [450, 230],
            [720, 120],
          ][idx] || [560, 185];
          const isLast = idx === stops.length - 1;
          return (
            <g key={st.id}>
              <circle
                cx={coords[0]}
                cy={coords[1]}
                r={isLast ? 8 : 6.5}
                fill={isLast ? '#171A19' : '#FFFFFF'}
                stroke="#171A19"
                strokeWidth="2.5"
              />
              <text
                x={coords[0] - 26}
                y={coords[1] + (isLast ? -16 : 24)}
                fill="#171A19"
                fontFamily="DM Sans, sans-serif"
                fontSize="11.5"
                fontWeight="600"
              >
                {st.name}
              </text>
            </g>
          );
        })
      ) : (
        <>
          <circle cx="70" cy="408" r="7" fill="#FFFFFF" stroke="#171A19" strokeWidth="2.5" />
          <text x="54" y="432" fill="#171A19" fontFamily="DM Sans, sans-serif" fontSize="12" fontWeight="600">
            Sector 18 (Origin)
          </text>
          <circle cx="220" cy="350" r="7" fill="#FFFFFF" stroke="#171A19" strokeWidth="2.5" />
          <text x="172" y="376" fill="#58605A" fontFamily="DM Sans, sans-serif" fontSize="11" fontWeight="600">
            Botanical Garden
          </text>
          <circle cx="560" cy="185" r="7" fill="#FFFFFF" stroke="#171A19" strokeWidth="2.5" />
          <text x="515" y="210" fill="#58605A" fontFamily="DM Sans, sans-serif" fontSize="11" fontWeight="600">
            Okhla Bird Sanctuary
          </text>
          <circle cx="720" cy="120" r="9" fill="#171A19" />
          <text x="642" y="100" fill="#171A19" fontFamily="Sora, sans-serif" fontSize="12" fontWeight="700">
            Sharda University
          </text>
        </>
      )}

      {vehicles.map((v) => {
        const isSel = selectedVehicleId === v.id;
        const dotColor =
          v.status === 'On Route' ? '#D4F36A' : v.status === 'Delayed' ? '#E76B58' : '#777F78';
        return (
          <g
            key={v.id}
            className="cursor-pointer"
            transform={`translate(${v.mapX || 380}, ${v.mapY || 262})`}
            onClick={() => onSelectVehicle(v.id)}
          >
            {isSel && <circle cx="0" cy="0" r="22" fill="#D4F36A" fillOpacity="0.35" />}
            <circle
              cx="0"
              cy="0"
              r={isSel ? 12 : 9}
              fill={dotColor}
              stroke="#171A19"
              strokeWidth={isSel ? 3 : 2}
            />
            <rect
              x="-54"
              y="-42"
              width="108"
              height="22"
              rx="6"
              fill={isSel ? '#171A19' : v.status === 'Delayed' ? '#FFEDEA' : '#FFFFFF'}
              stroke={v.status === 'Delayed' && !isSel ? '#E76B58' : '#E4E5DE'}
              strokeWidth={isSel ? 0 : 1}
            />
            <text
              x="0"
              y="-27"
              textAnchor="middle"
              fill={isSel ? '#D4F36A' : v.status === 'Delayed' ? '#852317' : '#171A19'}
              fontFamily="Sora, sans-serif"
              fontSize="10"
              fontWeight="600"
            >
              {v.registration}
            </text>
          </g>
        );
      })}

      {mode === 'playback' && playbackMarker && (
        <g transform={`translate(${playX}, ${playY})`}>
          <circle cx="0" cy="0" r="20" fill="#D4F36A" fillOpacity="0.4" />
          <circle cx="0" cy="0" r="10" fill="#D4F36A" stroke="#171A19" strokeWidth="2.5" />
          <rect x="-54" y="-40" width="108" height="22" rx="6" fill="#171A19" />
          <text
            x="0"
            y="-25"
            textAnchor="middle"
            fill="#D4F36A"
            fontFamily="Sora, sans-serif"
            fontSize="10"
            fontWeight="600"
          >
            {playbackMarker.label}
          </text>
        </g>
      )}
    </svg>
  );
}
