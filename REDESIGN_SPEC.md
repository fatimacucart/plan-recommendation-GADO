# Plan Recommendation — Redesign Specification & Implementation Plan

> **Date**: 2026-02-26
> **Branch base**: `cambiosfrontend`
> **Stack**: Expo (React Native + Web) · FastAPI · Google Gemini · Google Places / TripAdvisor / Yelp APIs

---

## A. High-Level Architecture — Agent Flow for the Recommendation System

### Current Pipeline (7 steps, 3 LLM calls)

```
User Input (category, mood, price, lat/lng)
        │
        ▼
┌─────────────────────────────────────────┐
│  Step A — search_places (Google/mock)   │  Python · ~12 candidates
└──────────────────┬──────────────────────┘
                   ▼
┌─────────────────────────────────────────┐
│  Step B — _pre_filter (deterministic)   │  Python · rating ≥ 3.5, price ±1 → ~8
└──────────────────┬──────────────────────┘
                   ▼
          ┌────────┴────────┐
          ▼                 ▼
  Step C: fetch_reviews   Step D: mood_agent (LLM)
  (Google/TA/Yelp async)  mood → prefs + vibe_keywords
          │                 │
          └────────┬────────┘
                   ▼
┌─────────────────────────────────────────┐
│  Step E — signal_agent (LLM, batch)     │  Reviews → sentiment, atmosphere,
│                                         │  service, value, red_flags
└──────────────────┬──────────────────────┘
                   ▼
┌─────────────────────────────────────────┐
│  Step F — _score_and_rank (Python)      │  Formula-based → Top 5
└──────────────────┬──────────────────────┘
                   ▼
┌─────────────────────────────────────────┐
│  Step G — enrich_agent (LLM, batch)     │  Top 5 → taglines, "why", tags
└──────────────────┬──────────────────────┘
                   ▼
             Response JSON
```

### Proposed Pipeline (9 steps, 3 LLM calls — restructured)

**Key changes:**
1. **Agent A (Review Quality Filter)** replaces raw review pass-through: scores each review by quality/depth/informativeness before signals extraction.
2. **Agent B (Contextual Recommender)** merges quality scores + distance + mood + budget into a unified ranking.
3. **Distance injection** at Step B — compute haversine distance from user, carry it through the entire pipeline, use it in ranking.
4. **Step G enrichment** now includes `distance_m`, `best_review_quote`, and `preview_image_url` for map pins.

```
User Input (category, mood, priceLevel, lat, lng)
        │
        ▼
┌──────────────────────────────────────────────────┐
│  Step A — search_places                          │  Python · ~12 candidates
│  NEW: compute haversine distance per candidate   │
└───────────────────┬──────────────────────────────┘
                    ▼
┌──────────────────────────────────────────────────┐
│  Step B — _pre_filter (deterministic)            │  Python · rating ≥ 3.5
│  NEW: drop candidates > MAX_DISTANCE_KM (5 km)  │  price ±1 → ~8
│  NEW: sort by distance as tiebreaker             │
└───────────────────┬──────────────────────────────┘
                    ▼
           ┌────────┴────────┐
           ▼                 ▼
   Step C: fetch_reviews    Step D: mood_agent (LLM)
   (all 3 sources, async)   mood → prefs + vibe_keywords
           │                 │
           └────────┬────────┘
                    ▼
┌──────────────────────────────────────────────────┐
│  Step E — AGENT A: review_quality_agent (LLM)    │
│  NEW agent. Scores each review 0-1 by:           │
│    • specificity (names dishes, details)          │
│    • depth (>50 words, multi-aspect)              │
│    • informativeness (actionable for reader)      │
│    • recency bias (newer reviews weighted more)   │
│  Filters out low-quality reviews (<0.3)           │
│  Outputs: per-restaurant quality_score +          │
│           best_quote (most informative snippet)   │
└───────────────────┬──────────────────────────────┘
                    ▼
┌──────────────────────────────────────────────────┐
│  Step E2 — signal_agent (LLM, batch)             │
│  Same as current but receives only high-quality  │
│  reviews → better sentiment/atmosphere signals   │
└───────────────────┬──────────────────────────────┘
                    ▼
┌──────────────────────────────────────────────────┐
│  Step F — AGENT B: contextual_rank (Python)      │
│  NEW formula integrating:                        │
│    final = base + quality + distance_bonus        │
│            + mood_match + budget_fit - penalties  │
│  Where:                                          │
│    distance_bonus = max(0, 1 - d_km/5) × 2      │
│    quality = review_quality_score × 3            │
│    budget_fit = 1.0 if price matches else 0      │
└───────────────────┬──────────────────────────────┘
                    ▼
┌──────────────────────────────────────────────────┐
│  Step G — enrich_agent (LLM, batch)              │
│  NEW fields added:                               │
│    • distance_m (meters from user)               │
│    • best_review_quote (from Agent A)            │
│    • preview_image_url (Google photo or fallback)│
│    • web_url (Google Maps link)                  │
└───────────────────┬──────────────────────────────┘
                    ▼
              Response JSON
```

