"""
Recommendation pipeline — 9 steps, 4 LLM calls, 5 deterministic Python steps.

PYTHON (deterministic — fast, free, debuggable):
  A  search_places()      → direct API call, 12 raw candidates + haversine distance
  B  pre_filter()         → drop low-rated / wrong-price / too-far; rank by rating × log(reviews)
  C  fetch_reviews()      → asyncio.gather across Google + TripAdvisor + Yelp   ← parallel with D
  F  contextual_rank()    → formula-based ranking with distance + quality, top 5

LLM (4 targeted single-turn calls — no agentic loops, no tool-calling overhead):
  D  translate_mood()     → mood string → structured prefs {booleans + vibe_keywords}  ← parallel with C
  E1 quality_filter()     → Agent A: score reviews by quality/depth/informativeness
  E2 extract_signals()    → reviews → per-restaurant signals (batch, one call)
  G  enrich_top5()        → top 5 + signals → tagline / why / tags / best_quote (parallel N calls)
"""

import asyncio
import json
import logging
import math
import os
import re
import time

from google import genai
from google.genai import types

from tools import fetch_all_reviews, haversine, search_places

MODEL = os.getenv("GEMINI_MODEL", "gemini-2.0-flash")

log = logging.getLogger("pipeline")
logging.basicConfig(
    level=logging.DEBUG,
    format="%(asctime)s  %(levelname)-7s  %(message)s",
    datefmt="%H:%M:%S",
)
# Silence noisy third-party loggers
for _noisy in ("httpcore", "httpx", "urllib3", "google.auth"):
    logging.getLogger(_noisy).setLevel(logging.WARNING)

# Maximum distance in km for candidate restaurants
MAX_DISTANCE_KM = 5.0

# ── Cliente compartido — creado una sola vez al arrancar el servidor ──────────
_genai_client: genai.Client | None = None

def _get_client() -> genai.Client:
    global _genai_client
    if _genai_client is None:
        api_key = os.getenv("GOOGLE_GENAI_API_KEY") or os.getenv("GEMINI_API_KEY")
        _genai_client = genai.Client(api_key=api_key)
    return _genai_client


# ── Registro global de tiempos LLM por request (se resetea en cada llamada) ──
_llm_timings: list[dict] = []


# ── LLM helper — llamada directa sin ADK Runner/Session overhead ──────────────

async def _llm(name: str, instruction: str, prompt: str) -> str:
    """Llamada directa a google-genai — evita el overhead de ADK Agent/Runner/Session."""
    log.info("[LLM:%s] → %d chars de prompt", name, len(prompt))
    t0 = time.perf_counter()

    response = await _get_client().aio.models.generate_content(
        model=MODEL,
        contents=prompt,
        config=types.GenerateContentConfig(
            system_instruction=instruction,
            temperature=0.2,
        ),
    )
    final = response.text or ""
    elapsed = time.perf_counter() - t0

    usage = response.usage_metadata
    prompt_tok   = getattr(usage, "prompt_token_count",     "?")
    response_tok = getattr(usage, "candidates_token_count", "?")
    total_tok    = getattr(usage, "total_token_count",      "?")

    log.info(
        "[LLM:%s] ← %.2fs | tokens in=%s out=%s total=%s | respuesta %d chars",
        name, elapsed, prompt_tok, response_tok, total_tok, len(final),
    )
    _llm_timings.append({
        "name": name, "elapsed": elapsed,
        "tokens_in": prompt_tok, "tokens_out": response_tok, "tokens_total": total_tok,
    })
    return final


def _parse_json(text: str):
    """Pull a JSON array or object out of an LLM response."""
    m = re.search(r"```(?:json)?\s*([\s\S]*?)\s*```", text)
    if m:
        return json.loads(m.group(1))
    for open_c, close_c in [("[", "]"), ("{", "}")]:
        s, e = text.find(open_c), text.rfind(close_c)
        if s != -1 and e > s:
            return json.loads(text[s : e + 1])
    return json.loads(text.strip())


# ── Step B — pre_filter (Python) ─────────────────────────────────────────────

