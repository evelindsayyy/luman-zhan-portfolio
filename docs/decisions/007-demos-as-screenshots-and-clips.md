# 007: Demos as screenshots and short clips, not embedded apps

## Context

Each role and project should show the thing working, not just describe it.
Some of them have live apps; others are internal or need a sign-in.

## Decision

Up to three screenshots or short silent clips per role or project, stored
in `public/media/<item-id>/` and listed in `data/` with alt text, a caption
and their size. Images are WebP up to 500 KB, clips are H.264 MP4 up to
1.5 MB with a still poster. Clips loop like a GIF, can be paused, and stay
still for visitors who ask for reduced motion. Any of them opens full size.

## Why

- Embedded live apps fail in ways I cannot control here: a free Streamlit
  app sleeps when idle, an internal app may need a sign-in, and an iframe
  is cramped on a phone.
- Files in the repo load fast from the same host and cannot break or
  change after the fact.
- Tests keep them honest: the file exists, fits the budget, matches the
  size in the data, and has a description.

## Cost

- They are not live: when a project changes, its screenshots must be
  retaken by hand.
- The media adds a few megabytes to the repo.
