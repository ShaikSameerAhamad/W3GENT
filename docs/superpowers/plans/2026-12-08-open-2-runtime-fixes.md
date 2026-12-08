# Shared Runtime Fixes Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans (or subagent-driven-development) task by task. Steps use checkbox syntax.

**Goal:** Any site on the official runtime can apply our safety and small-model fixes with one command.

**Architecture:** `community/runtime-fixes/` holds the generic checked edits and modules; W3GENT's `patch-chat.mjs` imports them, so there is one source.

**Tech Stack:** Node 22, no dependencies, Apache-2.0.

**Spec:** `docs/superpowers/specs/2026-12-08-w3gent-open-and-share-design.md` (Build 2). Do after plan 1.

## Global Constraints

- Supported runtime: upstream commit named in the README; the script throws on any other (missing or repeated needle) and writes nothing.
- No pickers, shop names or W3GENT addresses in the shared files.
- Nothing is posted upstream without the owner's OK.

## Review Focus

- Run twice on the same folder: says "already applied", changes nothing.
- One needle missing: no file is modified.
- A runtime path with spaces, on Windows.
- A site without CRUSE or without any date field: behaves as before.
- A write with the same arguments after "new chat": allowed again.

---

### Task 1: The package

**Files:** Create `community/runtime-fixes/{apply.mjs,edits.mjs,README.md}`; move `web/agent/w3-when.js` and `w3-shape.js` there (leave re-exports); test `community/runtime-fixes/apply.test.mjs`, added to the root `npm test`.

**Interfaces (produces):** `EDITS: {[file]: [needle, replacement][]}`; `applyFixes(runtimeDir, {utcOffsetMinutes?}) -> {applied: string[]}`; CLI `node apply.mjs <runtime-dir> [--utc-offset 330]`. Default offset: the visitor's browser time.

Generic edits, taken from `web/agent/patches/patch-chat.mjs`: no repeated write (`actions.js`); decline not re-asked and told truthfully (`engine.js`, `runner.js`); `shape()` for loose UI (`cruse.js`); `resolveDates` / `datedSchema`; caller-page confirmation for **every** partner write.

- [ ] Tests against a copy of the pristine runtime in `web/.official` (find the skill runtime folder in `web/agent/build-agent.mjs`): applies cleanly and every file passes `node --check`; second run is a no-op; a damaged needle throws and leaves all files unchanged; `resolveDay` with offset 330 keeps the values in `web/tests/w3-when.test.mjs`.
- [ ] FAIL, implement, PASS, commit.

### Task 2: W3GENT uses it

**Files:** Modify `web/agent/patches/patch-chat.mjs`, `web/agent/build-agent.mjs`.

Some W3GENT-only edits share needles with generic ones (`engine.js` `runTurn`, `ui.js` imports): their needles must match the text after the generic edits. W3GENT passes offset 330 and keeps its confirm rule (chosen sites only; our shops confirm in their own window).

- [ ] `chat-patch.test.mjs`, `npm test` and `npm run e2e` pass unchanged. Commit.

### Task 3: README and upstream drafts

**Files:** `community/runtime-fixes/README.md`, `community/README.md` (one section), `docs/outreach/upstream-fixes.md`.

- [ ] README: the problem each fix solves in one line, the command, the supported commit, how to undo (restore the runtime folder).
- [ ] Check upstream issues #130 (raw provider errors) and the skill's note that `write` actions run unshown. For each still open, write a small pull request draft (problem, spec line, change) in `docs/outreach/upstream-fixes.md`. For readable errors, read `web/public/runtime/provider-error.js` first; the runtime may already cover part of it.
- [ ] Update `TRACK_H_STATUS.md`, fresh review, PR. Show the owner the drafts; they decide what to send.
