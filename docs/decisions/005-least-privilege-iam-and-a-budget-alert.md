# 005: A single-purpose IAM user and an AWS budget alert

## Context

The deployed API needs AWS credentials, and Vercel functions have no AWS
role to assume, so they are an access key stored in Vercel. A public chat
box is also an open door to my AWS bill.

## Decision

- An IAM user used only by the site. Its one permission is
  `bedrock:InvokeModelWithResponseStream` on the US Nova Micro inference
  profile in `us-east-2`, and on the Nova Micro model in the three regions
  that profile routes to, only when called through that profile.
- Its access key is stored in Vercel as a Sensitive environment variable
  and nowhere else; locally I use my own profile.
- An AWS budget of $3 a month on the whole account. It counts usage before
  credits (otherwise credits would keep it at $0) and emails at 80% of the
  actual spend and 100% of the forecast.

## Why

- If the key leaks, it can only stream one cheap model; it cannot read,
  create or delete anything.
- The budget catches what the rate limits miss, such as a bug that loops.

## Cost

- A long-lived access key has to be rotated by hand.
- Switching to Plan B (Claude Haiku) means editing the policy first.
- A budget alert warns; it does not stop spending. The rate limits
  ([006](006-in-memory-rate-limiting.md)) and the reply cap do the stopping.
