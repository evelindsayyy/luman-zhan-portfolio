# 001: Next.js pages and a FastAPI function, both on Vercel

## Context

The site has two halves: pages that should load fast and rank in search,
and an AI assistant that calls Amazon Bedrock. I wanted one repo, one deploy
and one domain, and to write the AI code in Python, the language I use for
LLM work.

## Decision

Next.js (App Router, TypeScript) for the pages and the chat UI. FastAPI in
`api/index.py`, deployed by Vercel as a Python function next to the site.
In development Next.js forwards `/api/*` to a local FastAPI server, so the
browser code is the same in both places.

## Why

- One `git push` deploys both halves; previews work for every pull request.
- Same origin for pages and API: no CORS, no second domain.
- Python has the best-documented AWS SDK (boto3) and keeps the model code
  easy to test with pytest.
- The Vercel Hobby plan covers a personal site's traffic for free.

## Cost

- Two languages, two dependency files (`pnpm-lock.yaml`, `requirements.txt`)
  and two test suites.
- A Python function has cold starts, and nothing kept in its memory survives
  between them (see [006](006-in-memory-rate-limiting.md)).
- Vercel installs Python packages from `requirements.txt` only, so it must be
  re-exported when `pyproject.toml` changes.
