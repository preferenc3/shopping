import React, { useEffect, useState } from 'react';
import {
  APIProvider,
  Map as GoogleMap,
  AdvancedMarker,
  Pin,
  InfoWindow,
  useMap,
  useMapsLibrary,
} from '@vis.gl/react-google-maps';
import type { LatLng, RouteStop, StoreBranch } from '../types';
import { getChainById } from '../data/chains.js';

interface RouteMapProps {
  center: LatLng;
  startLocation: LatLng;
  stops: RouteStop[];
  allOpenBranches: StoreBranch[];
  encodedPolyline?: string;
  onSelectStartLocation: (pos: LatLng) => void;
  routeError?: string | null;
  loadingRoute?: boolean;
  loadingLabel?: string;
  height?: string;
}

function PolylineOverlay({
  encodedPolyline,
  stops,
  startLocation,
  loadingRoute,
}: {
  encodedPolyline?: string;
  stops: RouteStop[];
  startLocation: LatLng;
  loadingRoute?: boolean;
}) {
  const map = useMap();
  const geometryLib = useMapsLibrary('geometry');

  useEffect(() => {
    if (!map) return;
    let polyline: google.maps.Polyline | null = null;

    if (encodedPolyline && geometryLib) {
      const path = geometryLib.encoding.decodePath(encodedPolyline);
      polyline = new google.maps.Polyline({
        path,
        map,
        strokeColor: '#059669',
        strokeOpacity: 0.92,
        strokeWeight: 5,
      });
      if (path.length > 1) {
        const bounds = new google.maps.LatLngBounds();
        for (const p of path) bounds.extend(p);
        map.fitBounds(bounds, 48);
      }
    } else if (stops.length > 0) {
      const path = [
        startLocation,
        ...stops.map((s) => s.branch.position),
        startLocation,
      ];
      const bounds = new google.maps.LatLngBounds();
      for (const p of path) bounds.extend(p);
      map.fitBounds(bounds, 48);
      if (!loadingRoute) {
        polyline = new google.maps.Polyline({
          path,
          map,
          strokeColor: '#059669',
          strokeOpacity: 0.65,
          strokeWeight: 3,
          icons: [
            {
              icon: { path: 'M 0,-1 0,1', strokeOpacity: 1, scale: 3 },
              offset: '0',
              repeat: '16px',
            },
          ],
        });
      }
    }

    return () => {
      polyline?.setMap(null);
    };
  }, [map, geometryLib, encodedPolyline, stops, startLocation, loadingRoute]);

  return null;
}

function MapPanController({ center }: { center: LatLng }) {
  const map = useMap();
  useEffect(() => {
    if (!map) return;
    map.panTo(center);
  }, [map, center.lat, center.lng]);
  return null;
}

