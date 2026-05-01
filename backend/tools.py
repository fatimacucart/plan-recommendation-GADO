"""
Restaurant API tools — Google Places, TripAdvisor, Yelp.
All functions double as ADK tools (docstring = tool description for the LLM).
Set *_API_KEY=mock in .env to use built-in Valencia mock data during development.
"""

import asyncio
import logging
import math
import os
import time
import httpx

GOOGLE_MAPS_KEY = os.getenv("GOOGLE_MAPS_API_KEY", "mock")

log = logging.getLogger("pipeline")
TRIPADVISOR_KEY = os.getenv("TRIPADVISOR_API_KEY", "mock")
YELP_KEY = os.getenv("YELP_API_KEY", "mock")


# ── Haversine distance ────────────────────────────────────────────────────────

def haversine(lat1: float, lng1: float, lat2: float, lng2: float) -> float:
    """Return distance in metres between two lat/lng points."""
    R = 6_371_000  # Earth radius in metres
    phi1, phi2 = math.radians(lat1), math.radians(lat2)
    dphi = math.radians(lat2 - lat1)
    dlam = math.radians(lng2 - lng1)
    a = math.sin(dphi / 2) ** 2 + math.cos(phi1) * math.cos(phi2) * math.sin(dlam / 2) ** 2
    return R * 2 * math.atan2(math.sqrt(a), math.sqrt(1 - a))


# ── Public tools ──────────────────────────────────────────────────────────────

async def search_places(category: str, lat: float, lng: float, price_level: int) -> dict:
    """Search for restaurants near a location using Google Places Nearby Search.

    Args:
        category: Food type, e.g. pizza, sushi, burgers, paella, italian, asian.
        lat: Latitude of the search centre.
        lng: Longitude of the search centre.
        price_level: 1 = budget, 2 = moderate, 3 = upscale.

    Returns:
        dict with key 'restaurants': list of dicts with place_id, name, address,
        rating, price_level, lat, lng, photo_reference, total_ratings.
    """
    if GOOGLE_MAPS_KEY == "mock":
        t0 = time.perf_counter()
        result = _mock_search(category, price_level)
        log.info("[A] Google Places:searchText → MOCK  %.2fs  results=%d", time.perf_counter() - t0, len(result.get("restaurants", [])))
        return result

    # Places API (New) — Text Search
    # Docs: https://developers.google.com/maps/documentation/places/web-service/text-search
    _price_map = {
        1: ["PRICE_LEVEL_INEXPENSIVE", "PRICE_LEVEL_MODERATE"],
        2: ["PRICE_LEVEL_INEXPENSIVE", "PRICE_LEVEL_MODERATE", "PRICE_LEVEL_EXPENSIVE"],
        3: ["PRICE_LEVEL_MODERATE", "PRICE_LEVEL_EXPENSIVE", "PRICE_LEVEL_VERY_EXPENSIVE"],
    }
    body = {
        "textQuery": f"{category} restaurant",
        "maxResultCount": 15,
        "locationBias": {
            "circle": {
                "center": {"latitude": lat, "longitude": lng},
                "radius": 2000.0,
            }
        },
        "priceLevels": _price_map.get(price_level, _price_map[2]),
    }
    headers = {
        "X-Goog-Api-Key": GOOGLE_MAPS_KEY,
        "X-Goog-FieldMask": (
            "places.id,places.displayName,places.formattedAddress,"
            "places.rating,places.userRatingCount,places.priceLevel,"
            "places.location,places.photos"
        ),
    }
    log.debug("[A] POST places:searchText  query='%s restaurant'  lat=%.4f  lng=%.4f  priceLevels=%s",
              category, lat, lng, body["priceLevels"])

    t0 = time.perf_counter()
    async with httpx.AsyncClient(timeout=10) as c:
        r = await c.post(
            "https://places.googleapis.com/v1/places:searchText",
            json=body,
            headers=headers,
        )
    log.info("[A] Google Places:searchText → HTTP=%d  %.2fs", r.status_code, time.perf_counter() - t0)

    data = r.json()
    if r.status_code != 200:
        log.warning("[A] Places API error  HTTP=%d  body=%s", r.status_code, data)
        return {"restaurants": []}

    places = data.get("places", [])
    log.info("[A] Places API → HTTP=%d  raw_results=%d", r.status_code, len(places))

    _price_num = {
        "PRICE_LEVEL_FREE": 1, "PRICE_LEVEL_INEXPENSIVE": 1,
        "PRICE_LEVEL_MODERATE": 2,
        "PRICE_LEVEL_EXPENSIVE": 3, "PRICE_LEVEL_VERY_EXPENSIVE": 3,
    }
    restaurants = [
        {
            "place_id":        p["id"],
            "name":            p.get("displayName", {}).get("text", ""),
            "address":         p.get("formattedAddress", ""),
            "rating":          p.get("rating", 0),
            "price_level":     _price_num.get(p.get("priceLevel", ""), price_level),
            "lat":             p.get("location", {}).get("latitude", lat),
            "lng":             p.get("location", {}).get("longitude", lng),
            "photo_name":      (p.get("photos") or [{}])[0].get("name", ""),
            "total_ratings":   p.get("userRatingCount", 0),
        }
        for p in places
    ]
    for res in restaurants:
        log.debug("[A]   %-35s  rating=%.1f  price=%s  reviews=%d  place_id=%s",
                  res["name"], res["rating"], res["price_level"], res["total_ratings"], res["place_id"])
    return {"restaurants": restaurants}


