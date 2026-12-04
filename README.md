# Luman (Grace) Zhan: portfolio

My personal site: who I am, what I have built, and an AI assistant that
answers questions about my work from the same data the pages show.

**Live:** https://luman-zhan-portfolio.vercel.app

![The homepage: my name and links on the left; tabs for experience, projects, about and resume on the right, here showing the AI Model Advisor with its numbers and a demo clip](docs/screenshot.webp)

## How it works

- **Pages:** Next.js (App Router, TypeScript). Every word about me lives in
  `data/` (profile, roles, projects, and the numbers with their sources).
- **AI assistant:** a FastAPI function on Vercel calls Amazon Bedrock
  (Nova Micro) and streams the reply to the chat page.
- **Knowledge base:** generated from `data/` by `scripts/build-kb.mjs`, so the
  assistant cannot say something the site does not. CI fails if it is stale.
- **Cost:** the system prompt is cached by Bedrock, replies are capped, and
  each visitor gets a fixed number of questions per hour; an AWS budget
  alert watches the bill.
- **Tests:** pytest for the API, `node --test` for the content rules, the
  demo media and the docs; GitHub Actions runs both plus a production build.

## Run it locally

With [mise](https://mise.jdx.dev) installed:

```bash
mise trust && mise install   # Python 3.12, Node 24, pnpm, uv
mise run inst                # Python and Node dependencies
mise run test                # all tests
mise run dev                 # site on http://localhost:3000, API on :8000
```

The chat needs AWS credentials with Bedrock access; without them it says it
can't answer right now, and the rest of the site works. Setup without mise,
how to change content, and how to deploy are in the
[developer guide](docs/dev-guide.md).

## Why it is built this way

Each design choice has a short note (context, decision, why, cost) in
[docs/decisions](docs/decisions/README.md).
