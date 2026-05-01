/**
 * Map.web.tsx — Leaflet-based map for Expo Web (Metro bundler).
 *
 * Markers show restaurant photos as circular thumbnails with a
 * color-coded border ring: red (disliked) → yellow (neutral) → green (liked).
 */
import L from 'leaflet';
import React, { useEffect, useMemo, useState } from 'react';
import { CircleMarker, MapContainer, Marker, Popup, TileLayer, useMap } from 'react-leaflet';
import { StyleSheet, View } from 'react-native';
import { VoteData } from '../../services/api';
import { Restaurant } from '../../types/restaurant';
import { formatDistance } from '../../utils/format';

export interface MapProps {
  restaurants: Restaurant[];
  selectedId: string | null;
  onSelectRestaurant: (id: string) => void;
  votesMap?: Record<string, VoteData>;
}

// ─── Sentiment color ────────────────────────────────────────────────────────

/**
 * Returns a CSS color on the red→yellow→green scale.
 *   ratio = 0   → red    (#F44336)
 *   ratio = 0.5 → yellow (#FFC107)
 *   ratio = 1   → green  (#4CAF50)
 *   null (no votes) → neutral grey (#9E9E9E)
 */
function sentimentColor(votes?: VoteData): string {
  if (!votes || (votes.likes === 0 && votes.dislikes === 0)) return '#9E9E9E';
  const total = votes.likes + votes.dislikes;
  const ratio = votes.likes / total; // 0..1

  // Interpolate R, G, B
  let r: number, g: number, b: number;
  if (ratio <= 0.5) {
    // red → yellow
    const t = ratio / 0.5;
    r = 244 + (255 - 244) * t;
    g = 67 + (193 - 67) * t;
    b = 54 + (7 - 54) * t;
  } else {
    // yellow → green
    const t = (ratio - 0.5) / 0.5;
    r = 255 + (76 - 255) * t;
    g = 193 + (175 - 193) * t;
    b = 7 + (80 - 7) * t;
  }

  return `rgb(${Math.round(r)},${Math.round(g)},${Math.round(b)})`;
}

// ─── Photo marker icon ─────────────────────────────────────────────────────

function createPhotoIcon(photoUrl: string, selected: boolean, color: string, rating?: number): L.DivIcon {
  const size = selected ? 56 : 44;
  const ringWidth = 4;
  const imgSize = size - ringWidth * 2;
  const shadow = selected
    ? `0 2px 10px ${color}88`
    : `0 2px 6px rgba(0,0,0,0.3)`;
  const ratingBadge = rating != null
    ? `<div style="
        position:absolute;bottom:-4px;right:-6px;
        background:${color};border-radius:8px;
        padding:1px 5px;border:1.5px solid white;
        font-size:9px;font-weight:800;color:white;
        line-height:14px;
      ">${rating.toFixed(1)}</div>`
    : '';
  return L.divIcon({
    className: '',
    iconSize: [size + 12, size + 8],
    iconAnchor: [(size + 12) / 2, (size + 8) / 2],
    popupAnchor: [0, -(size / 2 + 4)],
    html: `<div style="
      position:relative;width:${size}px;height:${size}px;border-radius:50%;
      background:${color};
      display:flex;align-items:center;justify-content:center;
      box-shadow:${shadow};
      transition:all 0.2s ease;
    ">
      <div style="
        width:${imgSize}px;height:${imgSize}px;border-radius:50%;
        background-image:url('${photoUrl}');background-size:cover;background-position:center;
        border:2px solid rgba(255,255,255,0.9);
      "></div>
      ${ratingBadge}
    </div>`,
  });
}

// ─── User location hook ─────────────────────────────────────────────────────

function useUserLocation(): [number, number] | null {
  const [pos, setPos] = useState<[number, number] | null>(null);

  useEffect(() => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) return;
    const watchId = navigator.geolocation.watchPosition(
      (p) => setPos([p.coords.latitude, p.coords.longitude]),
      () => {},
      { enableHighAccuracy: true, maximumAge: 30_000 },
    );
    return () => navigator.geolocation.clearWatch(watchId);
  }, []);

  return pos;
}

// ─── Map camera controller ───────────────────────────────────────────────────

function MapController({
  restaurants,
  selectedId,
}: {
  restaurants: Restaurant[];
  selectedId: string | null;
}) {
  const map = useMap();

  useEffect(() => {
    if (!selectedId) return;
    const r = restaurants.find((r) => r.id === selectedId);
    if (!r) return;
    map.setView([r.lat, r.lng], 15, { animate: true });
  }, [selectedId, restaurants, map]);

  return null;
}

// ─── Component ───────────────────────────────────────────────────────────────

export default function Map({ restaurants, selectedId, onSelectRestaurant, votesMap }: MapProps) {
  const userLocation = useUserLocation();

  // Inject Leaflet CSS from CDN once
  useEffect(() => {
    const CSS_ID = 'leaflet-cdn-css';
    if (document.getElementById(CSS_ID)) return;
    const link = document.createElement('link');
    link.id = CSS_ID;
    link.rel = 'stylesheet';
    link.href = 'https://unpkg.com/leaflet@1.9.4/dist/leaflet.css';
    document.head.appendChild(link);
  }, []);

  const icons = useMemo(
    () =>
      restaurants.map((r) => {
        const color = sentimentColor(votesMap?.[r.id]);
        return createPhotoIcon(r.photoUrl, selectedId === r.id, color, r.rating);
      }),
    [restaurants, selectedId, votesMap],
  );

  const center = restaurants[0];

  return (
    <View style={styles.container}>
      <MapContainer
        center={[center?.lat ?? 39.4699, center?.lng ?? -0.3763]}
        zoom={13}
        // @ts-ignore
        style={{ width: '100%', height: '100%' }}
        zoomControl
      >
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
        />
        <MapController restaurants={restaurants} selectedId={selectedId} />

        {userLocation && (
          <CircleMarker
            center={userLocation}
            radius={8}
            pathOptions={{
              color: '#FFFFFF',
              weight: 3,
              fillColor: '#4A90D9',
              fillOpacity: 1,
            }}
          />
        )}

        {restaurants.map((r, i) => {
          const distance = r.distanceM > 0 ? formatDistance(r.distanceM) : '';
          const votes = votesMap?.[r.id];
          const voteLabel = votes
            ? `👍 ${votes.likes}  👎 ${votes.dislikes}`
            : '';
          return (
            <Marker
              key={r.id}
              position={[r.lat, r.lng]}
              icon={icons[i]}
              eventHandlers={{ click: () => onSelectRestaurant(r.id) }}
            >
              <Popup>
                <strong>
                  {i + 1}. {r.name}
                </strong>
                <br />
                <span style={{ color: '#FFCC00' }}>★</span> {r.rating.toFixed(1)}
                {distance ? ` · ${distance}` : ''}
                {voteLabel ? (
                  <>
                    <br />
                    <span style={{ fontSize: '12px' }}>{voteLabel}</span>
                  </>
                ) : null}
                <br />
                <em style={{ color: '#636366', fontSize: '12px' }}>{r.tagline}</em>
              </Popup>
            </Marker>
          );
        })}
      </MapContainer>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    ...StyleSheet.absoluteFillObject,
  },
});
