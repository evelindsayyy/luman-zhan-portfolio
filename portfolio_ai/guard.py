# -*- coding: utf-8 -*-

"""
The chat's limits, checked before any model call.

Two kinds of check:

- ``refusal_for`` looks at one conversation: question length, questions per
  chat, and the size of the whole history. A refusal is sent back as an
  ordinary assistant reply, so the visitor reads why and nothing is billed.
- ``RateLimiter`` counts questions per visitor and per IP over the last hour.
  Over the limit, the API answers 429, which the chat page turns into
  "try again in about an hour".

The rate limiter keeps its counts in memory. Vercel may run several copies of
the API and restarts them when idle, so the limit is approximate: a visitor
may get a few more questions than the number in chat-limits.json. That is
acceptable here: a reply costs about $0.0001 and an AWS budget alert backs it
up. An exact limit would need a shared store such as Redis.
"""

import collections
import ipaddress
import re
import time
import typing as T

from .config import ChatLimits

FINGERPRINT_MAX_CHARS = 64
_NOT_FINGERPRINT = re.compile(r"[^A-Za-z0-9]")


def _text_of(message: dict) -> str:
    return "".join(block.get("text", "") for block in message.get("content", []))


def refusal_for(messages: list[dict], limits: ChatLimits) -> str | None:
    """The reason to refuse this conversation, or None if it may go ahead."""
    if not messages or messages[-1].get("role") != "user":
        return "Please type a question."
    if len(_text_of(messages[-1])) > limits.max_message_chars:
        return f"That question is a bit long. Please keep it under {limits.max_message_chars:,} characters."
    questions = sum(1 for m in messages if m.get("role") == "user")
    if questions > limits.max_questions:
        return (
            f"This chat has reached its {limits.max_questions}-question limit. "
            "Start a new chat to keep asking."
        )
    if sum(len(_text_of(m)) for m in messages) > limits.max_history_chars:
        return "This chat has grown too long. Start a new chat to keep asking."
    return None


def client_ip(headers: T.Mapping[str, str], peer: str | None) -> str:
    """
    The visitor's IP, as the key the per-IP limit counts. Vercel sets
    x-real-ip and overwrites x-forwarded-for, so neither can be forged from
    the browser there; the peer address is the fallback for local runs.
    """
    real_ip = headers.get("x-real-ip", "").strip()
    forwarded = headers.get("x-forwarded-for", "").split(",")[0].strip()
    return _network_key(real_ip or forwarded or peer or "unknown")


def _network_key(ip: str) -> str:
    """IPv6 addresses collapse to their /64: one client usually owns the whole block."""
    try:
        address = ipaddress.ip_address(ip)
    except ValueError:
        return ip
    if address.version == 6:
        return str(ipaddress.ip_network(f"{address}/64", strict=False))
    return ip


def visitor_id(headers: T.Mapping[str, str]) -> str:
    """The browser fingerprint the chat page sends, cut to a short safe key."""
    raw = headers.get("x-client-fingerprint", "")
    return _NOT_FINGERPRINT.sub("", raw)[:FINGERPRINT_MAX_CHARS] or "none"


class SlidingWindow:
    """Counts hits per key over the last ``window_s`` seconds."""

    def __init__(
        self,
        limit: int,
        window_s: float,
        clock: T.Callable[[], float] = time.monotonic,
        max_keys: int = 10_000,
    ):
        self.limit = limit
        self.window_s = window_s
        self.clock = clock
        self.max_keys = max_keys
        self._hits: dict[str, collections.deque[float]] = {}

    def _recent(self, key: str, now: float) -> collections.deque[float]:
        hits = self._hits.get(key, collections.deque())
        while hits and hits[0] <= now - self.window_s:
            hits.popleft()
        return hits

    def remaining(self, key: str) -> int:
        return max(0, self.limit - len(self._recent(key, self.clock())))

    def record(self, key: str) -> None:
        now = self.clock()
        if key not in self._hits and len(self._hits) >= self.max_keys:
            self._drop_idle(now)
        hits = self._recent(key, now)
        hits.append(now)
        self._hits[key] = hits

    def _drop_idle(self, now: float) -> None:
        """
        Make room for one more key: forget keys with no hit inside the window,
        then, if every key is still active, the ones whose last hit is oldest.
        """
        active = {k: h for k, h in self._hits.items() if h and h[-1] > now - self.window_s}
        if len(active) >= self.max_keys:
            newest_first = sorted(active, key=lambda k: active[k][-1], reverse=True)
            active = {k: active[k] for k in newest_first[: self.max_keys - 1]}
        self._hits = active

    def tracked_keys(self) -> int:
        return len(self._hits)


class RateLimiter:
    """Questions per hour, per visitor (IP plus fingerprint) and per IP."""

    WINDOW_S = 3600

    def __init__(self, limits: ChatLimits, clock: T.Callable[[], float] = time.monotonic):
        self.per_visitor = SlidingWindow(limits.visitor_per_hour, self.WINDOW_S, clock)
        self.per_ip = SlidingWindow(limits.ip_per_hour, self.WINDOW_S, clock)

    def allow(self, ip: str, visitor: str) -> bool:
        """True, and counted, if both quotas have room; a refusal counts nothing."""
        visitor_key = f"{ip}|{visitor}"
        if self.per_visitor.remaining(visitor_key) == 0 or self.per_ip.remaining(ip) == 0:
            return False
        self.per_visitor.record(visitor_key)
        self.per_ip.record(ip)
        return True