### Why this design?

| Concern | Solution |
|---------|----------|
| Review quality matters more than quantity | Agent A scores reviews by specificity/depth, not just star rating |
| Distance should influence ranking | Haversine computed at Step A, used in ranking formula |
| LLM token budget | Agent A filters out shallow reviews before Step E2 → fewer tokens |
| Deterministic reproducibility | Ranking formula (Step F) remains pure Python |
| Latency | Steps C + D still run in parallel; Agent A + E2 can be merged into 1 LLM call |

---

## B. Map UI Layout — Mockup Description & Interactions

### Current State

- Full-screen map with numbered pins (1-5)
- Bottom sheet with restaurant cards
- Tap pin → highlight card in sheet
- Separate "results list" screen

### Proposed Redesign

```
┌──────────────────────────────────────────────────┐
│  ◄ Back            🍕 Pizza · Casual · €€        │  ← Filter pills (read-only)
├──────────────────────────────────────────────────┤
│                                                  │
│           ┌──────┐                               │
│           │ 📍YOU│  (blue pulsing dot)            │
│           └──────┘                               │
│                                                  │
│      ┌─────────────┐                             │
│      │  [PHOTO]    │  ← Image-based pin          │
│      │  La Pepica  │     (replaces numbered pin)  │
│      │  350m · ★4.7│                              │
│      └─────────────┘                             │
│                                                  │
│              ┌─────────────┐                     │
│              │  [PHOTO]    │                      │
│              │  Trattoria  │                      │
│              │  1.2km ·★4.5│                      │
│              └─────────────┘                     │
│                                                  │
│                          ┌─────────────┐         │
│                          │  [PHOTO]    │         │
│                          │  Sushi Bar  │         │
│                          │  800m · ★4.8│         │
│                          └─────────────┘         │
│                                                  │
├──────────────────────────────────────────────────┤
│  ═══════ (drag handle) ═══════                   │  ← Bottom sheet (collapsed 15%)
│                                                  │
│  ┌──────────────────────────────────────┐        │
│  │ 📷  La Pepica                   350m │        │
│  │ ★★★★★ 4.7 · €€                      │        │
│  │ "Best paella I've ever had, the..."  │ ← best_review_quote
│  │ 🍕 paella · 🌊 seaside · date       │ ← tags with food emojis
│  └──────────────────────────────────────┘        │
│                                                  │
│  ┌──────────────────────────────────────┐        │
│  │ 📷  Trattoria Roma             1.2km │        │
│  │ ★★★★☆ 4.5 · €€                      │        │
│  │ "Authentic carbonara, feels like..." │        │
│  │ 🍝 italian · 🕯️ romantic · casual   │        │
│  └──────────────────────────────────────┘        │
└──────────────────────────────────────────────────┘
```

### Interaction Model

| Action | Behavior |
|--------|----------|
| **Map pin tap** | Expand pin to show mini-card (photo + name + distance + rating). Bottom sheet snaps to 50% with that restaurant highlighted. |
| **Bottom sheet card tap** | Navigate to **detail screen** (no intermediate step). Map pans to pin. |
| **Card swipe (sheet)** | Scroll through restaurants. Active card auto-selects pin on map. |
| **Pin long-press** | Quick-action: "Cómo llegar" (open in Google/Apple Maps). |
| **User dot** | Always visible, blue pulsing. Map auto-centers on user + nearest pin on load. |
| **Sheet fully expanded** | Full restaurant cards with `best_review_quote`, tags, web link. |

