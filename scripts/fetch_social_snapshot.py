"""Build the bundled Social Media demo snapshot from Xquik.

Usage (PowerShell):
    $env:XQUIK_API_KEY = "..."   # never commit the key
    python scripts/fetch_social_snapshot.py

Output: data/social_demo.json
The website never contains API keys. At runtime the Social Media view can use
this bundled snapshot (default) or fetch live data with credentials entered
by the user in the browser / local proxy.
"""
from __future__ import annotations

import argparse
import html
import json
import os
import sys
import urllib.error
import urllib.parse
import urllib.request
from datetime import datetime, timezone
from email.utils import parsedate_to_datetime
from pathlib import Path


ROOT = Path(__file__).resolve().parents[1]
DEFAULT_OUT = ROOT / "data" / "social_demo.json"
DEFAULT_BASE = "https://xquik.com/api/v1"

ACCOUNTS = [
    {
        "id": "billackman",
        "handle": "BillAckman",
        "name": "Bill Ackman",
        "role": "Pershing Square · CEO",
        "focus": "Activist investor",
        "color": "#0a479f",
        "initials": "BA",
    },
    {
        "id": "honghao",
        "handle": "HAOHONG_CFA",
        "name": "洪灝 Hong Hao",
        "role": "经济学家 · CFA",
        "focus": "China & global macro",
        "color": "#006b73",
        "initials": "HH",
    },
    {
        "id": "trump",
        "handle": "realDonaldTrump",
        "name": "Donald J. Trump",
        "role": "美国总统",
        "focus": "Policy & macro",
        "color": "#704610",
        "initials": "DT",
    },
    {
        "id": "elonmusk",
        "handle": "elonmusk",
        "name": "Elon Musk",
        "role": "Tesla · SpaceX · xAI",
        "focus": "Technology & AI",
        "color": "#6333a0",
        "initials": "EM",
    },
    {
        "id": "howardmarks",
        "handle": "hmarksofficial",
        "name": "Howard Marks",
        "role": "Oaktree · Co-Chairman & Co-Founder",
        "focus": "Long-term investing · Risk",
        "color": "#9b4700",
        "initials": "HM",
    },
]


def number_or_none(value):
    if value is None or value == "":
        return None
    try:
        return int(float(value))
    except (TypeError, ValueError):
        return None


def get_json(base: str, path: str, api_key: str, params: dict | None = None, timeout: int = 60):
    url = base.rstrip("/") + path
    if params:
        url += "?" + urllib.parse.urlencode(params)
    request = urllib.request.Request(
        url,
        headers={
            "x-api-key": api_key,
            "Accept": "application/json",
            "User-Agent": "market-panel-demo-snapshot/1.0",
        },
    )
    try:
        with urllib.request.urlopen(request, timeout=timeout) as response:
            return json.loads(response.read().decode("utf-8", errors="replace"))
    except urllib.error.HTTPError as error:
        detail = error.read(300).decode("utf-8", errors="replace")
        raise RuntimeError(f"Xquik {path} returned HTTP {error.code}: {detail}") from error


def normalize_tweet(tweet: dict, account: dict, handle: str) -> dict:
    raw_date = str(tweet.get("createdAt") or "")
    try:
        created = parsedate_to_datetime(raw_date).astimezone(timezone.utc)
        created_at = created.isoformat(timespec="seconds").replace("+00:00", "Z")
    except (TypeError, ValueError):
        created_at = raw_date
    text = html.unescape(str(tweet.get("text") or ""))
    author = tweet.get("author") or {}
    media_urls = [
        str(item.get("mediaUrl"))
        for item in (tweet.get("media") or [])
        if isinstance(item, dict) and item.get("mediaUrl")
    ][:4]
    tweet_id = str(tweet.get("id") or "")
    return {
        "id": tweet_id,
        "accountId": account["id"],
        "handle": handle,
        "authorName": author.get("name") or account["name"],
        "text": text,
        "createdAt": created_at,
        "url": tweet.get("url") or f"https://x.com/{handle}/status/{tweet_id}",
        "lang": tweet.get("lang") or "",
        "likeCount": number_or_none(tweet.get("likeCount")),
        "replyCount": number_or_none(tweet.get("replyCount")),
        "repostCount": number_or_none(tweet.get("retweetCount")),
        "viewCount": number_or_none(tweet.get("viewCount")),
        "isReply": bool(tweet.get("isReply", False)),
        "isRetweet": bool(tweet.get("isRetweet", False)),
        "mediaUrls": media_urls,
        "source": "snapshot",
    }


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--base-url", default=os.environ.get("XQUIK_BASE_URL", DEFAULT_BASE))
    parser.add_argument("--out", type=Path, default=DEFAULT_OUT)
    parser.add_argument("--limit", type=int, default=20)
    args = parser.parse_args()
    api_key = os.environ.get("XQUIK_API_KEY", "").strip()
    if not api_key:
        print("XQUIK_API_KEY is not set; nothing was changed.", file=sys.stderr)
        return 1

    accounts = []
    posts = []
    for account in ACCOUNTS:
        handle = account["handle"]
        profile = get_json(args.base_url, f"/x/users/{handle}", api_key)
        payload = get_json(
            args.base_url,
            f"/x/users/{handle}/tweets",
            api_key,
            {"pageSize": min(max(args.limit, 5), 100), "replies": "exclude", "retweets": "exclude"},
        )
        raw_tweets = [item for item in (payload.get("tweets") or []) if isinstance(item, dict)]
        normalized = [normalize_tweet(tweet, account, handle) for tweet in raw_tweets]
        deduped = {post["id"]: post for post in normalized}
        ordered = sorted(deduped.values(), key=lambda post: post["createdAt"], reverse=True)[: args.limit]
        posts.extend(ordered)
        accounts.append(
            {
                **account,
                "xUserId": str(profile.get("id") or ""),
                "xName": profile.get("name") or account["name"],
                "followers": number_or_none(profile.get("followers")),
                "following": number_or_none(profile.get("following")),
                "description": profile.get("description") or "",
                "verified": bool(profile.get("verified", False)),
            }
        )
        print(f"@{handle}: {len(ordered)} posts (profile followers={profile.get('followers')})")

    now = datetime.now(timezone.utc).isoformat(timespec="seconds").replace("+00:00", "Z")
    snapshot = {
        "meta": {
            "provider": "Xquik API",
            "snapshotOf": "Recent original posts from the four tracked X accounts",
            "fetchedAt": now,
            "perAccountLimit": args.limit,
            "accountCount": len(accounts),
            "postCount": len(posts),
            "note": "Bundled demonstration snapshot bundled with the GitHub Pages build. Live refresh fetches the same accounts with user-supplied credentials via Xquik or X Developer API.",
        },
        "accounts": accounts,
        "posts": posts,
    }
    args.out.parent.mkdir(parents=True, exist_ok=True)
    args.out.write_text(json.dumps(snapshot, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(f"Wrote {args.out} ({len(posts)} posts, {len(accounts)} accounts)")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
