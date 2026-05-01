import React, { useEffect, useRef } from 'react';
import { Image, StyleSheet, Text, View } from 'react-native';
import MapView, { Callout, Marker } from 'react-native-maps';
import { VoteData } from '../../services/api';
import { Restaurant } from '../../types/restaurant';
import { formatDistance } from '../../utils/format';

export interface MapProps {
  restaurants: Restaurant[];
  selectedId: string | null;
  onSelectRestaurant: (id: string) => void;
  votesMap?: Record<string, VoteData>;
}

/**
 * Returns a hex color on the red→yellow→green scale.
 *   ratio = 0   → red
 *   ratio = 0.5 → yellow
 *   ratio = 1   → green
 *   null (no votes) → neutral grey
 */
function sentimentColor(votes?: VoteData): string {
  if (!votes || (votes.likes === 0 && votes.dislikes === 0)) return '#9E9E9E';
  const total = votes.likes + votes.dislikes;
  const ratio = votes.likes / total;

  let r: number, g: number, b: number;
  if (ratio <= 0.5) {
    const t = ratio / 0.5;
    r = 244 + (255 - 244) * t;
    g = 67 + (193 - 67) * t;
    b = 54 + (7 - 54) * t;
  } else {
    const t = (ratio - 0.5) / 0.5;
    r = 255 + (76 - 255) * t;
    g = 193 + (175 - 193) * t;
    b = 7 + (80 - 7) * t;
  }

  const hex = (n: number) => Math.round(n).toString(16).padStart(2, '0');
  return `#${hex(r)}${hex(g)}${hex(b)}`;
}

export default function Map({ restaurants, selectedId, onSelectRestaurant, votesMap }: MapProps) {
  const mapRef = useRef<MapView>(null);

  useEffect(() => {
    if (!selectedId || !mapRef.current) return;
    const r = restaurants.find((r) => r.id === selectedId);
    if (!r) return;
    mapRef.current.animateToRegion(
      { latitude: r.lat, longitude: r.lng, latitudeDelta: 0.012, longitudeDelta: 0.012 },
      400,
    );
  }, [selectedId, restaurants]);

  const center = restaurants[0];

  return (
    <MapView
      ref={mapRef}
      style={StyleSheet.absoluteFill}
      showsUserLocation
      showsMyLocationButton
      initialRegion={{
        latitude: center?.lat ?? 39.4699,
        longitude: center?.lng ?? -0.3763,
        latitudeDelta: 0.06,
        longitudeDelta: 0.06,
      }}
    >
      {restaurants.map((r, i) => {
        const isSelected = selectedId === r.id;
        const distance = r.distanceM > 0 ? formatDistance(r.distanceM) : '';
        const size = isSelected ? 52 : 44;
        const ringColor = sentimentColor(votesMap?.[r.id]);
        return (
          <Marker
            key={r.id}
            coordinate={{ latitude: r.lat, longitude: r.lng }}
            onPress={() => onSelectRestaurant(r.id)}
          >
            <View style={styles.markerContainer}>
              <View
                style={[
                  styles.markerRing,
                  { width: size, height: size, borderRadius: size / 2, backgroundColor: ringColor },
                  isSelected && { shadowColor: ringColor, shadowOpacity: 0.6 },
                ]}
              >
                <Image
                  source={{ uri: r.photoUrl }}
                  style={{
                    width: size - 8,
                    height: size - 8,
                    borderRadius: (size - 8) / 2,
                    borderWidth: 2,
                    borderColor: 'rgba(255,255,255,0.9)',
                  }}
                  resizeMode="cover"
                />
              </View>
              <View style={[styles.ratingBadge, { backgroundColor: ringColor }]}>
                <Text style={styles.ratingBadgeText}>{r.rating.toFixed(1)}</Text>
              </View>
            </View>
            <Callout tooltip>
              <View style={styles.callout}>
                <Text style={styles.calloutName} numberOfLines={1}>
                  {i + 1}. {r.name}
                </Text>
                <View style={styles.calloutMeta}>
                  <Text style={styles.calloutRating}>★ {r.rating.toFixed(1)}</Text>
                  {distance ? (
                    <Text style={styles.calloutDistance}> · {distance}</Text>
                  ) : null}
                </View>
                {r.tagline ? (
                  <Text style={styles.calloutTagline} numberOfLines={1}>
                    {r.tagline}
                  </Text>
                ) : null}
              </View>
            </Callout>
          </Marker>
        );
      })}
    </MapView>
  );
}

const styles = StyleSheet.create({
  markerContainer: {
    alignItems: 'center',
  },
  ratingBadge: {
    position: 'absolute',
    bottom: -4,
    right: -6,
    borderRadius: 8,
    paddingHorizontal: 5,
    paddingVertical: 1,
    borderWidth: 1.5,
    borderColor: '#FFFFFF',
  },
  ratingBadgeText: {
    fontSize: 9,
    fontWeight: '800',
    color: '#FFFFFF',
  },
  markerRing: {
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.3,
    shadowRadius: 4,
    elevation: 5,
  },
  callout: {
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    padding: 10,
    minWidth: 160,
    maxWidth: 220,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.15,
    shadowRadius: 6,
    elevation: 4,
  },
  calloutName: {
    fontSize: 14,
    fontWeight: '700',
    color: '#1C1C1E',
    marginBottom: 2,
  },
  calloutMeta: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 2,
  },
  calloutRating: {
    fontSize: 12,
    fontWeight: '600',
    color: '#FFCC00',
  },
  calloutDistance: {
    fontSize: 12,
    color: '#636366',
  },
  calloutTagline: {
    fontSize: 11,
    color: '#8E8E93',
    fontStyle: 'italic',
  },
});
