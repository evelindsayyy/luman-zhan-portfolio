// When a looping demo clip plays, and which clicks close the full-size viewer.

import { test } from "node:test";
import assert from "node:assert/strict";

import { clipShouldPlay, isBackdropClick, wantsToPlay } from "../lib/media.ts";

test("before the visitor chooses, a clip plays unless they asked for less motion", () => {
  assert.equal(wantsToPlay(null, false), true);
  assert.equal(wantsToPlay(null, true), false);
});

test("the visitor's play or pause choice wins over the motion setting", () => {
  assert.equal(wantsToPlay(true, true), true);
  assert.equal(wantsToPlay(false, false), false);
});

test("a wanted clip plays only while on screen and not under the viewer", () => {
  assert.equal(clipShouldPlay({ wanted: true, visible: true, covered: false }), true);
  assert.equal(clipShouldPlay({ wanted: true, visible: false, covered: false }), false);
  assert.equal(clipShouldPlay({ wanted: true, visible: true, covered: true }), false);
  assert.equal(clipShouldPlay({ wanted: false, visible: true, covered: false }), false);
});

test("a single click that starts and ends on the backdrop closes the viewer", () => {
  assert.equal(isBackdropClick({ downOnBackdrop: true, upOnBackdrop: true, clickCount: 1 }), true);
});

test("the second click of a double-click does not close the viewer", () => {
  assert.equal(isBackdropClick({ downOnBackdrop: true, upOnBackdrop: true, clickCount: 2 }), false);
});

test("a drag from the picture out to the backdrop does not close the viewer", () => {
  assert.equal(isBackdropClick({ downOnBackdrop: false, upOnBackdrop: true, clickCount: 1 }), false);
});