async def get_place_details(place_id: str, photo_reference: str = "") -> dict:
    """Fetch phone number, photo URL, and Google reviews for a place.

    Args:
        place_id: Google Places place ID.
        photo_reference: Optional photo reference from search results.

    Returns:
        dict with phone, photo_url, google_reviews (list of author/rating/text dicts).
    """
    if GOOGLE_MAPS_KEY == "mock":
        t0 = time.perf_counter()
        result = _mock_details(place_id)
        log.info("[C] Google PlaceDetails %-30s → MOCK  %.2fs", place_id[:20], time.perf_counter() - t0)
        return result

    # Places API (New) — Place Details
    # Docs: https://developers.google.com/maps/documentation/places/web-service/place-details
    headers = {
        "X-Goog-Api-Key": GOOGLE_MAPS_KEY,
        "X-Goog-FieldMask": "id,internationalPhoneNumber,reviews,photos",
    }
    t0 = time.perf_counter()
    async with httpx.AsyncClient(timeout=10) as c:
        r = await c.get(
            f"https://places.googleapis.com/v1/places/{place_id}",
            headers=headers,
        )
    log.info("[C] Google PlaceDetails %-30s → HTTP=%d  %.2fs", place_id[:20], r.status_code, time.perf_counter() - t0)
    data = r.json()

    # Photo URL: use photo_name from search if provided, else first from details
    photo_name = photo_reference or (data.get("photos") or [{}])[0].get("name", "")
    photo_url = (
        f"https://places.googleapis.com/v1/{photo_name}/media?maxHeightPx=800&key={GOOGLE_MAPS_KEY}"
        if photo_name else ""
    )
    return {
        "phone": data.get("internationalPhoneNumber", ""),
        "photo_url": photo_url,
        "google_reviews": [
            {
                "author": rv.get("authorAttribution", {}).get("displayName", ""),
                "rating": rv.get("rating", 0),
                "text":   rv.get("text", {}).get("text", ""),
            }
            for rv in data.get("reviews", [])[:5]
        ],
    }


async def get_tripadvisor_reviews(name: str, lat: float, lng: float) -> dict:
    """Search TripAdvisor for a restaurant and return its reviews and rating.

    Args:
        name: Restaurant name.
        lat: Restaurant latitude.
        lng: Restaurant longitude.

    Returns:
        dict with reviews (list of author/rating/text/title), rating, num_reviews.
    """
    if TRIPADVISOR_KEY == "mock":
        t0 = time.perf_counter()
        result = _mock_tripadvisor(name)
        log.info("[C] TripAdvisor %-30s → MOCK  %.2fs", name[:25], time.perf_counter() - t0)
        return result

    t0 = time.perf_counter()
    async with httpx.AsyncClient(timeout=10) as c:
        sr = await c.get(
            "https://api.content.tripadvisor.com/api/v1/location/search",
            params={
                "searchQuery": name,
                "latLong": f"{lat},{lng}",
                "radius": 300,
                "radiusUnit": "m",
                "language": "en",
                "key": TRIPADVISOR_KEY,
            },
        )
        locs = sr.json().get("data", [])
        if not locs:
            log.info("[C] TripAdvisor %-30s → no results  %.2fs", name[:25], time.perf_counter() - t0)
            return {"reviews": [], "rating": 0, "num_reviews": 0}
        lid = locs[0]["location_id"]
        rr = await c.get(
            f"https://api.content.tripadvisor.com/api/v1/location/{lid}/reviews",
            params={"language": "en", "key": TRIPADVISOR_KEY},
        )
    log.info("[C] TripAdvisor %-30s → HTTP=%d/%d  %.2fs", name[:25], sr.status_code, rr.status_code, time.perf_counter() - t0)
    return {
        "reviews": [
            {
                "author": rv.get("user", {}).get("username", ""),
                "rating": rv.get("rating", 0),
                "text": rv.get("text", ""),
                "title": rv.get("title", ""),
            }
            for rv in rr.json().get("data", [])[:5]
        ],
        "rating": float(locs[0].get("rating", 0)),
        "num_reviews": int(locs[0].get("num_reviews", 0)),
    }