def _pre_filter(candidates: list[dict], price_level: int, n: int = 6) -> list[dict]:
    """Drop low-rated / price-mismatched restaurants, rank by Google's own signal."""
    dropped = []
    kept = []
    for r in candidates:
        rating = r.get("rating", 0)
        price_diff = abs(r.get("price_level", price_level) - price_level)
        distance_km = r.get("distance_m", 0) / 1000.0
        if rating < 3.5:
            dropped.append(f"{r['name']} (rating {rating} < 3.5)")
        elif price_diff > 1:
            dropped.append(f"{r['name']} (price_level {r.get('price_level')} vs requested {price_level})")
        elif distance_km > MAX_DISTANCE_KM:
            dropped.append(f"{r['name']} (distance {distance_km:.1f}km > {MAX_DISTANCE_KM}km)")
        else:
            kept.append(r)

    if dropped:
        log.debug("[B] dropped %d candidates: %s", len(dropped), " | ".join(dropped))

    # Primary: rating × log(reviews). Tiebreak: closer is better.
    kept.sort(
        key=lambda r: (
            r.get("rating", 0) * math.log10(r.get("total_ratings", 1) + 1),
            -r.get("distance_m", 0),
        ),
        reverse=True,
    )
    result = kept[:n]
    log.info(
        "[B] pre_filter: %d → %d candidates  |  kept: %s",
        len(candidates),
        len(result),
        ", ".join(f"{r['name']} ({r.get('rating')}★, {r.get('distance_m', 0):.0f}m)" for r in result),
    )
    return result


# ── Step C — fetch_reviews (Python, async) ───────────────────────────────────

async def _fetch_reviews(candidates: list[dict]) -> list[dict]:
    """Fetch reviews from all 3 sources for every candidate concurrently."""
    log.info("[C] fetch_reviews: fetching from Google + TripAdvisor + Yelp for %d restaurants", len(candidates))
    t0 = time.perf_counter()

    async def _one(r: dict) -> dict:
        data = await fetch_all_reviews(r["place_id"], r["name"], r["lat"], r["lng"])
        g  = len(data.get("google_reviews", []))
        ta = len(data.get("tripadvisor_reviews", []))
        y  = len(data.get("yelp_reviews", []))
        log.debug("[C]   %-30s  Google:%d  TripAdvisor:%d  Yelp:%d", r["name"], g, ta, y)
        return {**r, **data}

    results = await asyncio.gather(*[_one(r) for r in candidates], return_exceptions=True)
    output = []
    for i, r in enumerate(results):
        if isinstance(r, Exception):
            log.warning("[C]   FAILED for %s — %s (keeping candidate, no reviews)", candidates[i]["name"], r)
            output.append(candidates[i])
        else:
            output.append(r)

    log.info("[C] fetch_reviews done in %.2fs", time.perf_counter() - t0)
    return output


# ── Step D — translate_mood (LLM) ────────────────────────────────────────────

async def _translate_mood(mood: str) -> dict:
    """Tiny LLM call: free-text mood → structured boolean prefs + vibe keywords."""
    log.info("[D] translate_mood: '%s'", mood)
    try:
        raw = await _llm(
            name="mood_agent",
            instruction="Translate a dining mood into structured preferences. Reply with ONLY a JSON object.",
            prompt=(
                f"Mood: '{mood}'\n\n"
                "Return a JSON object with:\n"
                "  prefer_quiet   : true/false\n"
                "  prefer_fast    : true/false  (true only for 'quick')\n"
                "  prefer_formal  : true/false  (true for date/celebration)\n"
                "  prefer_outdoor : true/false\n"
                "  vibe_keywords  : 3–5 atmosphere words that match this mood\n"
                "                   (pick from: romantic, intimate, cozy, quiet, lively, bustling,\n"
                "                    casual, formal, family-friendly, quick, outdoor, trendy, traditional)"
            ),
        )
        prefs = _parse_json(raw)
        for key in ("prefer_quiet", "prefer_fast", "prefer_formal", "prefer_outdoor"):
            prefs.setdefault(key, False)
        prefs.setdefault("vibe_keywords", [])
        log.info(
            "[D] mood prefs: quiet=%s  fast=%s  formal=%s  outdoor=%s  keywords=%s",
            prefs["prefer_quiet"], prefs["prefer_fast"],
            prefs["prefer_formal"], prefs["prefer_outdoor"],
            prefs["vibe_keywords"],
        )
        return prefs
    except Exception as exc:
        log.warning("[D] LLM failed (%s) — using hardcoded fallback for mood '%s'", exc, mood)
        return _fallback_mood(mood)


