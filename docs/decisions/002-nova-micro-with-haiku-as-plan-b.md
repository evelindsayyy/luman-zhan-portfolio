# 002: Amazon Nova Micro as the model, Claude Haiku as Plan B

## Context

The assistant answers short questions about one person from a knowledge
base of a few thousand tokens. The goal was a monthly bill of $2 or less,
paid from an AWS account I already had.

## Decision

Nova Micro on Amazon Bedrock (`us.amazon.nova-micro-v1:0`, a US
cross-region inference profile), with temperature 0.1 and replies capped at
600 tokens. Claude Haiku on Bedrock is Plan B: setting `CHAT_MODEL_ID`
switches to it without a code change.

## Why

- Nova Micro is the cheapest Bedrock model that supports prompt caching; at
  this traffic a reply costs about a hundredth of a cent.
- The task is retrieval from a short, fixed text, which a small model can do.
- Having the switch ready means a model outage or a quality problem is an
  environment variable away from a fix.

## Cost

- A small model needs more guarding. Nova Micro copied the knowledge base's
  layout, repeated rule wording and, at temperature 0.3, moved numbers from
  one project to another. The fixes: temperature 0.1, the answer format
  repeated at the end of the knowledge base, and notes on facts whose sizes
  are not published.
- Plan B is not free to switch on: the IAM policy allows Nova Micro only
  (see [005](005-least-privilege-iam-and-a-budget-alert.md)), so it must be
  extended first.
