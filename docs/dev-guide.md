# Developer guide

How to run the site, change it and deploy it. For why things are built the
way they are, see [decisions](decisions/README.md).

## 1. Install

You need Python 3.12, Node 24, pnpm 10 and [uv](https://docs.astral.sh/uv/).
The easiest way is [mise](https://mise.jdx.dev), which reads `mise.toml` and
installs the right versions:

```bash
git clone https://github.com/evelindsayyy/luman-zhan-portfolio.git
cd luman-zhan-portfolio
mise trust          # once: lets mise run this repo's tasks
mise install        # Python, Node, pnpm, uv
mise run inst       # uv sync --all-extras, then pnpm install
```

Without mise, install the four tools yourself and run what the tasks run:

```bash
uv sync --all-extras    # creates .venv with the API's dependencies and pytest
pnpm install
```

Node must be 22.18 or newer (24 is what CI uses): the Node tests import the
TypeScript files in `data/` directly, which needs Node's built-in type
stripping.

## 2. Run

```bash
mise run dev
```

This stops any dev servers already running, then starts Next.js on
http://localhost:3000 and FastAPI on http://127.0.0.1:8000. In development
Next.js forwards `/api/*` to FastAPI (see `next.config.js`), so the site and
the chat both work from port 3000. FastAPI's API docs are at
http://localhost:3000/docs.

Without mise, run these in two terminals:

```bash
pnpm exec next dev
uv run -- python -m uvicorn api.index:app --reload --host 127.0.0.1 --port 8000
```

Check the API with `curl http://localhost:3000/api/hello`.

**The chat and AWS.** Locally the API uses your default AWS credentials
(`~/.aws/credentials`, or `AWS_PROFILE`) in `us-east-2`. They need permission to
call Bedrock's `InvokeModelWithResponseStream` on Nova Micro through the
`us.amazon.nova-micro-v1:0` inference profile. Without them, every question
gets "Sorry, the assistant can't answer right now…" and the rest of the site
works as usual.

## 3. Test

```bash
mise run test
```

or, without mise:

```bash
uv run pytest tests_python
node --test tests_node/*.test.js
```

| Folder | What it checks |
|---|---|
| `tests_python/` | the API: config, the model call and its cached prompt, the limits and rate limiter |
| `tests_node/content.test.js` | content rules: every number has a source, no phone number, one public email, the knowledge base is up to date |
| `tests_node/media.test.js` | demo media: files exist, fit the size budget, sizes match the files, alt text |
| `tests_node/chat-limits.test.js` | the chat page and the API use the same limits |
| `tests_node/docs.test.js` | these docs: links resolve, `mise run` tasks exist, nothing private |

CI (`.github/workflows/ci.yml`) runs both suites and `pnpm build` on every
push to `main` and every pull request.

## 4. Where things are

| Path | What it is |
|---|---|
| `data/` | all content: `profile.ts`, `experience.ts`, `projects.ts`, `facts.ts` (numbers and their sources), `follow-ups.ts` and `suggested-actions.json` (the chat's suggestions) |
| `app/(marketing)/` | the homepage; its components are in `_components/`, its styles in `app/portfolio.css` |
| `app/chat/`, `components/chat/` | the chat page |
| `api/index.py` | the FastAPI app: `/api/hello` and `/api/chat` |
| `portfolio_ai/` | the API's code: `config.py` (model, region, limits), `chat.py` (the Bedrock call), `guard.py` (limits and rate limiting), `prompts/` (instruction and generated knowledge base) |
| `scripts/build-kb.mjs` | builds `portfolio_ai/prompts/knowledge-base.md` from `data/` |
| `public/media/<item-id>/` | demo screenshots and clips |
| `public/resume.pdf`, `public/resume-preview.png` | the resume and its preview image |

## 5. Common changes

### Change what the site says

1. Edit the file in `data/`. A new number goes in `facts.ts` with a `source`
   saying where it comes from; roles and projects point at it by id.
2. Rebuild the assistant's knowledge base:
   ```bash
   mise run kb-build        # or: node scripts/build-kb.mjs
   ```
3. Run the tests and commit `data/` and `knowledge-base.md` together. If you
   forget step 2, CI fails with "knowledge-base.md is stale".

### Change the chat's limits

Edit `portfolio_ai/chat-limits.json`. The API (`config.py`) and the chat page
both read it, so the text box and the server enforce the same numbers.

| Key | Meaning |
|---|---|
| `maxMessageChars` | longest question |
| `maxQuestions` | questions per chat; a new chat starts over |
| `maxHistoryChars` | cap on the whole history sent with a question |
| `visitorPerHour` | questions per browser (IP plus fingerprint) per hour |
| `ipPerHour` | questions per IP per hour |

### Change how the assistant answers

The rules are in `portfolio_ai/prompts/instruction.md`; the answer format is
repeated at the end of the knowledge base by `scripts/build-kb.mjs`, because
small models follow what they read last. After editing either, run
`mise run kb-build` and the tests, and ask a few questions locally.

The suggested questions are curated, not generated: `suggested-actions.json`
for the empty chat, `follow-ups.ts` for "Ask next".

### Add a demo screenshot or clip

1. Put the file in `public/media/<item-id>/`, where `<item-id>` is the role's
   or project's `id`.
   - Screenshot, at most 500 KB:
     ```bash
     cwebp -q 82 -resize 1600 0 shot.png -o public/media/<item-id>/name.webp
     ```
     (drop `-resize` if the picture is narrower than 1600 px)
   - Clip, at most 1.5 MB, silent, with a still frame as its poster:
     ```bash
     ffmpeg -i clip.mov -an -vf "scale='min(1280,iw)':-2,fps=15" -c:v libx264 -crf 30 -preset slow -pix_fmt yuv420p -movflags +faststart public/media/<item-id>/name.mp4
     ffmpeg -i public/media/<item-id>/name.mp4 -frames:v 1 poster.png
     cwebp -q 82 poster.png -o public/media/<item-id>/name-poster.webp
     ```
2. Add an entry to the item's `media` list in `data/experience.ts` or
   `data/projects.ts`: `kind`, `src`, `alt` (what it shows, for screen
   readers), `caption`, `width`, `height`, and `poster` for a clip. Get the
   size with `sips -g pixelWidth -g pixelHeight <file>`.
3. Run the tests: they fail if the file is over budget, the size does not
   match, or there are more than three per item. The first entry is shown
   large; numbers in a screenshot must match the site's.

### Switch the model

Set `CHAT_MODEL_ID` to another Bedrock model or inference profile ID; the
default is `us.amazon.nova-micro-v1:0`. Locally, set it in the shell that
starts FastAPI; on Vercel, add it under Environment Variables and redeploy.
The IAM policy only allows Nova Micro, so extend it first (see
[decision 002](decisions/002-nova-micro-with-haiku-as-plan-b.md)).

### Update the resume

Replace `public/resume.pdf`, then render its first page as the preview at
the same size as now:

```bash
pdftoppm -png -singlefile -scale-to-x 946 -scale-to-y 1224 public/resume.pdf public/resume-preview
```

### Add a Python dependency

Add it to `pyproject.toml`, run `uv sync --all-extras`, then
`mise run export` to refresh `requirements.txt`. Vercel installs from
`requirements.txt` only.

## 6. Deploy

The Vercel project is connected to this GitHub repo: every push to `main`
deploys to production and every pull request gets a preview. Vercel builds
the Next.js site and serves `api/index.py` as a Python function
(`vercel.json`).

| Variable | Where | What |
|---|---|---|
| `AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY` | Vercel only, marked Sensitive | access key of a dedicated IAM user whose only permission is streaming Nova Micro (see [decision 005](decisions/005-least-privilege-iam-and-a-budget-alert.md)) |
| `CHAT_MODEL_ID` | optional, anywhere | overrides the model |

The region is set in `portfolio_ai/config.py`, not in an environment
variable. `.env.example` lists the same variables; real values never go in
Git.

## 7. Troubleshooting

| Problem | Fix |
|---|---|
| `mise` says the config is not trusted | run `mise trust` once in the repo |
| port 3000 or 8000 already in use | `mise run kill` stops old dev servers |
| `next: command not found` | run `pnpm install`; start Next.js with `pnpm exec next dev` |
| the chat says it can't answer right now | check the FastAPI terminal: usually missing AWS credentials, or no Bedrock access to Nova Micro in that account |
| the chat says "too many requests" | the hourly limit; restart FastAPI locally to reset it (counts are kept in memory) |
| CI fails: knowledge-base.md is stale | `mise run kb-build`, commit the result |
| a media test fails on size | re-read the file's size and update `width`/`height`, or compress it further |
| a Node test fails with a syntax error in a `.ts` file | Node is too old; use Node 24 |