### Removed Elements
- ❌ "Continuar" button (replaced by direct pin/card taps)
- ❌ Separate results list screen (merged into map + sheet)
- ❌ Numbered pins (replaced by image pins)

### New Elements
- ✅ Image-based map pins with mini preview
- ✅ User position dot (always visible)
- ✅ Distance on every card and pin
- ✅ `best_review_quote` on cards
- ✅ Food emojis on tags (🍕🍣🥗🍝🌮🥑🍔)
- ✅ Web view button on detail screen → opens embedded WebView with restaurant's web presence

---

## C. Prioritized Feature Roadmap & Data Pipeline Plan

### Phase 1 — Foundation (1-2 weeks)

| # | Feature | Files Affected | Effort |
|---|---------|---------------|--------|
| 1.1 | **Haversine distance calculation** in `pipeline.py` Step A | `backend/pipeline.py`, `backend/tools.py` | S |
| 1.2 | **Distance in pre-filter** (drop > 5km, tiebreak by distance) | `backend/pipeline.py` | S |
| 1.3 | **Distance in API response** (`distance_m` field) | `backend/main.py`, `backend/pipeline.py` | S |
| 1.4 | **User position dot** on map (always visible) | `frontend/components/map/Map.native.tsx`, `Map.web.tsx` | S |
| 1.5 | **Distance display** on RestaurantCard | `frontend/components/RestaurantCard.tsx` | S |
| 1.6 | **Remove "Continuar" button** from flow, go directly to map | `frontend/app/(flow)/price.tsx`, `results.tsx` | S |

### Phase 2 — Review Quality Agent (1-2 weeks)

| # | Feature | Files Affected | Effort |
|---|---------|---------------|--------|
| 2.1 | **Agent A: review_quality_agent** — new LLM step | `backend/pipeline.py` | M |
| 2.2 | **Quality scoring prompt** — specificity, depth, informativeness | `backend/pipeline.py` | M |
| 2.3 | **best_review_quote extraction** — pass to Step G | `backend/pipeline.py` | S |
| 2.4 | **Updated ranking formula** — integrate quality_score + distance_bonus | `backend/pipeline.py` | M |
| 2.5 | **Display best_review_quote** on RestaurantCard & map pin | Frontend components | S |

### Phase 3 — Map UI Overhaul (2-3 weeks)

| # | Feature | Files Affected | Effort |
|---|---------|---------------|--------|
| 3.1 | **Image-based map pins** (custom markers with photo thumbnail) | `Map.native.tsx`, `Map.web.tsx` | L |
| 3.2 | **Pin mini-card** on tap (photo + name + distance + rating) | New component: `MapPinCard.tsx` | M |
| 3.3 | **Merge results list into map** (remove `results.tsx`, go directly to `results-map.tsx`) | Navigation flow, `_layout.tsx` | M |
| 3.4 | **Food emoji tags** on cards (🍕🍣🥗🍝🌮) | `RestaurantCard.tsx`, backend tag output | S |
| 3.5 | **Loading screen with food emojis** (animated) | New component or update existing loading | S |
| 3.6 | **Bottom sheet card redesign** — include quote, emoji tags, distance | `RestaurantCard.tsx`, `BottomSheet` | M |

### Phase 4 — Deep Dive & Polish (1-2 weeks)

| # | Feature | Files Affected | Effort |
|---|---------|---------------|--------|
| 4.1 | **WebView integration** on detail screen (restaurant website, menu, Google listing) | `frontend/app/(flow)/details.tsx`, new `WebViewScreen.tsx` | M |
| 4.2 | **"Cómo llegar" deep link** (Google Maps / Apple Maps) | `details.tsx` | S |
| 4.3 | **Mood/food selection with emojis** — polish category.tsx & mood.tsx | Existing screens | S |
| 4.4 | **Skeleton loading states** (replace spinner) | New `Skeleton.tsx` component | M |
| 4.5 | **Error recovery** — retry with exponential backoff, partial results | `services/api.ts`, `results-map.tsx` | M |

### Data Pipeline Plan

