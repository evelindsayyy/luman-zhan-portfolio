# 008: A two-column, tabbed layout

## Context

The readers are recruiters and hiring managers who skim. In a few seconds
they should see who I am, what I am looking for and my best work, without
hovering over or decoding anything. I tried more unusual designs first,
including a map of projects in an embedding space; it looked interesting
and explained nothing.

## Decision

A light, two-column page. The left column stays in place: name, role, a
one-line summary, availability, the "Ask my AI assistant" and Resume
buttons, and links. The right side has tabs for Experience, Projects, About
and Resume; each role or project gets its own tab, titled by what was
built rather than by the company, with its numbers first. Each has its own
accent color. On narrow screens the columns stack.

## Why

- The pattern is familiar from many developer portfolios, so nobody has to
  learn how to read the page.
- Everything important is one click away and has its own link
  (`#experience/<id>`), which is handy in emails and applications.
- One small signature detail, the name reacting to the cursor, makes the
  page memorable without getting in the way.

## Cost

- It is less novel than the designs I dropped.
- Tabs hide content until clicked, so the assistant and the Resume tab
  carry part of the job of showing everything at once.