def _fallback_mood(mood: str) -> dict:
    return {
        "quick":       {"prefer_quiet": False, "prefer_fast": True,  "prefer_formal": False, "prefer_outdoor": False, "vibe_keywords": ["quick", "casual", "efficient"]},
        "casual":      {"prefer_quiet": False, "prefer_fast": False, "prefer_formal": False, "prefer_outdoor": False, "vibe_keywords": ["casual", "relaxed", "informal"]},
        "date":        {"prefer_quiet": True,  "prefer_fast": False, "prefer_formal": True,  "prefer_outdoor": False, "vibe_keywords": ["romantic", "intimate", "cozy", "quiet"]},
        "family":      {"prefer_quiet": False, "prefer_fast": False, "prefer_formal": False, "prefer_outdoor": True,  "vibe_keywords": ["family-friendly", "spacious", "welcoming"]},
        "celebration": {"prefer_quiet": True,  "prefer_fast": False, "prefer_formal": True,  "prefer_outdoor": False, "vibe_keywords": ["special", "impressive", "festive", "elegant"]},
        "tapas":       {"prefer_quiet": False, "prefer_fast": False, "prefer_formal": False, "prefer_outdoor": False, "vibe_keywords": ["lively", "bustling", "social", "traditional"]},
    }.get(mood, {"prefer_quiet": False, "prefer_fast": False, "prefer_formal": False, "prefer_outdoor": False, "vibe_keywords": []})


# ── Step E1 — Agent A: review quality filter (LLM) ──────────────────────────

async def _quality_filter_reviews(candidates_with_reviews: list[dict]) -> list[dict]:
    """Agent A: Score each review by quality/depth/informativeness. Filter low-quality.
    Returns candidates with added review_quality_score and best_review_quote fields.
    """
    # Build slim payload with all reviews
    slim = [
        {
            "place_id":            r["place_id"],
            "name":                r["name"],
            "google_reviews":      r.get("google_reviews", [])[:5],
            "tripadvisor_reviews": r.get("tripadvisor_reviews", [])[:5],
            "yelp_reviews":        r.get("yelp_reviews", [])[:5],
        }
        for r in candidates_with_reviews
    ]
    log.info("[E1] quality_filter: scoring reviews for %d restaurants", len(slim))
    try:
        raw = await _llm(
            name="review_quality_agent",
            instruction=(
                "You are a review quality analyst. Score reviews by how useful they are to someone "
                "deciding where to eat. High-quality reviews name specific dishes, describe flavors, "
                "mention service details, and cover multiple aspects. Low-quality reviews are vague "
                "(\"Good food\", \"Nice place\"). Reply with ONLY a JSON array, no extra text."
            ),
            prompt=(
                "For each restaurant, score the overall review quality and extract the single most "
                "informative quote. Return a JSON array with:\n"
                "  place_id          : string (same as input)\n"
                "  quality_score     : float 0.0–1.0 (average quality of reviews)\n"
                "                      Score each review on: specificity (names dishes/details 30%),\n"
                "                      depth (>50 words, multi-aspect 25%), informativeness (actionable 25%),\n"
                "                      consistency with rating (10%), apparent recency (10%)\n"
                "  best_quote        : string — the single most informative sentence from ALL reviews.\n"
                "                      Pick a sentence that would help someone decide to go there.\n"
                "                      Keep it under 120 characters. Use the original language.\n"
                "  low_quality_count : integer — how many reviews scored below 0.3\n\n"
                f"Restaurants:\n{json.dumps(slim, ensure_ascii=False)}"
            ),
        )
        quality_list: list[dict] = _parse_json(raw)
        quality_map = {q["place_id"]: q for q in quality_list if "place_id" in q}

        # Merge quality data back into candidates
        for r in candidates_with_reviews:
            pid = r["place_id"]
            q = quality_map.get(pid, {"quality_score": 0.5, "best_quote": "", "low_quality_count": 0})
            r["review_quality_score"] = max(0.0, min(1.0, float(q.get("quality_score", 0.5))))
            r["best_review_quote"] = str(q.get("best_quote", ""))[:150]
            log.debug(
                "[E1]  %-30s  quality=%.2f  best_quote='%s'",
                r["name"], r["review_quality_score"], r["best_review_quote"][:60],
            )

        log.info("[E1] quality scores assigned for %d / %d restaurants", len(quality_map), len(slim))
        return candidates_with_reviews
    except Exception as exc:
        log.warning("[E1] LLM failed (%s) — using default quality scores", exc)
        for r in candidates_with_reviews:
            r["review_quality_score"] = 0.5
            r["best_review_quote"] = ""
        return candidates_with_reviews