async def get_yelp_reviews(name: str, lat: float, lng: float) -> dict:
    """Search Yelp for a restaurant and return its reviews and rating.

    Args:
        name: Restaurant name.
        lat: Restaurant latitude.
        lng: Restaurant longitude.

    Returns:
        dict with reviews (list of author/rating/text), rating, review_count.
    """
    if YELP_KEY == "mock":
        t0 = time.perf_counter()
        result = _mock_yelp(name)
        log.info("[C] Yelp %-30s → MOCK  %.2fs", name[:25], time.perf_counter() - t0)
        return result

    headers = {"Authorization": f"Bearer {YELP_KEY}"}
    t0 = time.perf_counter()
    async with httpx.AsyncClient(timeout=10) as c:
        sr = await c.get(
            "https://api.yelp.com/v3/businesses/search",
            headers=headers,
            params={"term": name, "latitude": lat, "longitude": lng, "radius": 300, "limit": 1},
        )
        businesses = sr.json().get("businesses", [])
        if not businesses:
            log.info("[C] Yelp %-30s → no results  %.2fs", name[:25], time.perf_counter() - t0)
            return {"reviews": [], "rating": 0, "review_count": 0}
        biz = businesses[0]
        rr = await c.get(
            f"https://api.yelp.com/v3/businesses/{biz['id']}/reviews",
            headers=headers,
            params={"limit": 5},
        )
    log.info("[C] Yelp %-30s → HTTP=%d/%d  %.2fs", name[:25], sr.status_code, rr.status_code, time.perf_counter() - t0)
    return {
        "reviews": [
            {"author": rv["user"]["name"], "rating": rv["rating"], "text": rv["text"]}
            for rv in rr.json().get("reviews", [])
        ],
        "rating": biz.get("rating", 0),
        "review_count": biz.get("review_count", 0),
    }


async def fetch_all_reviews(place_id: str, name: str, lat: float, lng: float) -> dict:
    """Fetch reviews from Google Places, TripAdvisor, AND Yelp for one restaurant simultaneously.

    Args:
        place_id: Google Places place ID.
        name: Restaurant name.
        lat: Restaurant latitude.
        lng: Restaurant longitude.

    Returns:
        dict with place_id, phone, photo_url, google_reviews, tripadvisor_reviews,
        yelp_reviews, tripadvisor_rating, yelp_rating.
    """
    t0 = time.perf_counter()
    goog, ta, yelp = await asyncio.gather(
        get_place_details(place_id),
        get_tripadvisor_reviews(name, lat, lng),
        get_yelp_reviews(name, lat, lng),
        return_exceptions=True,
    )
    log.info("[C] %-30s → Google+TA+Yelp en %.2fs", name[:25], time.perf_counter() - t0)
    return {
        "place_id": place_id,
        "phone": goog.get("phone", "") if isinstance(goog, dict) else "",
        "photo_url": (
            goog.get("photo_url") or f"https://picsum.photos/seed/{place_id}/800/600"
            if isinstance(goog, dict)
            else f"https://picsum.photos/seed/{place_id}/800/600"
        ),
        "google_reviews": goog.get("google_reviews", []) if isinstance(goog, dict) else [],
        "tripadvisor_reviews": ta.get("reviews", []) if isinstance(ta, dict) else [],
        "yelp_reviews": yelp.get("reviews", []) if isinstance(yelp, dict) else [],
        "tripadvisor_rating": ta.get("rating", 0) if isinstance(ta, dict) else 0,
        "yelp_rating": yelp.get("rating", 0) if isinstance(yelp, dict) else 0,
    }


