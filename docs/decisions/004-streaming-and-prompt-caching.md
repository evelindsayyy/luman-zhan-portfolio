# 004: Stream replies and cache the system prompt

## Context

Every question is sent with the same long prefix: the instructions plus the
whole knowledge base, a few thousand tokens. Billed as fresh input on every
turn, that prefix would be most of the cost. And a reply that appears all at
once after several seconds feels broken.

## Decision

The system prompt is the instruction, the knowledge base, then a Bedrock
cache point (`portfolio_ai/chat.py`). Replies are streamed with
`converse_stream` and passed to the chat page in the Vercel AI SDK's UI
message stream format. Token usage, including cache reads and writes, is
logged at the end of each reply.

## Why

- The prefix is identical for every visitor and every turn, so after the
  first call Bedrock reads it from cache at a fraction of the input price.
  In local tests the first turn wrote about 2,400 tokens to the cache and
  the next turns read them back.
- Streaming shows the first words in about half a second when warm.
- The AI SDK handles the client side: message state and rendering the stream.

## Cost

- Nova needs at least 1,024 tokens before a cache point; a test checks the
  knowledge base stays above that.
- The cache expires after a few idle minutes, so the first visitor after a
  quiet spell pays for the write.
- An error can happen halfway through a stream; the API then ends the reply
  with a short apology and my email instead of a bare error.
