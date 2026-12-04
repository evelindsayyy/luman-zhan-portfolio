# -*- coding: utf-8 -*-

"""
Centralized Configuration Management
====================================

This module implements the **Config Pattern** — a common approach for managing
application configuration across different runtime environments.

Why this pattern?
-----------------

Applications need different configurations in different environments:

- **Local development:** Use ``~/.aws/credentials``, connect to dev databases
- **Vercel/Cloud:** Read secrets from environment variables, connect to prod services

The naive approach scatters ``if runtime.is_vercel()`` checks throughout the codebase.
This leads to:

- Duplicated logic in multiple files
- Hard to track what configuration differs between environments
- Easy to miss a check and introduce bugs

The Config Pattern solves this by **centralizing all environment-specific logic
in one place**.

How it works
------------

1. **Define a Config dataclass** with all configurable values as fields
2. **Create factory methods** for each runtime environment (``new_in_local_runtime``,
   ``new_in_vercel_runtime``)
3. **Expose a singleton** ``config`` instance at module level
4. **Import and use** ``config.xxx`` anywhere in the codebase

Example usage::

    from portfolio_ai.config import config

    # Anywhere in your code - no environment checks needed
    session = boto3.Session(
        region_name=config.aws_region,
        aws_access_key_id=config.aws_access_key_id,
        aws_secret_access_key=config.aws_secret_access_key,
    )

Benefits
--------

- **One place complex, everywhere else simple** — Environment detection happens
  once in ``Config.new()``. All other code just reads ``config.xxx``.
- **Easy to extend** — Need a new config value? Add a field and set it in the
  factory methods. All existing code continues to work.
- **Testable** — Tests can create ``Config`` instances directly with test values,
  bypassing the runtime detection entirely.
- **Self-documenting** — The dataclass fields serve as documentation of what
  can be configured.

Adding new configuration
------------------------

To add a new configurable value:

1. Add a field to the ``Config`` dataclass
2. Set appropriate values in ``new_in_local_runtime()`` and ``new_in_vercel_runtime()``
3. Use ``config.your_new_field`` anywhere in the codebase

That's it. No need to add ``if runtime.is_xxx()`` checks anywhere else.
"""

import os
import json
import dataclasses

from .paths import path_enum
from .runtime import runtime

# Nova Micro: the cheapest Bedrock model that supports prompt caching.
DEFAULT_MODEL_ID = "us.amazon.nova-micro-v1:0"

# The account's home region. The model ID is a US cross-region inference
# profile, so Bedrock may serve a call from us-east-1, us-east-2 or us-west-2;
# the IAM policy for the site allows exactly those, through this profile only.
AWS_REGION = "us-east-2"


@dataclasses.dataclass(frozen=True)
class ChatLimits:
    """
    What one visitor may ask. The values live in chat-limits.json, which the
    chat page reads too, so the text box and the API enforce the same numbers.

    Attributes:
        max_message_chars: Longest question accepted.
        max_questions: Questions per chat; a new chat starts the count again.
        max_history_chars: Cap on the whole history sent with a question. A
            real chat stays well under it; it stops a forged history from
            being billed as input.
        visitor_per_hour: Questions per browser (IP plus fingerprint) per hour.
        ip_per_hour: Questions per IP per hour, so a changed fingerprint does
            not reset the count; higher, since an office or campus shares one IP.
    """

    max_message_chars: int
    max_questions: int
    max_history_chars: int
    visitor_per_hour: int
    ip_per_hour: int

    @classmethod
    def load(cls) -> "ChatLimits":
        raw = json.loads(path_enum.path_chat_limits_json.read_text(encoding="utf-8"))
        return cls(
            max_message_chars=raw["maxMessageChars"],
            max_questions=raw["maxQuestions"],
            max_history_chars=raw["maxHistoryChars"],
            visitor_per_hour=raw["visitorPerHour"],
            ip_per_hour=raw["ipPerHour"],
        )


@dataclasses.dataclass(frozen=True)
class Config:
    """
    Application configuration container.

    This dataclass holds all environment-specific configuration values.
    Use the factory methods to create instances, or use the module-level
    ``config`` singleton for normal application code.

    Attributes:
        aws_region: AWS region for all AWS services (e.g., "us-east-1")
        aws_access_key_id: AWS access key. None means use default credential chain.
        aws_secret_access_key: AWS secret key. None means use default credential chain.
        model_id: Bedrock model ID. CHAT_MODEL_ID overrides it, which is how
            the Plan B model (Claude Haiku on Bedrock) is switched on without
            a code change.
        max_output_tokens: Cap on one reply's length, the main cost lever.
        temperature: Low, because answers should stick to the knowledge base;
            at 0.3 the same question drew a different number from run to run.
        chat_limits: Message length, questions per chat and rate limits.
    """

    aws_region: str | None = dataclasses.field(default=None)
    aws_access_key_id: str | None = dataclasses.field(default=None)
    aws_secret_access_key: str | None = dataclasses.field(default=None)
    model_id: str = dataclasses.field(
        default_factory=lambda: os.environ.get("CHAT_MODEL_ID") or DEFAULT_MODEL_ID
    )
    max_output_tokens: int = dataclasses.field(default=600)
    temperature: float = dataclasses.field(default=0.1)
    chat_limits: ChatLimits = dataclasses.field(default_factory=ChatLimits.load)

    @classmethod
    def new_in_local_runtime(cls):
        """
        use default credential chain (~/.aws/credentials or IAM role)
        """
        return cls(
            aws_region=AWS_REGION,
        )

    @classmethod
    def new_in_vercel_runtime(cls):
        """
        explicit credentials from environment variables (serverless has no ~/.aws)

        Read with .get(): until the keys are set, the API must still start,
        and only a Bedrock call fails. A missing key used to raise at import
        and take down every /api route, /api/hello included.
        """
        return cls(
            aws_region=AWS_REGION,
            aws_access_key_id=os.environ.get("AWS_ACCESS_KEY_ID"),
            aws_secret_access_key=os.environ.get("AWS_SECRET_ACCESS_KEY"),
        )

    @classmethod
    def new(cls):
        """
        Factory method that creates the appropriate Config for the current runtime.

        This is the main entry point for creating Config instances. It automatically
        detects the runtime environment and returns a properly configured instance.

        Returns:
            Config: A Config instance configured for the detected runtime.

        Raises:
            RuntimeError: If the runtime environment is not recognized.
        """
        if runtime.is_local():
            return cls.new_in_local_runtime()
        elif runtime.is_vercel():
            return cls.new_in_vercel_runtime()
        else:  # pragma: no cover
            raise RuntimeError


config = Config.new()