# ── Step E1 — Agent A: review quality filter (LLM) ──────────────────────────

async def _quality_filter_reviews(candidates_with_reviews: list[dict]) -> list[dict]:
    """Agent A: Score each review by quality/depth/informativeness. Filter low-quality.
    Returns candidates with added review_quality_score and best_review_quote fields.
    """
    # Build slim payload with all reviews
    slim = [
        {
            "place_id":            r["place_id"],
            "name":                r["name"],
            "google_reviews":      r.get("google_reviews", [])[:5],
            "tripadvisor_reviews": r.get("tripadvisor_reviews", [])[:5],
            "yelp_reviews":        r.get("yelp_reviews", [])[:5],
        }
        for r in candidates_with_reviews
    ]
    log.info("[E1] quality_filter: scoring reviews for %d restaurants", len(slim))
    try:
        raw = await _llm(
            name="review_quality_agent",
            instruction=(
                "You are a review quality analyst. Score reviews by how useful they are to someone "
                "deciding where to eat. High-quality reviews name specific dishes, describe flavors, "
                "mention service details, and cover multiple aspects. Low-quality reviews are vague "
                "(\"Good food\", \"Nice place\"). Reply with ONLY a JSON array, no extra text."
            ),
            prompt=(
                "For each restaurant, score the overall review quality and extract the single most "
                "informative quote. Return a JSON array with:\n"
                "  place_id          : string (same as input)\n"
                "  quality_score     : float 0.0–1.0 (average quality of reviews)\n"
                "                      Score each review on: specificity (names dishes/details 30%),\n"
                "                      depth (>50 words, multi-aspect 25%), informativeness (actionable 25%),\n"
                "                      consistency with rating (10%), apparent recency (10%)\n"
                "  best_quote        : string — the single most informative sentence from ALL reviews.\n"
                "                      Pick a sentence that would help someone decide to go there.\n"
                "                      Keep it under 120 characters. Use the original language.\n"
                "  low_quality_count : integer — how many reviews scored below 0.3\n\n"
                f"Restaurants:\n{json.dumps(slim, ensure_ascii=False)}"
            ),
        )
        quality_list: list[dict] = _parse_json(raw)
        quality_map = {q["place_id"]: q for q in quality_list if "place_id" in q}

        # Merge quality data back into candidates
        for r in candidates_with_reviews:
            pid = r["place_id"]
            q = quality_map.get(pid, {"quality_score": 0.5, "best_quote": "", "low_quality_count": 0})
            r["review_quality_score"] = max(0.0, min(1.0, float(q.get("quality_score", 0.5))))
            r["best_review_quote"] = str(q.get("best_quote", ""))[:150]
            log.debug(
                "[E1]  %-30s  quality=%.2f  best_quote='%s'",
                r["name"], r["review_quality_score"], r["best_review_quote"][:60],
            )

        log.info("[E1] quality scores assigned for %d / %d restaurants", len(quality_map), len(slim))
        return candidates_with_reviews
    except Exception as exc:
        log.warning("[E1] LLM failed (%s) — using default quality scores", exc)
        for r in candidates_with_reviews:
            r["review_quality_score"] = 0.5
            r["best_review_quote"] = ""
        return candidates_with_reviews


# ── Step E2 — extract_signals (LLM, single batch call) ───────────────────────

