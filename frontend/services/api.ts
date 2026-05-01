import { Restaurant } from '../types/restaurant';

// Change to your machine's local IP when testing on a physical device
// e.g. "http://192.168.1.42:8000"
const BASE_URL = process.env.EXPO_PUBLIC_BACKEND_URL ?? 'http://localhost:8000';

// Valencia city centre — fallback when geolocation is unavailable or denied
const VALENCIA_LAT = 39.4699;
const VALENCIA_LNG = -0.3763;

function getLocation(): Promise<{ lat: number; lng: number }> {
  return new Promise((resolve) => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      resolve({ lat: VALENCIA_LAT, lng: VALENCIA_LNG });
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => resolve({ lat: pos.coords.latitude, lng: pos.coords.longitude }),
      ()    => resolve({ lat: VALENCIA_LAT, lng: VALENCIA_LNG }),
      { timeout: 5000, maximumAge: 60_000 }
    );
  });
}

// Coerce raw backend JSON → typed Restaurant.
// The LLM can return floats for integers, strings for numbers, nulls, etc.
function sanitize(raw: Record<string, unknown>): Restaurant {
  const id = String(raw.id ?? raw.place_id ?? '');
  const clamp = (n: number, lo: number, hi: number) =>
    Math.max(lo, Math.min(hi, n));
  const photoUrl =
    String(
      raw.photoUrl ??
      raw.photo_url ??
      raw.imageUrl ??
      raw.image_url ??
      ''
    ) || `https://picsum.photos/seed/${id}/800/600`;

  return {
    id,
    name:               String(raw.name ?? ''),
    priceLevel:         clamp(Math.round(Number(raw.priceLevel ?? 2)), 1, 3) as 1 | 2 | 3,
    rating:             Math.round(Number(raw.rating ?? 0) * 10) / 10,
    reviewsCount:       Math.round(Number(raw.reviewsCount ?? 0)),
    address:            String(raw.address ?? ''),
    phone:              String(raw.phone ?? ''),
    photoUrl,
    tagline:            String(raw.tagline ?? ''),
    why:                String(raw.why ?? ''),
    tags:               Array.isArray(raw.tags) ? (raw.tags as unknown[]).map(String) : [],
    lat:                Number(raw.lat ?? VALENCIA_LAT),
    lng:                Number(raw.lng ?? VALENCIA_LNG),
    distanceM:          Math.round(Number(raw.distanceM ?? raw.distance_m ?? 0)),
    bestReviewQuote:    String(raw.bestReviewQuote ?? raw.best_review_quote ?? ''),
    reviewQualityScore: Math.round(Number(raw.reviewQualityScore ?? raw.review_quality_score ?? 0.5) * 100) / 100,
  };
}

// ── Voting ──────────────────────────────────────────────────────────────────

export interface VoteData {
  likes: number;
  dislikes: number;
  userVote: number; // 1 = liked, -1 = disliked, 0 = no vote
}

export async function castVote(
  restaurantId: string,
  vote: 1 | -1,
): Promise<{ status: string; vote: number }> {
  const res = await fetch(`${BASE_URL}/vote`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ restaurant_id: restaurantId, vote }),
  });
  if (!res.ok) throw new Error(`Vote failed: ${res.status}`);
  return res.json();
}

export async function getVotesBatch(
  ids: string[],
): Promise<Record<string, VoteData>> {
  if (ids.length === 0) return {};
  const res = await fetch(`${BASE_URL}/votes/batch`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ ids }),
  });
  if (!res.ok) return {};
  const data = await res.json();
  return data.votes ?? {};
}

// ── Recommend ───────────────────────────────────────────────────────────────

interface RecommendInput {
  category: string;
  mood: string;
  priceLevel: 1 | 2 | 3;
}

export async function recommendRestaurants(
  input: RecommendInput
): Promise<{ top: Restaurant[] }> {
  const { category, mood, priceLevel } = input;
  const { lat, lng } = await getLocation();

  const res = await fetch(`${BASE_URL}/recommend`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ category, mood, priceLevel, lat, lng }),
  });

  if (!res.ok) {
    const detail = await res.text();
    throw new Error(`Backend error ${res.status}: ${detail}`);
  }

  const data = await res.json();
  const top: Restaurant[] = (data.top ?? []).map(
    (r: Record<string, unknown>) => sanitize(r)
  );
  return { top };
}