# ── Mock data (Valencia, Spain) ───────────────────────────────────────────────

_PLACES = [
    {"place_id": "m1",  "name": "Pizzeria Da Luca",           "address": "C/ Russafa 12, Valencia",           "rating": 4.5, "price_level": 2, "lat": 39.4631, "lng": -0.3775, "photo_reference": "", "total_ratings": 892},
    {"place_id": "m2",  "name": "Doppio Zero",                "address": "C/ Dr. Serrano 7, Valencia",        "rating": 4.7, "price_level": 2, "lat": 39.4655, "lng": -0.3780, "photo_reference": "", "total_ratings": 1567},
    {"place_id": "m3",  "name": "L'Osteria Valencia",         "address": "Av. Regne de Valencia 8",           "rating": 4.2, "price_level": 2, "lat": 39.4680, "lng": -0.3740, "photo_reference": "", "total_ratings": 1243},
    {"place_id": "m4",  "name": "Forno di Bacco",             "address": "C/ Colón 33, Valencia",             "rating": 4.3, "price_level": 3, "lat": 39.4695, "lng": -0.3720, "photo_reference": "", "total_ratings": 421},
    {"place_id": "m5",  "name": "Pizza Garden",               "address": "Pg. Petxina 5, Valencia",           "rating": 4.0, "price_level": 1, "lat": 39.4750, "lng": -0.3760, "photo_reference": "", "total_ratings": 334},
    {"place_id": "m6",  "name": "La Pepita",                  "address": "C/ Conde Altea 33, Valencia",       "rating": 4.4, "price_level": 2, "lat": 39.4668, "lng": -0.3705, "photo_reference": "", "total_ratings": 2341},
    {"place_id": "m7",  "name": "Bodega Casa Montana",        "address": "C/ José Benlliure 69, Valencia",    "rating": 4.5, "price_level": 2, "lat": 39.4716, "lng": -0.3266, "photo_reference": "", "total_ratings": 1876},
    {"place_id": "m8",  "name": "Trattoria Al Forno",         "address": "C/ Sorní 11, Valencia",             "rating": 4.4, "price_level": 3, "lat": 39.4700, "lng": -0.3710, "photo_reference": "", "total_ratings": 289},
    {"place_id": "m9",  "name": "Bar El Cabanyal",            "address": "C/ de la Reina 15, Cabanyal",       "rating": 4.6, "price_level": 1, "lat": 39.4720, "lng": -0.3242, "photo_reference": "", "total_ratings": 1102},
    {"place_id": "m10", "name": "Restaurante Ricard Camarena","address": "C/ Doctor Sumsi 4, Valencia",       "rating": 4.8, "price_level": 3, "lat": 39.4667, "lng": -0.3695, "photo_reference": "", "total_ratings": 743},
    {"place_id": "m11", "name": "El Poblet",                  "address": "C/ Correos 8, Valencia",            "rating": 4.6, "price_level": 3, "lat": 39.4690, "lng": -0.3760, "photo_reference": "", "total_ratings": 512},
    {"place_id": "m12", "name": "Pizzeria Venezia",           "address": "C/ Pérez Galdós 30, Valencia",      "rating": 4.3, "price_level": 1, "lat": 39.4740, "lng": -0.3770, "photo_reference": "", "total_ratings": 512},
]

_PHONES = {
    "m1": "+34 963 111 222", "m2": "+34 963 222 333", "m3": "+34 963 333 444",
    "m4": "+34 963 444 555", "m5": "+34 963 555 666", "m6": "+34 963 666 777",
    "m7": "+34 963 777 888", "m8": "+34 963 888 999", "m9": "+34 963 999 000",
    "m10": "+34 963 100 200", "m11": "+34 963 200 300", "m12": "+34 963 300 400",
}