async def _extract_signals(candidates_with_reviews: list[dict]) -> dict[str, dict]:
    """One LLM call: extract structured signals from all reviews. LLM reads, never ranks."""
    # Trim to 3 reviews per source to save tokens
    slim = [
        {
            "place_id":            r["place_id"],
            "name":                r["name"],
            "google_reviews":      r.get("google_reviews", [])[:3],
            "tripadvisor_reviews": r.get("tripadvisor_reviews", [])[:3],
            "yelp_reviews":        r.get("yelp_reviews", [])[:3],
        }
        for r in candidates_with_reviews
    ]
    log.info("[E2] extract_signals: analysing reviews for %d restaurants", len(slim))
    try:
        raw = await _llm(
            name="signal_agent",
            instruction=(
                "You are a review analyst. Extract structured signals from restaurant reviews. "
                "Be objective — negative reviews matter as much as positive ones. "
                "Reply with ONLY a JSON array, no extra text."
            ),
            prompt=(
                "For each restaurant return a JSON object with:\n"
                "  place_id         : string (same as input)\n"
                "  sentiment_score  : float 0.0–1.0 (penalise inconsistency across sources)\n"
                "  atmosphere_tags  : string array — observed atmosphere from reviews\n"
                "                     (only use: romantic, intimate, cozy, noisy, bustling, lively,\n"
                "                      quiet, formal, casual, family-friendly, quick, outdoor, trendy, traditional)\n"
                "  service_score    : float 1.0–5.0\n"
                "  value_score      : float 1.0–5.0\n"
                "  red_flags        : string array — concrete negatives cited in reviews (empty if none)\n\n"
                f"Restaurants:\n{json.dumps(slim, ensure_ascii=False)}"
            ),
        )
        signals_list: list[dict] = _parse_json(raw)
        signals_map = {s["place_id"]: s for s in signals_list if "place_id" in s}

        for pid, s in signals_map.items():
            name = next((r["name"] for r in candidates_with_reviews if r["place_id"] == pid), pid)
            log.debug(
                "[E2]  %-30s  sentiment=%.2f  service=%.1f  value=%.1f  atm=%s  flags=%s",
                name,
                s.get("sentiment_score", 0),
                s.get("service_score", 0),
                s.get("value_score", 0),
                s.get("atmosphere_tags", []),
                s.get("red_flags", []),
            )
        log.info("[E2] signals extracted for %d / %d restaurants", len(signals_map), len(slim))
        return signals_map
    except Exception as exc:
        log.warning("[E2] LLM failed (%s) — using default neutral signals for all", exc)
        return {r["place_id"]: _default_signal(r["place_id"]) for r in candidates_with_reviews}


def _default_signal(place_id: str) -> dict:
    return {"place_id": place_id, "sentiment_score": 0.5, "atmosphere_tags": [],
            "service_score": 3.0, "value_score": 3.0, "red_flags": []}


# ── Step F — contextual_rank (Python, deterministic) ─────────────────────────

def _score_and_rank(
    candidates: list[dict],
    signals: dict[str, dict],
    mood_prefs: dict,
    price_level: int,
    top_n: int = 5,
) -> list[dict]:
    """
    Deterministic formula — Python only, no LLM.

    final = base + quality + distance_bonus + mood_bonus + budget_fit - penalty
      base           = rating × log10(total_ratings + 1)
      quality        = review_quality_score × 3 + sentiment_score × 2
      distance_bonus = max(0, 1 - d_km / 5) × 2
      mood_bonus     = vibe keyword overlap × 1.5  +  boolean pref matches × 1.0 each
      budget_fit     = 1.0 if price matches else 0
      penalty        = len(red_flags) × 0.4
    """
    vibe_set = {w.lower() for w in mood_prefs.get("vibe_keywords", [])}
    log.info("[F] score_and_rank: scoring %d candidates  |  vibe_keywords=%s", len(candidates), list(vibe_set))

    scored = []
    for r in candidates:
        sig = signals.get(r.get("place_id", ""), _default_signal(r.get("place_id", "")))
        atm = {t.lower() for t in sig.get("atmosphere_tags", [])}

        base    = r.get("rating", 0) * math.log10(r.get("total_ratings", 1) + 1)

        # Review quality (from Agent A) + sentiment (from signal extraction)
        quality = r.get("review_quality_score", 0.5) * 3.0 + sig.get("sentiment_score", 0.5) * 2.0

        # Distance bonus: closer is better (max 2 points at 0m, 0 points at 5km+)
        distance_km = r.get("distance_m", 0) / 1000.0
        distance_bonus = max(0, 1.0 - distance_km / MAX_DISTANCE_KM) * 2.0

        # Mood matching
        bonus = len(vibe_set & atm) * 1.5
        if mood_prefs.get("prefer_quiet")   and "quiet"   in atm: bonus += 1.0
        if mood_prefs.get("prefer_fast")    and "quick"   in atm: bonus += 1.0
        if mood_prefs.get("prefer_formal")  and "formal"  in atm: bonus += 1.0
        if mood_prefs.get("prefer_outdoor") and "outdoor" in atm: bonus += 1.0

        # Budget fit
        budget_fit = 1.0 if r.get("price_level", price_level) == price_level else 0.0

        penalty = len(sig.get("red_flags", [])) * 0.4
        final   = base + quality + distance_bonus + bonus + budget_fit - penalty

        log.debug(
            "[F]   %-30s  base=%.2f  quality=%.2f  dist_bonus=%.2f  mood=%.2f  budget=%.1f  penalty=%.2f  → TOTAL=%.2f",
            r["name"], base, quality, distance_bonus, bonus, budget_fit, penalty, final,
        )
        scored.append((final, r))

    scored.sort(key=lambda x: x[0], reverse=True)
    top = [r for _, r in scored[:top_n]]

    log.info(
        "[F] top %d: %s",
        top_n,
        " > ".join(f"{r['name']} ({s:.2f})" for s, r in scored[:top_n]),
    )
    return top