```
              ┌──────────────┐
              │  User Query  │
              └──────┬───────┘
                     ▼
        ┌────────────────────────┐
        │  Google Places API     │ ───→ 12 candidates + photos + basic reviews
        └────────────┬───────────┘
                     ▼
        ┌────────────────────────┐
        │  Haversine + PreFilter │ ───→ 8 candidates with distance_m
        └────────────┬───────────┘
                     ▼
    ┌────────────────┼──────────────────┐
    ▼                ▼                  ▼
 Google           TripAdvisor        Yelp
 Reviews          Reviews            Reviews
 (5 each)         (5 each)           (5 each)
    │                │                  │
    └────────────────┼──────────────────┘
                     ▼
        ┌────────────────────────┐
        │  Agent A: Quality      │ ───→ scored reviews + best_quote per restaurant
        │  Filter & Score        │      (discard reviews scoring < 0.3)
        └────────────┬───────────┘
                     ▼
        ┌────────────────────────┐
        │  Agent E2: Signal      │ ───→ sentiment, atmosphere, service, value, flags
        │  Extraction (batch)    │      (runs on quality-filtered reviews only)
        └────────────┬───────────┘
                     ▼
        ┌────────────────────────┐
        │  Agent B: Rank         │ ───→ Top 5 scored by unified formula
        │  (Python deterministic)│
        └────────────┬───────────┘
                     ▼
        ┌────────────────────────┐
        │  Agent G: Enrich       │ ───→ taglines, why, tags, best_quote, distance
        │  (LLM batch)           │
        └────────────┬───────────┘
                     ▼
              Response to Frontend
```

---

## D. Example JSON Request/Response Interfaces

### 1. `POST /recommend` — Request

```json
{
  "category": "pizza",
  "mood": "date night",
  "priceLevel": 2,
  "lat": 39.4699,
  "lng": -0.3763
}
```

### 2. `POST /recommend` — Response

```json
{
  "top": [
    {
      "place_id": "ChIJ...",
      "name": "La Pepica",
      "address": "Paseo de Neptuno 6, Valencia",
      "phone": "+34 963 710 366",
      "rating": 4.7,
      "total_ratings": 3200,
      "price_level": 2,
      "lat": 39.4512,
      "lng": -0.3225,
      "distance_m": 350,
      "photo_url": "https://maps.googleapis.com/...",
      "preview_image_url": "https://maps.googleapis.com/.../s200-c",
      "web_url": "https://www.google.com/maps/place/?q=place_id:ChIJ...",
      "tagline": "Seaside paella with unmatched freshness",
      "why": "Reviewers consistently praise the rice dishes and beachside ambiance — perfect for a date night.",
      "tags": ["🍚 paella", "🌊 seaside", "🕯️ romantic", "date"],
      "best_review_quote": "Best paella I've ever had — the rice was perfectly al punto and the seafood was incredibly fresh.",
      "review_quality_score": 0.87,
      "signals": {
        "sentiment_score": 0.91,
        "atmosphere_tags": ["romantic", "seaside", "elegant"],
        "service_score": 4.5,
        "value_score": 4.2,
        "red_flags": []
      }
    }
  ]
}
```

### 3. Agent A (Review Quality) — Internal LLM Prompt/Response

**Prompt sent to LLM:**

```
You are a review quality analyst. Score each review on a 0.0-1.0 scale based on:
- specificity: Does it name dishes, describe flavors, mention staff?
- depth: Is it >50 words? Does it cover multiple aspects (food, service, ambiance)?
- informativeness: Would a reader gain actionable insight?
- recency: More recent reviews get a small bonus (+0.05 if <6 months old).

For each restaurant, return:
- quality_score: average of individual review scores (0.0-1.0)
- best_quote: the single most informative sentence from all reviews
- filtered_reviews: only reviews scoring ≥ 0.3

Input restaurants:
[
  {
    "place_id": "abc123",
    "name": "La Pepica",
    "reviews": {
      "google": [
        {"author": "Maria G.", "rating": 5, "text": "Best paella I've ever had..."},
        {"author": "John D.", "rating": 4, "text": "Nice."}
      ],
      "tripadvisor": [...],
      "yelp": [...]
    }
  }
]

Respond with JSON only:
```

**LLM Response:**

```json
[
  {
    "place_id": "abc123",
    "quality_score": 0.87,
    "best_quote": "Best paella I've ever had — the rice was perfectly al punto and the seafood was incredibly fresh.",
    "filtered_reviews": {
      "google": [
        {"author": "Maria G.", "rating": 5, "text": "Best paella...", "quality": 0.92}
      ],
      "tripadvisor": [...],
      "yelp": [...]
    }
  }
]
```