export function RouteMap({
  center,
  startLocation,
  stops,
  allOpenBranches,
  encodedPolyline,
  onSelectStartLocation,
  routeError,
  loadingRoute,
  loadingLabel,
  height = '420px',
}: RouteMapProps) {
  const envApiKey = import.meta.env.VITE_GOOGLE_MAPS_API_KEY || '';
  const envMapId = import.meta.env.VITE_GOOGLE_MAPS_MAP_ID || 'DEMO_MAP_ID';
  const [runtimeConfig, setRuntimeConfig] = useState<{ apiKey: string; mapId: string } | null>(
    envApiKey ? { apiKey: envApiKey, mapId: envMapId } : null
  );
  const [loadingConfig, setLoadingConfig] = useState(!envApiKey);
  const [selected, setSelected] = useState<{ branch: StoreBranch; stopIdx?: number } | null>(null);
  const [authError, setAuthError] = useState<string | null>(null);

  useEffect(() => {
    (window as unknown as { gm_authFailure?: () => void }).gm_authFailure = () => {
      setAuthError('Google Maps authentication failed (gm_authFailure). Verify API key restrictions and quota.');
    };
  }, []);

  useEffect(() => {
    if (envApiKey) return;
    let cancelled = false;
    fetch('/api/maps-config')
      .then(async (resp) => {
        const data = await resp.json().catch(() => null);
        if (cancelled) return;
        setRuntimeConfig({
          apiKey: typeof data?.apiKey === 'string' ? data.apiKey : '',
          mapId: typeof data?.mapId === 'string' && data.mapId ? data.mapId : 'DEMO_MAP_ID',
        });
      })
      .catch(() => {
        if (!cancelled) setRuntimeConfig({ apiKey: '', mapId: 'DEMO_MAP_ID' });
      })
      .finally(() => {
        if (!cancelled) setLoadingConfig(false);
      });
    return () => {
      cancelled = true;
    };
  }, [envApiKey]);

  const apiKey = runtimeConfig?.apiKey || '';
  const mapId = runtimeConfig?.mapId || 'DEMO_MAP_ID';

  if (loadingConfig) {
    return (
      <div
        className="flex items-center justify-center rounded-2xl border border-slate-200 bg-slate-50 text-xs text-slate-500 dark:border-slate-700 dark:bg-slate-800/40"
        style={{ width: '100%', height }}
      >
        Se încarcă harta...
      </div>
    );
  }

  if (!apiKey || authError) {
    return (
      <div
        role="alert"
        className="rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-900 dark:border-amber-700 dark:bg-amber-950/60 dark:text-amber-100"
      >
        {authError ?? 'Google Maps API key is not configured (missing VITE_GOOGLE_MAPS_API_KEY).'}
      </div>
    );
  }

  const stopIds = new Set(stops.map((s) => s.branch.id));

  return (
    <div className="space-y-2">
      {routeError && (
        <div
          role="alert"
          className="rounded-lg border border-rose-300 bg-rose-50 px-3 py-2 text-xs text-rose-800 dark:border-rose-800 dark:bg-rose-950/60 dark:text-rose-200"
        >
          {routeError}
        </div>
      )}
      <div className="relative overflow-hidden rounded-2xl border border-slate-200 shadow-sm dark:border-slate-700" style={{ width: '100%', height }}>
        {loadingRoute && (
          <div className="pointer-events-none absolute left-3 top-3 z-10 rounded-lg bg-slate-900/85 px-2.5 py-1 text-[11px] font-medium text-white shadow-sm">
            {loadingLabel || 'Se calculează traseul pe șosea...'}
          </div>
        )}
        <APIProvider apiKey={apiKey} libraries={['geometry', 'marker']}>
          <GoogleMap
            defaultCenter={center}
            defaultZoom={13}
            mapId={mapId}
            internalUsageAttributionIds={['gmp_git_agentskills_v1']}
            gestureHandling="greedy"
            disableDefaultUI={false}
            streetViewControl={false}
            mapTypeControl={false}
            style={{ width: '100%', height: '100%' }}
            onClick={(ev) => {
              const latLng = ev.detail?.latLng;
              if (latLng) {
                onSelectStartLocation({ lat: latLng.lat, lng: latLng.lng });
              }
            }}
          >
            <MapPanController center={stops.length === 0 ? startLocation : center} />
            <PolylineOverlay
              encodedPolyline={encodedPolyline}
              stops={stops}
              startLocation={startLocation}
              loadingRoute={loadingRoute}
            />

            {/* Start / Home marker */}
            <AdvancedMarker position={startLocation} title="Start / Acasă">
              <Pin background="#0f172a" glyphColor="#fde047" borderColor="#059669" glyphText="H" />
            </AdvancedMarker>

            {/* Non-stop open stores (subtle pins) */}
            {allOpenBranches
              .filter((b) => !stopIds.has(b.id))
              .slice(0, 30)
              .map((branch) => {
                const chain = getChainById(branch.chainId);
                return (
                  <AdvancedMarker
                    key={branch.id}
                    position={branch.position}
                    title={branch.name}
                    onClick={() => setSelected({ branch })}
                  >
                    <Pin
                      background={chain.color}
                      glyphColor="#ffffff"
                      borderColor="#ffffff"
                      scale={0.72}
                    />
                  </AdvancedMarker>
                );
              })}

            {/* Route stop markers (numbered 1..N) */}
            {stops.map((stop, idx) => {
              const chain = getChainById(stop.branch.chainId);
              return (
                <AdvancedMarker
                  key={stop.branch.id}
                  position={stop.branch.position}
                  title={`${idx + 1}. ${stop.branch.name}`}
                  zIndex={100 + idx}
                  onClick={() => setSelected({ branch: stop.branch, stopIdx: idx })}
                >
                  <Pin
                    background={chain.color}
                    glyphColor="#ffffff"
                    borderColor="#0f172a"
                    glyphText={String(idx + 1)}
                    scale={1.15}
                  />
                </AdvancedMarker>
              );
            })}

            {selected && (
              <InfoWindow
                position={selected.branch.position}
                onCloseClick={() => setSelected(null)}
              >
                <div className="max-w-[230px] p-1 text-slate-900">
                  <div className="font-semibold text-sm">
                    {selected.stopIdx !== undefined ? `${selected.stopIdx + 1}. ` : ''}
                    {selected.branch.name}
                  </div>
                  <div className="mt-0.5 text-xs text-slate-600">{selected.branch.address}</div>
                  {selected.branch.weekdayDescriptions && selected.branch.weekdayDescriptions.length > 0 && (
                    <div className="mt-1.5 text-[11px] text-slate-500 border-t border-slate-200 pt-1">
                      {selected.branch.weekdayDescriptions[0]}
                    </div>
                  )}
                </div>
              </InfoWindow>
            )}
          </GoogleMap>
        </APIProvider>
      </div>
    </div>
  );
}