# ── Step G — enrich_top5 (paralelo: 1 LLM call por restaurante) ──────────────

# Emoji mapping for food tags
_TAG_EMOJIS = {
    "pizza": "🍕", "sushi": "🍣", "burgers": "🍔", "burger": "🍔",
    "paella": "🍚", "tacos": "🌮", "healthy": "🥗", "vegan": "🥑",
    "italian": "🍝", "asian": "🥢", "tapas": "🍢",
    "date": "🕯️", "romantic": "🕯️", "casual": "😎", "quick": "⚡",
    "family": "👨👩👧👦", "celebration": "🎉", "outdoor": "🌳",
    "trendy": "✨", "traditional": "🏛️", "value": "💰",
}


def _add_tag_emojis(tags: list[str]) -> list[str]:
    """Prepend food/mood emojis to tags."""
    result = []
    for tag in tags:
        key = tag.lower().strip()
        emoji = _TAG_EMOJIS.get(key, "")
        result.append(f"{emoji} {tag}".strip() if emoji else tag)
    return result


_ENRICH_INSTRUCTION = (
    "You write short, honest restaurant copy for a recommendation app in Valencia, Spain. "
    "Ground every claim in the provided signals — never invent attributes not in the data. "
    "Reply with ONLY a JSON object, no extra text."
)

_ENRICH_FIELDS = """\
Return a JSON object with ALL these fields:
  id           : same as place_id
  name         : same as input
  priceLevel   : integer 1–3 (same as price_level)
  rating       : float (same as input)
  reviewsCount : integer (same as total_ratings)
  address      : same as input
  phone        : same as input
  photoUrl     : same as photo_url
  lat          : float (same as input)
  lng          : float (same as input)
  distanceM    : integer (same as distance_m)
  bestReviewQuote : same as best_review_quote
  reviewQualityScore : float (same as review_quality_score)
  tagline      : 5–8 words highlighting the strongest attribute
  why          : 1–2 sentences grounded in atmosphere_tags and sentiment_score;
                 mention a red_flag honestly if it affects this mood
  tags         : 3–5 tags chosen ONLY from:
                 [pizza, sushi, burgers, paella, tacos, healthy, vegan, italian, asian,
                  date, casual, quick, family, celebration, tapas, romantic, outdoor,
                  trendy, traditional, value]"""


