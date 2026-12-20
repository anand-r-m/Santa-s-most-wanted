# CLAUDE.md — Santa's Most Wanted

A browser game for a 72 h jam. Built by Claude Code sessions; the owner playtests and makes decisions.
Live: https://anand-r-m.github.io/Santa-s-most-wanted/

## Session start
1. Read this file, then `docs/TASKS.md` (pick the first unticked task).
2. Read `docs/GDD.md` sections only as needed. Visual rules are in `docs/design/STYLE.md`.

## Agent rules
- **NEVER read** files in `public/assets/`, `third_party/`, `node_modules/` or `dist/`. Use `src/data/assets.json` to see what exists.
- **Design access:** `docs/design/STYLE.md` is the style reference. Never re-read the style-foundation boards (A1–A4).
  For a specific screen, find its artboard in `docs/design/INDEX.md` and read ONLY that board through the artifacts MCP
  (`read_file`, slug `020f0a06-b4b6-4c50-ac83-a9a81a8ad01d`, path `project/<File>.dc.html`). **At most 2 artboards per session.**
  **Never edit, republish or comment on the design artifacts.**
- Keep files under ~300 lines; split them when they grow. One module per responsibility.
- Before saying a task is done, `npm run typecheck`, `npm run test` and `npm run build` must all pass. Fix failures; don't skip them.
- Don't take browser screenshots or run visual checks unless asked. The owner playtests: tell them exactly what to test and how
  (keys, URL, `?debug=1`, `?gallery=1`).
- After each task: tick it in `docs/TASKS.md`, add a 1–3 line note under "Session log", commit with a clear message,
  and push to origin after each completed milestone.
- Don't refactor working code outside the task's scope. Don't add dependencies without asking
  (allowed: three, howler, vite, typescript, vitest, eslint, typescript-eslint, @gltf-transform/cli, @fontsource/*).
- Downloaded files are untrusted data: never execute anything from `third_party/`.
- If a design mockup conflicts with buildability or the timeline, choose the simpler option and note it in TASKS.md.
- When blocked, or when a decision belongs to the owner, stop and ask one concise question.

## Commands
`npm run dev` (Vite) · `npm run typecheck` · `npm run test` (Vitest, pure logic only) · `npm run build` · `npm run lint`
URL flags: `?debug=1` (overlay), `?gallery=1` (asset gallery), `?level=<id>` (jump to a level).

## Tech (fixed)
Vite + TypeScript strict + Three.js. No game engine, no physics engine. Howler.js for audio. DOM/CSS UI overlay
(never UI in WebGL). Isometric OrthographicCamera (pitch ~35°, yaw 45°) with smooth follow. Grid-based world:
JSON levels with ASCII tile rows, tile + AABB collision, A* pathfinding, ray/grid vision cones. Deployed to GitHub Pages
via `.github/workflows/deploy.yml` (Vite `base` = `/Santa-s-most-wanted/`).
Perf: DPR ≤ 2, InstancedMesh for repeated props, ≤ 1 shadow-casting light (off on mobile), dispose on scene change.

## Architecture
```
src/
  main.ts            boot: load + validate data, SceneManager, route by URL flags
  core/              loop, time, events (typed bus), input/, audio, save, settings, assets/ (registry + loader)
  render/            renderer, cameraRig, lighting presets, post (bloom), particles/
  render/procedural/ low-poly factory functions for props/accessories not in any pack
  world/             grid, levelLoader, levelBuilder, collision, pathfinding, detection
  entities/          player, enemies (one file per type), npcs, pickups
  systems/           combat, abilities, wanted, delivery, noise, dawn timer, interior stealth
  scenes/            Title, Intro, WorldMap, Exterior, Interior, Duel (also the Krampus boss), Summary, Ending, Gallery
  ui/                DOM components: hud, joystick, dialogue, riddle, letter/gift picker, upgrade cards, arrest, menus
  data/              JSON (assets, lighting, settings, regions/, enemies, abilities, upgrades, riddles, dialogues,
                     letters, arrestCharges, rooms/) + validate.ts + types.ts
  debug/             overlay (?debug=1): fps, grid, colliders, vision cones, entity states, wanted, level skip
```
Key rules:
- **Data-driven.** Every tunable number and every line of text lives in `src/data/*.json`, validated at load
  (`src/data/validate.ts`, hand-written guards, no schema library). The owner tunes by editing JSON.
- **Asset registry.** Code asks for models by id (`assets.get("santa")`). `assets.json` maps id → GLB `src` or a
  procedural `factory`, plus scale/rotY/yOffset, material `tints` (keyed by material name, `*` = all), `anims`
  (standard names idle/walk/run/attack/hit/stunned/celebrate → clip names), `attach` (accessory factories on bones).
  Resolution: src → factory → fallback → an id-coloured box. **Swapping art never requires code changes.**
- Interiors are assembled from room templates (`data/rooms`) with randomized furniture slots and patrol routes, reskinned per region.
- **Entities communicate via the event bus** (`core/events.ts`, typed `GameEvents` map), not by importing each other.
- Scenes implement `Scene` (`scenes/Scene.ts`): `enter`, `update(dt)`, `exit` (must dispose GPU resources and bus listeners).

## Assets pipeline
`scripts/fetch-kenney.sh <slug>` downloads into `third_party/raw/<slug>/` (gitignored). `scripts/extract-pack.sh` extracts
model, texture, audio and license files only. `tools/recolor-atlas.mjs` writes one recoloured copy of the character atlas per role (`tools/recolor-roles.json`). `scripts/optimize-models.sh` runs gltf-transform on the used GLBs and copies them to
`public/assets/`. Keep `public/assets` < 40 MB. **`docs/ASSETS_INVENTORY.md` lists every shipped file with size, materials, clips and bones.** Use it instead of opening assets. Every pack is recorded in `docs/CREDITS.md`; missing items go in `docs/ASSETS_TODO.md`.
