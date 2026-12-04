// Demo screenshots and videos for each role and project. They are copied into
// public/media/<item-id>/ (never hot-linked), kept small so the page stays
// fast, sized so the layout does not jump while they load, and described for
// screen readers.

import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync, statSync } from "node:fs";

import { experience } from "../data/experience.ts";
import { projects } from "../data/projects.ts";
import { mediaSize } from "./media-size.js";

const IMAGE_MAX_BYTES = 500 * 1024;
const VIDEO_MAX_BYTES = 1.5 * 1024 * 1024;
const MAX_PER_ITEM = 3;

const items = [...experience, ...projects];
const entries = items.flatMap((item) => (item.media ?? []).map((m) => ({ item, m })));
const publicPath = (src) => new URL(`../public${src}`, import.meta.url);

test("there is media to check", () => {
  assert.ok(entries.length >= 8, `only ${entries.length} media entries`);
});

test("every media file exists and fits the budget", () => {
  for (const { m } of entries) {
    const files = [[m.src, m.kind === "video" ? VIDEO_MAX_BYTES : IMAGE_MAX_BYTES]];
    if (m.poster) files.push([m.poster, IMAGE_MAX_BYTES]);
    for (const [src, max] of files) {
      const path = publicPath(src);
      assert.ok(existsSync(path), `missing public${src}`);
      const size = statSync(path).size;
      assert.ok(size <= max, `public${src} is ${Math.round(size / 1024)} KB, over ${Math.round(max / 1024)} KB`);
    }
  }
});

test("every media entry has a size", () => {
  for (const { m } of entries) {
    assert.ok(Number.isInteger(m.width) && m.width > 0, `${m.src} width`);
    assert.ok(Number.isInteger(m.height) && m.height > 0, `${m.src} height`);
  }
});

test("every media entry's size matches its file", () => {
  for (const { m } of entries) {
    const files = [m.src, m.poster].filter(Boolean);
    for (const src of files) {
      const size = mediaSize(readFileSync(publicPath(src)), src);
      assert.deepEqual(size, { width: m.width, height: m.height }, `public${src}`);
    }
  }
});

test("every media entry is described", () => {
  for (const { m } of entries) {
    assert.ok(m.alt.length >= 20, `${m.src} alt is too short`);
    assert.ok(m.caption.trim() && !m.caption.includes("\n"), `${m.src} caption`);
  }
});

test("videos have posters and images do not", () => {
  for (const { m } of entries) {
    assert.equal(m.kind === "video", Boolean(m.poster), `${m.src} poster`);
    if (m.kind === "video") assert.match(m.src, /\.mp4$/);
  }
});

test("at most three per item, none for the AI Interviewer", () => {
  for (const item of items) assert.ok((item.media ?? []).length <= MAX_PER_ITEM, item.id);
  const interviewer = experience.find((e) => e.id === "ai-interviewer");
  assert.equal((interviewer.media ?? []).length, 0);
});

test("media paths stay under /media/<item-id>/", () => {
  for (const { item, m } of entries) {
    for (const src of [m.src, m.poster].filter(Boolean)) {
      assert.ok(src.startsWith(`/media/${item.id}/`), src);
    }
  }
});