async def _enrich_one(r: dict, signals: dict[str, dict], mood: str) -> dict:
    """One LLM call for a single restaurant."""
    place_id = r.get("place_id", "")
    sig = signals.get(place_id, {})
    payload = {
        "place_id":        place_id,
        "name":            r.get("name"),
        "address":         r.get("address", ""),
        "phone":           r.get("phone", ""),
        "photo_url":       r.get("photo_url") or f"https://picsum.photos/seed/{place_id}/800/600",
        "rating":          r.get("rating"),
        "total_ratings":   r.get("total_ratings"),
        "price_level":     r.get("price_level"),
        "lat":             r.get("lat"),
        "lng":             r.get("lng"),
        "distance_m":      r.get("distance_m", 0),
        "review_quality_score": r.get("review_quality_score", 0.5),
        "best_review_quote": r.get("best_review_quote", ""),
        "atmosphere_tags": sig.get("atmosphere_tags", []),
        "red_flags":       sig.get("red_flags", []),
        "sentiment_score": sig.get("sentiment_score", 0.5),
    }
    try:
        raw = await _llm(
            name=f"enrich:{r.get('name', place_id)[:20]}",
            instruction=_ENRICH_INSTRUCTION,
            prompt=(
                f"User mood: '{mood}'\n\n"
                f"{_ENRICH_FIELDS}\n\n"
                f"Restaurant:\n{json.dumps(payload, ensure_ascii=False)}"
            ),
        )
        result = _parse_json(raw)
        # _parse_json puede devolver lista o dict — normalizar a dict
        if isinstance(result, list) and result:
            result = result[0]
        # Add emoji tags
        result["tags"] = _add_tag_emojis(result.get("tags", []))
        # Ensure new fields are present
        result.setdefault("distanceM", r.get("distance_m", 0))
        result.setdefault("bestReviewQuote", r.get("best_review_quote", ""))
        result.setdefault("reviewQualityScore", r.get("review_quality_score", 0.5))
        log.debug("[G]   %-30s  tagline='%s'  tags=%s", result.get("name"), result.get("tagline"), result.get("tags"))
        return result
    except Exception as exc:
        log.warning("[G] LLM failed for %s (%s) — fallback", r.get("name"), exc)
        return {
            "id":           place_id,
            "name":         r.get("name"),
            "priceLevel":   r.get("price_level", 2),
            "rating":       r.get("rating", 0),
            "reviewsCount": r.get("total_ratings", 0),
            "address":      r.get("address", ""),
            "phone":        r.get("phone", ""),
            "photoUrl":     r.get("photo_url") or f"https://picsum.photos/seed/{place_id}/800/600",
            "tagline":      r.get("name", ""),
            "why":          "",
            "tags":         [],
            "lat":          r.get("lat", 0),
            "lng":          r.get("lng", 0),
        }


async def _enrich_top5(top5: list[dict], signals: dict[str, dict], mood: str) -> list[dict]:
    """N LLM calls in parallel (one per restaurant) — la más lenta marca el tiempo total."""
    log.info("[G] enrich_top5: %d llamadas LLM en paralelo para %s",
             len(top5), [r["name"] for r in top5])
    results = await asyncio.gather(*[_enrich_one(r, signals, mood) for r in top5])
    log.info("[G] enrichment done — %d items returned", len(results))
    return list(results)


# ── Orchestrator ──────────────────────────────────────────────────────────────

