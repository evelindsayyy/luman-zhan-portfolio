# -*- coding: utf-8 -*-

"""
FastAPI backend for the site's AI assistant, served as a Vercel Python Function.

- /api/hello: health check
- /api/chat: takes the AI SDK chat history, streams Grace's assistant's reply
  from Amazon Bedrock in the AI SDK UI message stream protocol (SSE)

Every question passes the limits in portfolio_ai/guard.py first: a
malformed request gets 400, too many questions in the last hour get 429,
and a question that is too long (or a chat that has run too long) gets a
short reply saying so, without a model call.
"""

import logging
import os
import sys

from fastapi import FastAPI, Request
from fastapi.responses import JSONResponse, PlainTextResponse, StreamingResponse
from vercel_ai_sdk_mate.api import RequestBody  # Parses AI SDK request format

# Add project root to sys.path for module imports
project_root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
if project_root not in sys.path:
    sys.path.insert(0, project_root)

# fmt: off
from portfolio_ai.paths import path_enum  # System prompt & knowledge base paths
from portfolio_ai.boto_ses import bedrock_runtime_client  # Pre-configured Bedrock client
from portfolio_ai.config import config
from portfolio_ai.chat import build_system, stream_reply
from portfolio_ai.guard import RateLimiter, client_ip, refusal_for, visitor_id
from portfolio_ai.ai_sdk_adapter import request_body_to_bedrock_converse_messages
from portfolio_ai.ai_sdk_adapter import ui_message_stream
# fmt: on

logging.basicConfig(level=logging.INFO, stream=sys.stderr, format="%(levelname)s %(name)s: %(message)s")
logger = logging.getLogger("api")

FALLBACK_REPLY = (
    "Sorry, the assistant can't answer right now. "
    "You can reach Grace directly at zhanluman0612@gmail.com."
)

# Built once per cold start; identical for every request, which is what lets
# Bedrock serve it from cache.
SYSTEM = build_system(path_enum.instruction_content, path_enum.knowledge_base_content)

# Per copy of the API; see guard.py for why an approximate limit is enough.
rate_limiter = RateLimiter(config.chat_limits)

# The chat page matches "too many requests" to show its own wording.
RATE_LIMITED_TEXT = "Too many requests. Please try again in about an hour."

app = FastAPI()


@app.get("/api/hello")
async def hello_world():
    """Health check endpoint for testing FastAPI integration."""
    return JSONResponse(content={"message": "Hello from FastAPI!", "status": "success"})


@app.post("/api/chat")
async def handle_chat_data(request: Request):
    """Stream the assistant's reply to the conversation so far."""
    try:
        request_body = RequestBody(**(await request.json()))
        messages = request_body_to_bedrock_converse_messages(request_body)
    except Exception:  # bad JSON or not the AI SDK shape
        logger.warning("chat request rejected: malformed body")
        return PlainTextResponse("Malformed chat request.", status_code=400)

    refusal = refusal_for(messages, config.chat_limits)
    if refusal is not None:
        logger.info("chat request refused: %s", refusal)
        return sse_response(ui_message_stream(iter([refusal]), fallback=FALLBACK_REPLY))

    ip = client_ip(request.headers, request.client.host if request.client else None)
    if not rate_limiter.allow(ip, visitor_id(request.headers)):
        logger.info("chat request rate limited")
        return PlainTextResponse(RATE_LIMITED_TEXT, status_code=429)

    deltas = stream_reply(
        client=bedrock_runtime_client,
        model_id=config.model_id,
        system=SYSTEM,
        messages=messages,
        max_tokens=config.max_output_tokens,
        temperature=config.temperature,
    )
    return sse_response(ui_message_stream(deltas, fallback=FALLBACK_REPLY))


def sse_response(events) -> StreamingResponse:
    """Wrap AI SDK stream events in the headers the AI SDK client expects."""
    response = StreamingResponse(events, media_type="text/event-stream")
    response.headers["x-vercel-ai-ui-message-stream"] = "v1"  # Required for AI SDK v5+
    response.headers["Cache-Control"] = "no-cache"
    response.headers["Connection"] = "keep-alive"
    return response