# Rich reviews with deliberate pros/cons to give agents real signal
_REVIEWS = {
    "m1": {
        "google": [
            {"author": "María G.", "rating": 5, "text": "Best thin-crust pizza in Russafa! The wood oven gives it an amazing flavour. Service was a bit slow on Friday night."},
            {"author": "James T.", "rating": 4, "text": "Great atmosphere, lovely pasta too. Could have more generous toppings for the price."},
            {"author": "Laura M.", "rating": 3, "text": "Decent but nothing special. Felt a bit rushed by the staff. Won't be my first choice."},
        ],
        "tripadvisor": [
            {"author": "TravellerPete", "rating": 4, "text": "Authentic vibes in the heart of Russafa. Margherita was spot on.", "title": "Good Italian in Russafa"},
            {"author": "FoodCritic_ES", "rating": 2, "text": "Overpriced for what it is. Dry pizza base, sparse toppings. Won't return.", "title": "Disappointing"},
        ],
        "yelp": [
            {"author": "Carlos B.", "rating": 5, "text": "My go-to! Crispy crust, great ingredients, good wine list."},
            {"author": "Sophie L.", "rating": 3, "text": "Inconsistent — sometimes excellent, sometimes mediocre."},
        ],
    },
    "m2": {
        "google": [
            {"author": "Ana V.", "rating": 5, "text": "Doppio Zero is consistently excellent. Best pizza in Valencia hands down. Try the burrata!"},
            {"author": "Pablo R.", "rating": 5, "text": "Perfect Neapolitan pizza every time. A bit crowded at weekends."},
            {"author": "Sarah K.", "rating": 4, "text": "Fantastic food, the queue can be long but totally worth it."},
        ],
        "tripadvisor": [
            {"author": "Foodie_Traveler", "rating": 5, "text": "Puts most Italian restaurants in Italy to shame. The dough is perfect.", "title": "Best pizza in Valencia"},
            {"author": "MrPicky", "rating": 3, "text": "Good pizza but they rush you out when busy. No reservations means long waits.", "title": "Good but rushed"},
        ],
        "yelp": [
            {"author": "Miguel A.", "rating": 5, "text": "Unbelievably good Neapolitan pizza. San Marzano tomatoes make all the difference."},
            {"author": "Lucia P.", "rating": 4, "text": "Love this place but the no-reservation policy is frustrating on busy nights."},
        ],
    },
    "m6": {
        "google": [
            {"author": "Clara R.", "rating": 5, "text": "La Pepita has the best pintxos in Valencia! Lively atmosphere and the wine selection is superb."},
            {"author": "Diego M.", "rating": 4, "text": "Great for tapas with friends. Gets very crowded so arrive early."},
            {"author": "Elena K.", "rating": 5, "text": "Perfect spot for a casual date. Cosy, vibrant, and the food is always excellent."},
        ],
        "tripadvisor": [
            {"author": "SpainLover", "rating": 5, "text": "Authentic, buzzing, incredible food. The jamón croquetas alone are worth the trip.", "title": "Valencia gem"},
            {"author": "QuietDiner", "rating": 2, "text": "Way too loud for a conversation. Food is good but the noise level is unbearable.", "title": "Too noisy"},
        ],
        "yelp": [
            {"author": "Foodie_EU", "rating": 5, "text": "The best casual tapas experience in Valencia. Order the patatas bravas and stay for hours."},
            {"author": "Local_Juan", "rating": 4, "text": "My weekly spot. Always reliable, friendly staff, great natural wines."},
        ],
    },
    "m7": {
        "google": [
            {"author": "Tapas_Lover", "rating": 5, "text": "150 years of tradition. The anchovies and wine selection are unbeatable. Very local atmosphere."},
            {"author": "Tourist_2024", "rating": 4, "text": "Hard to find but totally worth it. Excellent vermouth and tapas."},
            {"author": "LocalFoodie", "rating": 5, "text": "This IS Valencia. No tourist traps, just incredible food and wine from the barrel."},
        ],
        "tripadvisor": [
            {"author": "SpainExplorer", "rating": 5, "text": "Wine barrels on the wall tell a 150-year story. A must-visit for food lovers.", "title": "Historic gem"},
            {"author": "ModernDiner", "rating": 3, "text": "Charming but very old-school menu. Not for picky eaters.", "title": "Traditional and limited"},
        ],
        "yelp": [
            {"author": "WineNerd", "rating": 5, "text": "Best wine selection in Valencia. The house vermouth is legendary."},
            {"author": "FoodPhotog", "rating": 4, "text": "Incredible atmosphere and food. The escalivada is perfect."},
        ],
    },
    "m10": {
        "google": [
            {"author": "Gastronome_EU", "rating": 5, "text": "Michelin-starred magic. Every dish is a work of art. Expensive but worth every euro."},
            {"author": "Budget_Traveler", "rating": 3, "text": "Incredible food but €150 per person is too much for me. Special occasion only."},
            {"author": "Elena M.", "rating": 5, "text": "One of the best dining experiences of my life. The tasting menu is stunning."},
        ],
        "tripadvisor": [
            {"author": "LuxuryDiner", "rating": 5, "text": "World-class cuisine. Ricard Camarena is a genius. Service impeccable.", "title": "Exceptional fine dining"},
            {"author": "ValueSeeker", "rating": 2, "text": "While excellent, value for money is poor. Tiny portions for the price.", "title": "Overpriced"},
        ],
        "yelp": [
            {"author": "FineFood_Fan", "rating": 5, "text": "Extraordinary. Book well in advance. The best restaurant in Valencia period."},
            {"author": "RegularDiner", "rating": 4, "text": "Remarkable tasting menu but wallet-busting. Worth it for a real celebration."},
        ],
    },
}