### 4. Agent B (Contextual Rank) — Python Scoring (no LLM)

```python
def contextual_rank(candidate, mood_prefs, user_price):
    base = candidate["rating"] * math.log10(candidate["total_ratings"] + 1)
    quality = candidate["review_quality_score"] * 3.0
    distance_km = candidate["distance_m"] / 1000.0
    distance_bonus = max(0, 1 - distance_km / 5.0) * 2.0
    sentiment = candidate["signals"]["sentiment_score"] * 2.0
    vibe_match = count_vibe_overlap(candidate["signals"]["atmosphere_tags"], mood_prefs["vibe_keywords"]) * 1.5
    mood_bonus = sum([
        1.0 if mood_prefs.get("prefer_quiet") and "quiet" in candidate["signals"]["atmosphere_tags"] else 0,
        1.0 if mood_prefs.get("prefer_outdoor") and "outdoor" in candidate["signals"]["atmosphere_tags"] else 0,
        1.0 if mood_prefs.get("prefer_formal") and "elegant" in candidate["signals"]["atmosphere_tags"] else 0,
    ])
    budget_fit = 1.0 if candidate["price_level"] == user_price else 0.0
    penalty = len(candidate["signals"]["red_flags"]) * 0.4

    return base + quality + distance_bonus + sentiment + vibe_match + mood_bonus + budget_fit - penalty
```

---

## E. Metrics & Evaluation Criteria for "Quality of Review"

### Review Quality Scoring Rubric (0.0 – 1.0)

| Dimension | Weight | 0.0 (Low) | 0.5 (Medium) | 1.0 (High) |
|-----------|--------|-----------|---------------|-------------|
| **Specificity** | 30% | "Good food" / "Nice place" | "The pasta was good and service friendly" | "The carbonara had perfectly crispy guanciale, the cacio e pepe was al dente with sharp pecorino" |
| **Depth** | 25% | < 20 words, single aspect | 30-80 words, 2 aspects | > 80 words, covers food + service + ambiance + value |
| **Informativeness** | 25% | No actionable info | Some useful tips ("book ahead") | Specific dish recommendations, timing tips, seating advice |
| **Consistency** | 10% | Contradicts own rating (5★ but complaints) | Neutral | Rating aligns with text sentiment |
| **Recency** | 10% | > 2 years old | 6-24 months | < 6 months |

### Aggregate Restaurant Quality Score

```
restaurant_quality = mean(individual_review_quality_scores)
                   × consistency_multiplier
                   × volume_factor

Where:
  consistency_multiplier = 1.0 - std_dev(review_scores_across_sources) × 0.5
  volume_factor = min(1.0, total_quality_reviews / 5)
```

### Red Flag Detection Criteria

| Red Flag | Detection Signal |
|----------|-----------------|
| Food quality issues | Keywords: "cold", "stale", "undercooked", "overcooked", "bland", "dry" |
| Service problems | Keywords: "rude", "slow service", "ignored", "waited 30+ min" |
| Hygiene concerns | Keywords: "dirty", "unclean", "bug", "hair in food" |
| Value mismatch | Keywords: "overpriced", "tiny portions", "not worth" |
| Inconsistency | High variance across sources (Google 4.8 vs Yelp 3.2) |

### Evaluation Metrics for the Recommendation System

| Metric | How to Measure | Target |
|--------|----------------|--------|
| **Review filter accuracy** | Manual annotation of 100 reviews (quality/not quality) vs Agent A output | > 85% agreement |
| **Recommendation relevance** | User clicks detail screen / total recommendations shown | > 40% CTR |
| **Distance satisfaction** | % of recommended places within 2km of user | > 60% |
| **Mood alignment** | User feedback ("Was this good for a date?") binary survey | > 75% positive |
| **Latency** | End-to-end time from request to response | < 8 seconds |
| **LLM token efficiency** | Tokens per recommendation request | < 4000 tokens |

---

## F. Integration Guide — How This Maps to the Existing Repo

### Backend Changes

