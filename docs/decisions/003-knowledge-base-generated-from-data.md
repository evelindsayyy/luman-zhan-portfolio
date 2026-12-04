# 003: The assistant's knowledge base is generated from the site's data

## Context

The assistant must never say something the site does not, and the numbers
on the site must match my resume. Keeping a hand-written knowledge base in
step with the pages would fail the first time I edited one and forgot the
other.

## Decision

All content lives in `data/` (TypeScript). The pages render it, and
`scripts/build-kb.mjs` turns the same files into
`portfolio_ai/prompts/knowledge-base.md`. Every number is a fact in
`data/facts.ts` with a source. A test compares the committed file with a
fresh build, so CI fails if it is stale.

## Why

- One source of truth: an edit reaches the page and the assistant together.
- The content rules are testable: every number has a source, no phone
  number, one public email, no leftover placeholders.
- The knowledge base is plain Markdown in Git, so a change to what the
  assistant knows shows up in review like any other diff.

## Cost

- One extra step after editing content (`mise run kb-build`), enforced by CI.
- The knowledge base's wording comes from page copy, which is not always
  how a visitor asks; facts that only the assistant needs (such as what is
  not published) go in a `scope` note on the fact.
