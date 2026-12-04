// The chat's limits live in one file, portfolio_ai/chat-limits.json, read by
// both the API (config.py) and the chat page. These checks keep the page from
// drifting into numbers of its own.

import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

import limits from "../portfolio_ai/chat-limits.json" with { type: "json" };

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");

test("every limit is a positive whole number", () => {
  for (const [name, value] of Object.entries(limits)) {
    assert.ok(Number.isInteger(value) && value > 0, `${name} = ${value}`);
  }
});

test("one chat fits inside a visitor's hourly quota", () => {
  assert.ok(limits.visitorPerHour >= limits.maxQuestions);
  assert.ok(limits.ipPerHour >= limits.visitorPerHour);
});

test("the chat page takes its limits from the shared file", () => {
  const chat = read("components/chat/chat.tsx");
  assert.match(chat, /from "@\/portfolio_ai\/chat-limits\.json"/);
  assert.match(chat, /maxLength=\{CHAT_LIMITS\.maxMessageChars\}/);
  assert.match(chat, /CHAT_LIMITS\.maxQuestions/);
});

test("the chat page's rate-limit wording matches the API's 429 text", () => {
  const api = read("api/index.py");
  const chat = read("components/chat/chat.tsx");
  assert.match(api, /RATE_LIMITED_TEXT = "Too many requests\./);
  assert.match(chat, /too many requests/);
});