| File | Changes |
|------|---------|
| [pipeline.py](backend/pipeline.py) | Add `_compute_distances()` after Step A. Add `_quality_filter_reviews()` (Agent A) between Steps C and E. Update `_score_and_rank()` with new formula. Add `distance_m`, `best_review_quote`, `preview_image_url`, `web_url` to enrichment. |
| [main.py](backend/main.py) | Add `distance_m`, `best_review_quote`, `preview_image_url`, `web_url` to Restaurant model. |
| [tools.py](backend/tools.py) | Add `haversine(lat1, lng1, lat2, lng2)` utility. Add photo URL builder for preview thumbnails. Update mock data to include mock `best_quote` for testing. |

### Frontend Changes

| File | Changes |
|------|---------|
| [Map.native.tsx](frontend/components/map/Map.native.tsx) | Replace numbered `Marker` with custom `Callout` containing photo + name + distance. Add user location marker (`showsUserLocation` prop). |
| [Map.web.tsx](frontend/components/map/Map.web.tsx) | Custom Leaflet `DivIcon` with photo thumbnail. Add user position circle marker via `navigator.geolocation.watchPosition`. |
| [RestaurantCard.tsx](frontend/components/RestaurantCard.tsx) | Add `best_review_quote` line (italic, gray). Add emoji tags row. Show distance prominently. |
| [results-map.tsx](frontend/app/(flow)/results-map.tsx) | Make this the primary results screen. Remove navigation to `results.tsx`. |
| [results.tsx](frontend/app/(flow)/results.tsx) | Remove or repurpose as fallback (no map permission). |
| [price.tsx](frontend/app/(flow)/price.tsx) | Navigate directly to `results-map` instead of `results`. |
| [details.tsx](frontend/app/(flow)/details.tsx) | Add WebView section for restaurant web page. Add "Cómo llegar" button. Show `best_review_quote`. |
| [api.ts](frontend/services/api.ts) | Update `Restaurant` type with new fields. |
| New: `MapPinCard.tsx` | Floating mini-card component for map pin tap interaction. |
| New: `EmojiLoader.tsx` | Food emoji animation component for loading screens. |
| New: `WebViewScreen.tsx` | Embedded WebView for restaurant deep dive. |

### New Dependencies

**Frontend:**
```bash
npx expo install react-native-webview   # For restaurant web pages
npx expo install expo-linking            # For deep links to Maps apps
```

**Backend:**
```bash
# No new dependencies needed — haversine is pure math
# Agent A reuses existing google-adk/google-genai setup
```

---

## G. Actionable Next Steps

### Sprint 1 (Week 1-2): Distance + Remove Friction

1. Implement `haversine()` in [tools.py](backend/tools.py)
2. Inject `distance_m` into pipeline at Step A in [pipeline.py](backend/pipeline.py)
3. Update pre-filter to use distance cutoff + tiebreak
4. Add `distance_m` to API response model
5. Show user dot on map (`showsUserLocation` on native, manual on web)
6. Display distance on `RestaurantCard`
7. Remove "Continuar" button — navigate from `price.tsx` → `results-map.tsx` directly
8. Remove/hide `results.tsx` (list-only view)

### Sprint 2 (Week 3-4): Review Quality Agent

1. Write Agent A prompt (review quality scoring)
2. Implement `_quality_filter_reviews()` in pipeline
3. Extract `best_review_quote` per restaurant
4. Update ranking formula with `quality_score` and `distance_bonus`
5. Add `best_review_quote` to API response
6. Display quote on RestaurantCard
7. Write mock quality scores for test data
8. Test with real APIs (Google Places, TripAdvisor, Yelp)

### Sprint 3 (Week 5-6): Map UI Overhaul

1. Build `MapPinCard.tsx` component (floating mini-card)
2. Replace numbered pins with image-based custom markers
3. Implement pin tap → mini-card expansion
4. Add emoji tags to RestaurantCard and map pins
5. Build `EmojiLoader.tsx` for loading screen animations
6. Redesign bottom sheet cards with new layout
7. Test on iOS, Android, and Web

### Sprint 4 (Week 7-8): Deep Dive & Polish

1. Add WebView to details screen
2. Implement "Cómo llegar" deep link
3. Add skeleton loading states
4. Implement error recovery with partial results
5. End-to-end testing with real APIs
6. Performance optimization (< 8s target)
