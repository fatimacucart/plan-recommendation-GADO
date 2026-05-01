import os
from typing import Optional

from dotenv import load_dotenv
load_dotenv()

from fastapi import FastAPI, HTTPException, Request
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel
from supabase import create_client, Client

from pipeline import recommend

app = FastAPI(title="Plan Recommendation API")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)

# ── Supabase client ──────────────────────────────────────────────────────────

_supabase: Optional[Client] = None

def get_supabase() -> Client:
    global _supabase
    if _supabase is None:
        url = os.getenv("SUPABASE_URL", "")
        key = os.getenv("SUPABASE_ANON_KEY", "")
        if not url or not key:
            raise HTTPException(status_code=500, detail="Supabase not configured")
        _supabase = create_client(url, key)
    return _supabase


def _get_voter_id(request: Request) -> str:
    """
    Build a stable anonymous voter ID from the client IP + User-Agent.
    This ensures uniqueness without requiring login.
    """
    import hashlib
    forwarded = request.headers.get("x-forwarded-for")
    ip = forwarded.split(",")[0].strip() if forwarded else (request.client.host if request.client else "unknown")
    ua = request.headers.get("user-agent", "")
    raw = f"{ip}:{ua}"
    return hashlib.sha256(raw.encode()).hexdigest()[:16]


# ── Recommend ────────────────────────────────────────────────────────────────

class RecommendRequest(BaseModel):
    category: str
    mood: str
    priceLevel: int
    lat: float
    lng: float


@app.post("/recommend")
async def recommend_endpoint(req: RecommendRequest):
    try:
        results = await recommend(
            category=req.category,
            mood=req.mood,
            price_level=req.priceLevel,
            lat=req.lat,
            lng=req.lng,
        )
        return {"top": results}
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


# ── Voting ───────────────────────────────────────────────────────────────────

class VoteRequest(BaseModel):
    restaurant_id: str
    vote: int  # 1 = like, -1 = dislike


@app.post("/vote")
async def vote_endpoint(req: VoteRequest, request: Request):
    """
    Cast a like (+1) or dislike (-1) vote for a restaurant.
    Uses a hashed IP+UA fingerprint to enforce one vote per restaurant per user.
    Voting again with the same value toggles the vote off.
    """
    if req.vote not in (1, -1):
        raise HTTPException(status_code=400, detail="vote must be 1 or -1")

    voter_id = _get_voter_id(request)
    sb = get_supabase()

    # Check for existing vote
    existing = (
        sb.table("place_votes")
        .select("id, vote")
        .eq("place_id", req.restaurant_id)
        .eq("voter_id", voter_id)
        .execute()
    )

    if existing.data and len(existing.data) > 0:
        row = existing.data[0]
        if row["vote"] == req.vote:
            # Same vote again → toggle off (remove vote)
            sb.table("place_votes").delete().eq("id", row["id"]).execute()
            return {"status": "removed", "vote": 0}
        else:
            # Different vote → update
            sb.table("place_votes").update({"vote": req.vote}).eq("id", row["id"]).execute()
            return {"status": "updated", "vote": req.vote}
    else:
        # New vote
        sb.table("place_votes").insert({
            "place_id": req.restaurant_id,
            "voter_id": voter_id,
            "vote": req.vote,
        }).execute()
        return {"status": "created", "vote": req.vote}


@app.get("/votes/{restaurant_id}")
async def get_votes(restaurant_id: str, request: Request):
    """Get vote counts and the current user's vote for a restaurant."""
    voter_id = _get_voter_id(request)
    sb = get_supabase()

    all_votes = (
        sb.table("place_votes")
        .select("vote, voter_id")
        .eq("place_id", restaurant_id)
        .execute()
    )

    likes = sum(1 for v in all_votes.data if v["vote"] == 1)
    dislikes = sum(1 for v in all_votes.data if v["vote"] == -1)
    user_vote = 0
    for v in all_votes.data:
        if v["voter_id"] == voter_id:
            user_vote = v["vote"]
            break

    return {"likes": likes, "dislikes": dislikes, "userVote": user_vote}


@app.post("/votes/batch")
async def get_votes_batch(body: dict, request: Request):
    """Get vote counts for multiple restaurant IDs at once."""
    voter_id = _get_voter_id(request)
    sb = get_supabase()
    ids = body.get("ids", [])

    if not ids:
        return {"votes": {}}

    all_votes = (
        sb.table("place_votes")
        .select("place_id, vote, voter_id")
        .in_("place_id", ids)
        .execute()
    )

    result = {}
    for rid in ids:
        rv = [v for v in all_votes.data if v["place_id"] == rid]
        likes = sum(1 for v in rv if v["vote"] == 1)
        dislikes = sum(1 for v in rv if v["vote"] == -1)
        user_vote = 0
        for v in rv:
            if v["voter_id"] == voter_id:
                user_vote = v["vote"]
                break
        result[rid] = {"likes": likes, "dislikes": dislikes, "userVote": user_vote}

    return {"votes": result}


@app.get("/health")
async def health():
    return {"status": "ok"}
