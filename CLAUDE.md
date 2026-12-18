# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Commands

```bash
pnpm dev          # Start Vite dev server on port 5173
pnpm build        # Production build
pnpm preview      # Preview production build
pnpm typecheck    # TypeScript validation (no emit)
pnpm check:assets # Every loaded asset exists in public/assets (also runs in CI on PRs)
pnpm test         # Regression tests (node:test, tests/*.test.mjs): London clock and sun, live weather, guestbook storage, radio volume and station fallback
pnpm test:e2e     # Browser smoke test (tests/e2e/smoke.mjs, after pnpm build): Settings focus, full screen on desktop and touch, radio station switching. Set HUSH_CHROME to a Chromium path if Playwright's own browser isn't installed. Not run in CI.
```

There is no lint script. `.github/workflows/ci.yml` runs typecheck, tests, check:assets and build on every pull request. Tests import the small DOM-light modules directly under Node with stand-ins from `tests/setup.mjs`; keep new logic that is worth testing in such modules (pass browser APIs in, as `startLiveWeather` takes `fetchImpl`).

## Architecture

Hush (currently v3.1) is a browser-based cinematic 3D room visualization rendered entirely via Canvas 2D (no WebGL). It renders a lounge interior with interactive hotspots (window, TV, hi-fi, lamp, holographic cube) and a multi-pass post-processing pipeline.

**Entry point**: `src/main.ts` → `src/app.js`

### Multi-pass rendering pipeline

`src/app.js` (~1,500 lines) is the core render loop, state wiring and UI glue. Drawing code lives in split-out modules (see below). It maintains 9 offscreen canvases — one per effect pass — and composites them onto the main visible canvas each frame:

| Pass | File | Canvas var | Purpose |
|------|------|-----------|---------|
| Bloom | `src/render/passes/bloom.js` | `glowCanvas` | Glow from light sources |
| Contact shadows | `src/render/passes/contact-shadows.js` | `shadowCanvas` | Soft floor shadows |
| Atmosphere | `src/render/passes/atmosphere.js` | `airCanvas` | Haze / depth fog |
| Light wrap | `src/render/passes/light-wrap.js` | `lightCanvas` | Rim lighting / bleed |
| Material response | `src/render/passes/material.js` | `materialCanvas` | Sheen on surfaces |
| Reflection | `src/render/passes/reflection.js` | `reflectionCanvas` | Surface reflections |
| Colour grade | `src/render/passes/colour-grade.js` | `gradeCanvas` | LUT-style grading + vignette |
| Lens treatment | `src/render/passes/lens.js` | `lensCanvas` | Film grain, chromatic aberration, halation |
| Depth polish | `src/render/passes/depth-polish.js` | `depthCanvas` | Focal depth enhancement |

Each pass module exports a factory that returns a `render` function and a `composite` function. Heavy passes (atmosphere, material, reflection) are throttled — they only re-render every Nth frame. The pass order and the debug preview logic live in one `runPass` table inside `render()`.

### Performance rules (v3.1)

- **Frame cap:** `gfx.fpsCap` (30 default, 60 optional via the bottom-left menu, saved in localStorage). Rendering stops while the tab is hidden. Always schedule frames with `scheduleRender()` (one pending rAF id, cancelled on hide), never a bare `requestAnimationFrame(render)`.
- **No per-frame blur filters:** bloom, atmosphere, light wrap and reflection blur once per pass render into a `createBlurCache` (`src/render/passes/blur-cache.js`), and composite with a plain `drawImage`. Don't add `ctx.filter = 'blur(...)'` to a composite function.
- **No per-frame `shadowBlur` on props:** `drawImageFit` with a `shadow` option bakes the image plus its shadow into a sprite per render scale. The clock text glow is baked once a minute.
- **Adaptive quality** is judged on measured render work per frame against the frame cap budget, not on the frame interval.
- **Assets:** props are resized WebP (aspect ratio kept, so layout values still apply). The anime video loads only when that channel plays. Debug panels are loaded on first use (Ctrl+Shift+G, then L).
- **Sharp assets:** `HIRES` in `src/assets/loader.js` maps the backplate, city, hi-fi rack and table to `@2x` WebPs (faithful Real-ESRGAN x2plus upscales of the original art, same framing and aspect). They load only when the screen is at least ~2200 physical pixels wide; other screens use the standard files. The smaller props already have 3× headroom and need no upscale. Image code must only use relative sizes (never hard-coded source pixel coordinates), so either version works.

