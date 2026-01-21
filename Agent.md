# Agent.md - AI Coding Rules (WeChat Mini Game)

This file defines enforceable rules for AI contributions in this repo.
Brief note (中文): 这些规则用于防止黑屏与回退，请严格遵守。

## Scope
- Applies to all code, test, and config changes.
- If a user request conflicts with these rules, ask before proceeding.

## Project Context
- WeChat Mini Game; entry `game.js` instantiates `Main` in `js/main.js`.
- Rendering stability is critical; black screens are unacceptable.

## Canvas Ownership (Strict)
- Exactly one authoritative canvas for rendering.
- Do not call `wx.createCanvas()` in more than one place.
- `js/main.js` owns canvas creation unless explicitly refactored.
- If an adapter creates the first canvas, reuse that same canvas.
- Renderer, RAF scheduling, and input must share the same canvas object.

## DPR-aware Sizing (Strict)
- Store on the canvas:
  - `canvas.logicalWidth`
  - `canvas.logicalHeight`
  - `canvas.devicePixelRatio`
- Backing size must be:
  - `canvas.width = Math.floor(logicalWidth * dpr)`
  - `canvas.height = Math.floor(logicalHeight * dpr)`
- Render only in logical coordinates.
- Apply context scaling once; never double-scale.

## Rendering Rules
- `Renderer.render()` clears/fills using logical width/height each frame.
- Do not draw using device pixel sizes in rendering code.
- No per-frame logging in render or RAF loops.

## requestAnimationFrame (Strict)
- In WeChat, prefer `canvas.requestAnimationFrame`.
- In browser, use `window.requestAnimationFrame`.
- Do not mix canvases between RAF and rendering.

## Input Compatibility (Strict)
- Do not rely on DOM-only APIs (`getBoundingClientRect`, etc.).
- Always provide offset fallback `{ left: 0, top: 0 }`.
- Touch coordinates may be `clientX/clientY` or `x/y`; handle both.
- If `canvas.addEventListener` is missing, use `wx.onTouchStart`.

## Logging Policy
- Allowed: lifecycle logs (init, level load, turn transitions).
- Use `console.warn` / `console.error` for exceptional conditions.
- Never log inside `Renderer.render()` or per-frame loops.

## weapp-adapter Usage
- Use `js/libs/weapp-adapter.js` only if required by runtime.
- If enabled, ensure it does not create a second canvas.
- Prefer reusing `GameGlobal.canvas` when adapter is active.

## Black Screen Prevention
- Prior failure: black screen caused by multiple `wx.createCanvas()` calls,
  adapter-created first canvas, and DPR mismatch.
- Mandatory checks before merging rendering changes:
  - One canvas creation path only.
  - Renderer, RAF, and input use the same canvas object.
  - `logicalWidth/logicalHeight/devicePixelRatio` set once.
  - Backing size equals logical size * DPR.
  - Renderer clears/fills using logical dimensions.

## Working Agreement
- Do not invent scripts or commands that do not exist.
- Do not add TypeScript or type tooling unless explicitly requested.
- Keep 4-space indentation, semicolons, and single quotes.
- Use ES modules with explicit `.js` extensions in `js/`.
- Keep functions short; prefer early returns.

## Pre-PR Rendering Checklist
- Single canvas ownership verified.
- DPR sizing rules followed; scaling applied once.
- Renderer draws in logical coordinates and clears/fills background.
- RAF bound to the same canvas used for rendering.
- Input works without DOM-only APIs.
- `node tests/verification_test.mjs` still passes.

## When Unsure
- Ask for confirmation before refactoring canvas ownership.
- If any rule blocks a request, call it out explicitly.
