# 006: Rate limits kept in memory, not in Redis

## Context

Anyone can type into the chat, so it needs limits: per question, per chat
and per hour. Exact hourly counts across all copies of the API would need a
shared store such as Upstash Redis.

## Decision

The limits live in one file, `portfolio_ai/chat-limits.json`, read by both
the API and the chat page: 1,000 characters per question, 10 questions per
chat, a 40,000-character history cap, 20 questions per visitor (IP plus
browser fingerprint) and 60 per IP per hour, with IPv6 counted per /64. The
hourly counts are kept in the API's memory (`portfolio_ai/guard.py`).

## Why

- A reply costs about a hundredth of a cent, so a few extra questions
  getting through costs nothing that matters.
- No extra service, account, secret or network call on every question.
- The budget alert ([005](005-least-privilege-iam-and-a-budget-alert.md))
  backs it up.

## Cost

- The limit is approximate: Vercel may run several copies of the API, each
  with its own counts, and a cold start resets them. A visitor may get a few
  more questions than the number in the file.
- If traffic or abuse grew, this would have to move to a shared store; the
  limiter's interface (`allow(ip, visitor)`) is small enough to swap.