async def recommend(
    category: str,
    mood: str,
    price_level: int,
    lat: float,
    lng: float,
) -> list[dict]:
    t_total = time.perf_counter()
    timings: dict[str, float] = {}
    _llm_timings.clear()  # resetear registro de llamadas LLM para este request

    log.info("=" * 60)
    log.info("REQUEST  category='%s'  mood='%s'  price=%d  lat=%.4f  lng=%.4f",
             category, mood, price_level, lat, lng)
    log.info("=" * 60)

    # A: Find places — direct API call, no LLM
    t = time.perf_counter()
    log.info("[A] search_places ...")
    raw = await search_places(category, lat, lng, price_level)
    candidates = raw.get("restaurants", [])
    timings["A_search_places"] = time.perf_counter() - t
    log.info("[A] search_places: %d candidates in %.2fs", len(candidates), timings["A_search_places"])
    for r in candidates:
        log.debug("[A]   %s  rating=%.1f  price=%d  reviews=%d  distance=%dm",
                  r["name"], r.get("rating", 0), r.get("price_level", 0),
                  r.get("total_ratings", 0), r.get("distance_m", 0))

    # B: Deterministic pre-filter and coarse ranking (now includes distance cutoff)
    t = time.perf_counter()
    log.info("[B] pre_filter ...")
    candidates = _pre_filter(candidates, price_level)
    timings["B_pre_filter"] = time.perf_counter() - t
    log.debug("[B] done in %.2fs", timings["B_pre_filter"])

    # C + D: Fetch reviews AND translate mood in parallel
    t = time.perf_counter()
    log.info("[C+D] fetch_reviews + translate_mood in parallel ...")
    with_reviews, mood_prefs = await asyncio.gather(
        _fetch_reviews(candidates),
        _translate_mood(mood),
    )
    timings["CD_reviews_and_mood"] = time.perf_counter() - t
    log.info("[C+D] parallel phase done in %.2fs", timings["CD_reviews_and_mood"])

    # E1: Agent A — score review quality, extract best quote
    t = time.perf_counter()
    log.info("[E1] quality_filter_reviews ...")
    with_reviews = await _quality_filter_reviews(with_reviews)
    timings["E1_quality_filter"] = time.perf_counter() - t
    log.debug("[E1] done in %.2fs", timings["E1_quality_filter"])

    # E2 + F + G: paralelizar señales y enriquecimiento
    # ─────────────────────────────────────────────────────────────────────────
    # Pre-ranking sin signals para obtener los candidatos ordenados (instantáneo)
    t = time.perf_counter()
    neutral_signals = {r["place_id"]: _default_signal(r["place_id"]) for r in with_reviews}
    top_pre = _score_and_rank(with_reviews, neutral_signals, mood_prefs, price_level, top_n=len(with_reviews))
    timings["F_score_and_rank_pre"] = time.perf_counter() - t
    log.debug("[F-pre] done in %.4fs  order=%s", timings["F_score_and_rank_pre"],
              [r["name"] for r in top_pre])

    # E2 + G en paralelo:
    #   E2 → signals reales de TODOS los candidatos
    #   G  → enriquece los top-pre rankeados
    # Al terminar: re-rank con signals reales y reordenar en memoria.
    t = time.perf_counter()
    log.info("[E2+G] extract_signals + enrich_top5 in parallel ...")
    signals, enriched_all = await asyncio.gather(
        _extract_signals(with_reviews),
        _enrich_top5(top_pre, neutral_signals, mood),
    )
    timings["E2G_parallel"] = time.perf_counter() - t
    log.info("[E2+G] parallel phase done in %.2fs", timings["E2G_parallel"])

    # F final — re-rank con signals reales y recortar top5 (instantáneo)
    t = time.perf_counter()
    top5_final = _score_and_rank(with_reviews, signals, mood_prefs, price_level)
    timings["F_rerank"] = time.perf_counter() - t

    # Reordenar resultado en memoria — sin ninguna llamada LLM extra
    enriched_map = {item["id"]: item for item in enriched_all}
    result = [enriched_map[r["place_id"]] for r in top5_final if r["place_id"] in enriched_map]
    log.info("[G] resultado reordenado en memoria — top5=%s", [r.get("name") for r in result])

    total_elapsed = time.perf_counter() - t_total
    timings["TOTAL"] = total_elapsed

    # ── TIMING SUMMARY ────────────────────────────────────────────────────────
    log.info("=" * 60)
    log.info("LLAMADAS LLM")
    log.info("=" * 60)
    total_llm_time = sum(c["elapsed"] for c in _llm_timings)
    for i, c in enumerate(_llm_timings, 1):
        pct_of_total = (c["elapsed"] / total_elapsed * 100) if total_elapsed > 0 else 0
        log.info(
            "  #%d %-16s  %5.2fs  (%4.1f%% del total)  tokens in=%-5s out=%-5s total=%s",
            i, c["name"], c["elapsed"], pct_of_total,
            c["tokens_in"], c["tokens_out"], c["tokens_total"],
        )
    log.info("  %-18s  %5.2fs  (%4.1f%% del total)", "TOTAL LLM",
             total_llm_time, (total_llm_time / total_elapsed * 100) if total_elapsed > 0 else 0)
    log.info("=" * 60)
    log.info("PIPELINE STEPS")
    log.info("=" * 60)
    step_labels = {
        "A_search_places":     "[A] search_places       (Google API)",
        "B_pre_filter":        "[B] pre_filter          (Python)",
        "CD_reviews_and_mood": "[C+D] reviews + mood    (parallel: APIs + LLM)",
        "F_score_and_rank":    "[F] pre_rank            (Python, sin signals)",
        "EG_parallel":         "[E+G] signals + enrich  (parallel: LLM + N×LLM)",
        "F_rerank":            "[F] re_rank             (Python, con signals)",
    }
    slowest_key = max((k for k in timings if k != "TOTAL"), key=lambda k: timings[k])
    for key, label in step_labels.items():
        secs = timings.get(key, 0.0)
        pct = (secs / total_elapsed * 100) if total_elapsed > 0 else 0
        bar = "█" * int(pct / 5)
        marker = "  ◄ SLOWEST" if key == slowest_key else ""
        log.info("  %-42s  %5.2fs  (%4.1f%%)  %s%s", label, secs, pct, bar, marker)
    log.info("  %-42s  %5.2fs  (100.0%%)", "TOTAL", total_elapsed)
    log.info("=" * 60)
    log.info("DONE  total=%.2fs  results=%d", total_elapsed, len(result))
    log.info("=" * 60)
    return result
