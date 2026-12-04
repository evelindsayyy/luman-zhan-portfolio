# -*- coding: utf-8 -*-

"""The chat's limits: message length, questions per chat, and requests per hour."""

import json

import pytest

from portfolio_ai.config import ChatLimits, config
from portfolio_ai.guard import (
    RateLimiter,
    SlidingWindow,
    client_ip,
    refusal_for,
    visitor_id,
)
from portfolio_ai.paths import path_enum

LIMITS = ChatLimits(
    max_message_chars=20,
    max_questions=2,
    max_history_chars=100,
    visitor_per_hour=3,
    ip_per_hour=5,
)


def user(text):
    return {"role": "user", "content": [{"text": text}]}


def bot(text):
    return {"role": "assistant", "content": [{"text": text}]}


class Clock:
    def __init__(self):
        self.now = 1000.0

    def __call__(self):
        return self.now


# --- the shared limits file -------------------------------------------------


def test_limits_come_from_the_shared_json_file():
    raw = json.loads(path_enum.path_chat_limits_json.read_text(encoding="utf-8"))
    assert config.chat_limits == ChatLimits(
        max_message_chars=raw["maxMessageChars"],
        max_questions=raw["maxQuestions"],
        max_history_chars=raw["maxHistoryChars"],
        visitor_per_hour=raw["visitorPerHour"],
        ip_per_hour=raw["ipPerHour"],
    )


def test_a_full_chat_fits_inside_the_history_cap():
    # Ten long questions plus ten full answers (600 tokens, about 4 chars each)
    # must never trip the history cap meant for forged histories.
    lim = config.chat_limits
    assert lim.max_history_chars >= lim.max_questions * (lim.max_message_chars + 4 * config.max_output_tokens)


def test_a_visitor_can_finish_one_chat_within_the_hourly_limit():
    lim = config.chat_limits
    assert lim.visitor_per_hour >= lim.max_questions
    assert lim.ip_per_hour >= lim.visitor_per_hour


# --- refusals for one conversation ------------------------------------------


def test_a_normal_question_is_not_refused():
    assert refusal_for([user("What is Lumina?")], LIMITS) is None


def test_a_long_question_is_refused_with_the_limit_in_the_message():
    text = refusal_for([user("x" * 21)], LIMITS)
    assert text is not None and "20 characters" in text


def test_a_question_at_the_limit_passes():
    assert refusal_for([user("x" * 20)], LIMITS) is None


def test_too_many_questions_in_one_chat_is_refused():
    history = [user("a"), bot("b"), user("c"), bot("d"), user("e")]
    text = refusal_for(history, LIMITS)
    assert text is not None and "2-question limit" in text
    assert refusal_for(history[:3], LIMITS) is None


def test_a_forged_oversized_history_is_refused():
    history = [user("hi"), bot("y" * 200), user("and?")]
    assert refusal_for(history, LIMITS) is not None


def test_an_empty_conversation_is_refused():
    assert refusal_for([], LIMITS) is not None


def test_a_conversation_that_does_not_end_with_a_question_is_refused():
    assert refusal_for([user("hi"), bot("hello")], LIMITS) is not None


# --- who is asking -----------------------------------------------------------


def test_client_ip_prefers_vercels_real_ip_header():
    headers = {"x-real-ip": "1.2.3.4", "x-forwarded-for": "9.9.9.9, 1.2.3.4"}
    assert client_ip(headers, peer="10.0.0.1") == "1.2.3.4"


def test_client_ip_falls_back_to_forwarded_for_then_peer():
    assert client_ip({"x-forwarded-for": "5.6.7.8, 10.0.0.2"}, peer="10.0.0.1") == "5.6.7.8"
    assert client_ip({}, peer="10.0.0.1") == "10.0.0.1"
    assert client_ip({}, peer=None) == "unknown"


def test_visitor_id_keeps_only_a_short_safe_fingerprint():
    assert visitor_id({"x-client-fingerprint": "abc123DEF"}) == "abc123DEF"
    assert visitor_id({"x-client-fingerprint": "a<b>c" + "d" * 200}) == "abc" + "d" * 61
    assert visitor_id({}) == "none"


# --- requests per hour -------------------------------------------------------


def test_window_allows_up_to_the_limit_then_blocks():
    clock = Clock()
    window = SlidingWindow(limit=2, window_s=60, clock=clock)
    assert window.remaining("k") == 2
    window.record("k")
    window.record("k")
    assert window.remaining("k") == 0
    assert window.remaining("other") == 2


def test_window_forgets_hits_older_than_the_window():
    clock = Clock()
    window = SlidingWindow(limit=1, window_s=60, clock=clock)
    window.record("k")
    clock.now += 61
    assert window.remaining("k") == 1


def test_window_drops_idle_keys_so_memory_stays_bounded():
    clock = Clock()
    window = SlidingWindow(limit=1, window_s=60, clock=clock, max_keys=3)
    for k in "abc":
        window.record(k)
    clock.now += 61
    window.record("d")
    assert window.tracked_keys() == 1


def test_limiter_blocks_a_visitor_after_their_hourly_quota():
    limiter = RateLimiter(LIMITS, clock=Clock())
    assert [limiter.allow("1.1.1.1", "v1") for _ in range(4)] == [True, True, True, False]
    assert limiter.allow("1.1.1.1", "v2") is True  # another visitor on the same network


def test_limiter_caps_one_ip_even_when_the_fingerprint_changes():
    limiter = RateLimiter(LIMITS, clock=Clock())
    results = [limiter.allow("2.2.2.2", f"forged-{i}") for i in range(6)]
    assert results == [True] * 5 + [False]


def test_a_blocked_request_does_not_use_up_quota():
    clock = Clock()
    limiter = RateLimiter(LIMITS, clock=clock)
    for _ in range(3):
        limiter.allow("3.3.3.3", "v")
    assert limiter.allow("3.3.3.3", "v") is False
    # The blocked call above must not have counted against the IP's 5.
    assert limiter.allow("3.3.3.3", "w") is True
    assert limiter.allow("3.3.3.3", "w") is True
    assert limiter.allow("3.3.3.3", "x") is False


@pytest.mark.parametrize("field", ["max_message_chars", "max_questions", "visitor_per_hour", "ip_per_hour"])
def test_limits_are_positive(field):
    assert getattr(config.chat_limits, field) > 0


def test_ipv6_clients_are_counted_per_64_prefix():
    # One IPv6 client usually controls a whole /64; counting each address
    # separately would let it skip the per-IP limit by rotating addresses.
    a = client_ip({"x-real-ip": "2001:db8:1:2:aaaa::1"}, peer=None)
    b = client_ip({"x-real-ip": "2001:db8:1:2:bbbb::9"}, peer=None)
    assert a == b == "2001:db8:1:2::/64"
    assert client_ip({"x-real-ip": "2001:db8:1:3::1"}, peer=None) != a


def test_ipv4_and_junk_addresses_pass_through():
    assert client_ip({"x-real-ip": "203.0.113.7"}, peer=None) == "203.0.113.7"
    assert client_ip({"x-real-ip": "not-an-ip"}, peer=None) == "not-an-ip"


def test_window_never_grows_past_max_keys_even_when_all_are_active():
    clock = Clock()
    window = SlidingWindow(limit=5, window_s=60, clock=clock, max_keys=3)
    for k in "abcde":
        window.record(k)
        clock.now += 1
    assert window.tracked_keys() == 3
    assert window.remaining("a") == 5  # the oldest keys were the ones dropped
    assert window.remaining("e") == 4
