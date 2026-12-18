import json
import os
import re
from collections import deque
from threading import Lock
from time import monotonic

import httpx
from fastapi import HTTPException

from schemas import Review

URL = "https://generativelanguage.googleapis.com/v1beta/models/gemini-3.1-flash-lite:generateContent"

# Only these words can leave the server. Never send the original complaint.
WORDS = set("""
ac hvac air conditioner cooling hot cold centralized noisy noise fan light lights switch
electricity power socket wire wiring sparks sparking smoke burning smell shock outage
water pipe tap toilet sink leak leaking flood flooded flooding drain clogged blocked
ceiling door lock lift elevator wall broken stuck dirty cleaning garbage trash
not no working stopped slow intermittent urgent minor severe dangerous overflow
clean dust dusty mess stain spill odour odor sewage pest pests cockroach rat rats insect termite
room bathroom washroom kitchen balcony corridor lobby parking stairs window glass floor tile roof
bulb fuse tube geyser heater shower flush faucet tank pump gas seepage damp mould mold paint
repair fix damage damaged crack cracked loose fallen missing jammed tripping flicker flickering
""".split())


def base(word):
    """Reduce simple word forms so "leaks", "leaked" and "cleaning" match their list word."""
    if word in WORDS:
        return word
    for ending in ("ing", "ed", "es", "s"):
        stem = word[:-len(ending)]
        if word.endswith(ending) and len(stem) > 2:
            if stem in WORDS:
                return stem
            if stem + "e" in WORDS:
                return stem + "e"
    return None


# The demo runs one API process. Limit calls across all managers.
calls = deque()
lock = Lock()


def check_limit():
    with lock:
        now = monotonic()
        while calls and calls[0] <= now - 60:
            calls.popleft()
        if len(calls) >= 5:
            raise HTTPException(429, "AI limit reached. Choose manually or retry in a minute.")
        calls.append(now)


def suggest(title, description):
    key = os.getenv("GEMINI_API_KEY")
    if not key:
        raise HTTPException(503, "AI is not configured. Choose the fields manually.")

    words = re.findall(r"[a-z]+", (title + " " + description).lower())
    keywords = [kept for kept in map(base, words) if kept][:40]
    if not keywords:
        raise HTTPException(400, "Too few maintenance details. Choose the fields manually.")

    check_limit()
    prompt = (
        "Suggest a maintenance category and priority from these keywords. "
        "Use High for possible hazards. Return only JSON matching this schema: "
        + json.dumps(Review.model_json_schema()) + "\nKeywords: " + " ".join(keywords)
    )
    try:
        response = httpx.post(
            URL,
            headers={"x-goog-api-key": key},
            json={
                "contents": [{"parts": [{"text": prompt}]}],
                "generationConfig": {"responseMimeType": "application/json", "maxOutputTokens": 512},
            },
            timeout=8,
        )
        response.raise_for_status()
        text = response.json()["candidates"][0]["content"]["parts"][0]["text"]
        return Review.model_validate_json(text)
    except (httpx.HTTPError, ValueError, KeyError, IndexError, TypeError):
        raise HTTPException(503, "AI unavailable. Choose the fields manually.") from None