### Ambient and live features (v3.1)

- **`src/ui/ambient.js`**: after 25s without input the HUD fades and cursor hides, and a slow drift camera (CSS transform on `#wrap`) eases in. F (or FULL SCREEN in the bottom-left menu) toggles browser full screen with all UI hidden. If the browser refuses or has no full-screen API (iPhone), the hide-UI mode stays; any tap or move then reveals `#fsExit` (EXIT FULL SCREEN, outside the HUD) for a few seconds.
- **`src/scene/live-env.js`**: AUTO time uses the London clock, and the day/sunset/night blend is remapped so daylight and the sunset glow follow today's real London sunrise and sunset. LIVE weather (chip in the window card, on by default) polls Open-Meteo every 15 minutes; choosing a weather chip by hand turns LIVE off. `liveWeatherStatus()` gives the 'updated HH:MM' / 'not updated since' text shown beside LIVE in the window card and the menu (stale after 40 minutes).
- **City life:** `src/render/city-fx.js` is on by default in 'alive' mode: it animates light over the painted billboards (glow spill, colour drift, scan band, periodic content 'cuts', rare flicker) and adds twinkling window lights. Billboard outlines are a debug aid and always start hidden. Saved settings use the `hush_cityfx_settings_v2` key.
- **Sound:** thunder, snow/storm wind and a faint future-city ambience (window open only) are generated with Web Audio in `src/audio/engine.js`; no audio files.
- **Settings menu and shortcuts:** `src/ui/menu.js` drives the single Settings panel (`#wmUi` in index.html; its controls are real `<button>`s, and the panel is `inert` while closed, with focus returned on close), opened by the bottom-left button, the room clock or M. It holds time, weather (incl. LIVE LONDON), room (lamp, window, theme, TV), sound (master, music, rain and weather, city volume sliders, saved under `hush.volume.v1` by `setVolume` in the audio engine) and display (quality, FPS, full screen, on-screen clock). User shortcuts are only M, F and Esc (Esc closes the menu first, then leaves a focused object). Developer keys (W speaker calibration, L city panel, the debug keybinds) only work after Ctrl+Shift+G turns debug mode on. Don't add new user-facing shortcuts; add a menu control instead.
- **Optional effects:** `src/render/scene-fx.js` holds sixteen effects (the list is `FX_LIST`), each switchable in Settings → Effects and saved under `hush.fx.v1` (all on by default): lightning lighting the room, raindrops running down the glass (refraction by copying a patch of the canvas), flying cars, city colours reflected on floor and table, searchlights, tonight's real moon phase (the painted moon is mirrored into a full disc, then masked), lamp light shafts with dust, focus depth (far city softens when an object is focused, via a downscaled copy), street vent steam and a seasonal tint, plus small details: red aviation beacons on the tower tops, the plant swaying when the window is open, CRT switching on the TV (static on channel change, line-and-dot power off) and the clock colon breathing. BUILDING NOTES (`sceneNotes`) shows a rare quiet line about the building (`src/ui/presence-toast.js`); there are no simulated guests. Also: snow drifting in and rain splashing on the sill with the window open (WEATHER INDOORS), and the TV picture's colour flickering on the room (TV LIGHT ON ROOM; the anime channel samples the video into a 4×3 canvas four times a second). The lamp warms up and cools down (`state.lampGlow`), lightning has after-flashes and briefly glitches the hologram. `state.draught` / `state.draughtX` (set in app.js from the open window, gusts and weather) drive the plant, mug steam and lamp dust. Window effects are called from `drawWindowView`; room effects from `drawRoomFx` in render(). Keep new effects in this module, behind a setting, with cached sprites and no per-frame blur filters.
- **Radio:** the hi-fi's RADIO source plays SomaFM streams listed in `radioStations` in `src/scene/config.js`; PREV/NEXT change station. Each station is tried first on a CORS element (routed into Web Audio for the visualiser once it plays), then once on a fresh plain element; if both fail the label says '[ NAME UNAVAILABLE ]' and nothing retries until the station changes. Spotify is still a placeholder.

