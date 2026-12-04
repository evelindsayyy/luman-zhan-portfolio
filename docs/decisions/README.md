# Decisions

Why the site is built the way it is. Each note is short: the context, the
decision, why, and what it costs. They were made between November and
December 2026, while building the site.

| # | Decision |
|---|---|
| [001](001-nextjs-and-fastapi-on-vercel.md) | Next.js pages and a FastAPI function, both on Vercel |
| [002](002-nova-micro-with-haiku-as-plan-b.md) | Amazon Nova Micro as the model, Claude Haiku as Plan B |
| [003](003-knowledge-base-generated-from-data.md) | The assistant's knowledge base is generated from the site's data |
| [004](004-streaming-and-prompt-caching.md) | Stream replies and cache the system prompt |
| [005](005-least-privilege-iam-and-a-budget-alert.md) | A single-purpose IAM user and an AWS budget alert |
| [006](006-in-memory-rate-limiting.md) | Rate limits kept in memory, not in Redis |
| [007](007-demos-as-screenshots-and-clips.md) | Demos as screenshots and short clips, not embedded apps |
| [008](008-two-column-layout.md) | A two-column, tabbed layout |