def _generic_reviews(place_id: str) -> dict:
    p = next((r for r in _PLACES if r["place_id"] == place_id), None)
    rating = p["rating"] if p else 4.0
    return {
        "google": [
            {"author": "Local Customer", "rating": round(rating), "text": "Great food and friendly staff. Would definitely recommend to friends."},
            {"author": "Visitor", "rating": round(rating) - 1, "text": "Nice place, a bit pricey for what you get but decent quality overall."},
        ],
        "tripadvisor": [
            {"author": "TripUser1", "rating": round(rating), "text": "Solid experience. Good food, nothing extraordinary but reliable.", "title": "Good experience"},
            {"author": "TripUser2", "rating": round(rating) - 1, "text": "Average food. Service was slow. Wouldn't go out of my way to return.", "title": "Average"},
        ],
        "yelp": [
            {"author": "YelpUser1", "rating": round(rating), "text": "Solid food and decent service. Worth a visit."},
            {"author": "YelpUser2", "rating": round(rating) - 1, "text": "The food was good but the pasta was a bit dry for my taste."},
        ],
    }


def _mock_search(_category: str, price_level: int) -> dict:
    if price_level > 0:
        results = [r for r in _PLACES if abs(r["price_level"] - price_level) <= 1]
    else:
        results = list(_PLACES)
    return {"restaurants": results[:10]}


def _mock_details(place_id: str) -> dict:
    rv = _REVIEWS.get(place_id, _generic_reviews(place_id))
    return {
        "phone": _PHONES.get(place_id, "+34 963 000 000"),
        "photo_url": f"https://picsum.photos/seed/{place_id}/800/600",
        "google_reviews": rv["google"],
    }


def _mock_tripadvisor(name: str) -> dict:
    match = next((r for r in _PLACES if name.lower() in r["name"].lower()), None)
    if match:
        rv = _REVIEWS.get(match["place_id"], _generic_reviews(match["place_id"]))
        return {
            "reviews": rv["tripadvisor"],
            "rating": round(match["rating"] - 0.1, 1),
            "num_reviews": match["total_ratings"] // 3,
        }
    return {
        "reviews": [
            {"author": "TripUser", "rating": 4, "text": "Nice spot, good food overall.", "title": "Good experience"},
            {"author": "Critic", "rating": 3, "text": "Decent but a bit overpriced for the quality.", "title": "Average"},
        ],
        "rating": 3.8,
        "num_reviews": 95,
    }


def _mock_yelp(name: str) -> dict:
    match = next((r for r in _PLACES if name.lower() in r["name"].lower()), None)
    if match:
        rv = _REVIEWS.get(match["place_id"], _generic_reviews(match["place_id"]))
        return {
            "reviews": rv["yelp"],
            "rating": round(match["rating"] + 0.1, 1),
            "review_count": match["total_ratings"] // 4,
        }
    return {
        "reviews": [
            {"author": "YelpUser1", "rating": 4, "text": "Solid food and good service!"},
            {"author": "YelpUser2", "rating": 2, "text": "Overpriced and the service was slow."},
        ],
        "rating": 3.5,
        "review_count": 67,
    }