### Render modules (split out of app.js in v3.1)

- **`src/render/window-view.js`**: sky, city, moon, rain/snow, glass effects, window frame, plus the city/rain/snow particle data.
- **`src/render/props.js`**: room props via `drawImageFit` (baked shadow sprites), clock, lamp, hi-fi, TV and its channels (incl. NIGHT DRIVE), cube.
- **`src/render/cinematic.js`**: in-frame polish passes (CRT integration, window glass richness, floor polish, mug steam, micro life, cinematic grade).
- **`src/debug/layout-overlay.js`**: layout debug rects, scale guides, shadow anchor debug.

Each receives shared values once through `init(deps)` and per-frame values (the current context `cx`, debug flags) through `bindFrame()`, called by `bindModules()` in app.js whenever `cx` changes. When adding a function to one of these modules that needs a new app value, add it to that module's init or bindFrame list. `RW`/`RH` come from `src/core/constants.js`.

### Key modules

- **`src/core/state.js`** — global mutable state: time, focus, mouse, animation counters, UI DOM refs
- **`src/core/settings.js`** — saves and restores room settings (theme, lamp, TV, time mode, window, music source, manual weather) in localStorage
- **`src/core/math.js`** — shared helpers: `clamp`, `lerp`, `ease`, `gaussian`, `mixColor`, `rr` (rounded-rect draw)
- **`src/scene/config.js`** — layout positions, hotspot definitions, music track metadata
- **`src/assets/loader.js`** — preloads all PNG/video assets from `public/assets/`; exposes progress to the loader UI
- **`src/ui/controls.js`** — click/mousemove handling, hotspot hit-testing, focus management, wires DOM controls to state
- **`src/debug/controls.js`** — `Ctrl+Shift+G` enables debug mode; 80+ keybinds for live-tuning pass parameters and previewing individual passes

### Adaptive quality system

The app monitors frame rate and automatically scales render resolution (720p/900p/1080p) with hysteresis to prevent thrashing. There is also a bottom-left quality menu for manual override. Logical resolution is always 1920×1080; a `devicePixelRatio`-aware scale factor is applied.

### Interactive hotspots

Clicks on the canvas are routed through `src/ui/controls.js` against hotspot regions defined in `src/scene/config.js`. The single-focus model zooms into one hotspot at a time. Hotspots: window (weather modes), hi-fi (vinyl/Spotify/radio, play/pause), TV (ambient/anime channels), holographic cube (mood), lamp (toggle).

### TypeScript configuration

`tsconfig.json` uses `strict: false` with target ES2022. Most source files are `.js`; only the entry point is `.ts`. Type checking is lightweight — `pnpm typecheck` runs `tsc --noEmit`.

## Project Vision

Hush OS is an ambient second-monitor experience, not a normal app UI.

It should feel calm, premium, cinematic and atmospheric.

The room should feel inevitable, not obviously designed.

Avoid obvious software UI tropes where possible.

Prefer object-led interactions over cursor-led interactions.

Make small, testable changes.

Do not do large refactors unless explicitly asked.

Before changing code, explain which file will change and why.

Preserve the Canvas 2D architecture unless asked otherwise.

The long-term goal includes music/radio playback and possible TV video channels.
