# TASKS

Work top to bottom. Tick `[x]` when done (typecheck + test + build pass). Push after each milestone.
**STOP adding features 6 hours before the deadline.**

**Cut order if behind schedule:** Krampus phases 2–3 → Region 4 exterior (boss only) → Chimney Warp → Kerala boat → music polish.
**Never cut:** working mobile controls, a complete start-to-ending loop, the arrest screens, the deploy.

## SETUP
- [x] **S1 Docs**: CLAUDE.md, GDD.md, TASKS.md, design/INDEX.md, design/STYLE.md. Done when: all five exist and STYLE.md holds palette, fonts, lighting, UI and cast notes.
- [x] **M0 Scaffold**: Vite/TS/Three, folders, ESLint, Vitest, scripts, deploy workflow, debug overlay shell. Done when: a blank scene is live on GitHub Pages.
- [x] **A1 Assets**: downloads, optimization, assets.json, CREDITS.md, ASSETS_TODO.md, procedural props, characters, gallery. Done when: `?gallery=1` shows everything live.

- [x] **A2 Character readability + gallery cleanup**: pixel filter removed, gallery shows the 10 roles first (one row, one label each, base models collapsed), per-role recoloured atlas + scale + big accessories. Done when: the owner can name every role in `?gallery=1` without reading labels.

## DAY 1 — playable core
- [x] **M1 World + rendering**: grid level loader, iso ortho camera, R1 night lighting, fog, snow, bloom on windows. Done when: the R1 layout renders from JSON at 60 fps.
- [x] **M2 Player + input**: movement with collision, dash, camera follow, keyboard + virtual joystick + buttons, portrait warning. Done when: playable on desktop and phone.
- [x] **M3 Delivery loop (exterior)**: target houses, chimney prompt, gifts remaining, dawn timer, DOM HUD per board 19. Done when: delivering every marked house ends the region.
- [x] **M4 Enemies + detection**: FSM (patrol → suspicious → chase → search → return), A*, ground vision cones, Wanted meter with spawns per level, arrest screen with charges from JSON. Done when: a tax agent can spot, chase and arrest Santa.
- [ ] **M5 Interiors v1**: chimney → interior (dollhouse cut-away), one room template, wake meter, noise from movement and toys, a patrolling parent, place the gift, exit. Done when: the full outside → inside → outside loop works.

## DAY 2 — full systems + regions 1–3
- [ ] **M6 Combat**: melee, cookie health, enemy HP + stun, 3 starting abilities with cooldown UI + VFX, hit feedback (flash, knockback, shake). Done when: Santa can fight off and stun a tax agent with all 3 abilities.
- [ ] **M7 Riddles + dialogue**: data-driven chimney riddles, talk-your-way-out, the kid's letter + gift picker, milk & cookies. Done when: every interaction's text comes from JSON and its outcome affects Wanted or health.
- [ ] **M8 Progression**: dawn summary, upgrade draft (1 of 3), ability unlocks, world map, region flow, localStorage save. Done when: finishing R1 leads through summary → draft → map → R2, and a reload keeps progress.
- [ ] **M9 Region 1 content**: layout, all its enemies, 3+ room templates, tutorial prompts. Done when: R1 is playable start to finish with all 3 enemy types.
- [ ] **M10 Region 2 City**: rooftops + jump points, drones, searchlights, apartment interior. Done when: R2 is playable start to finish.
- [ ] **M11 Region 3 Kerala**: lantern lighting preset, canals + boat crossing, Aunty dialogue enemy, Kerala interior. Done when: R3 is playable start to finish.

## DAY 3 — finale + polish
- [ ] **M12 Region 4 + Krampus**: 3 phases, telegraphs, boss health bar. Done when: Krampus can be beaten and the game reaches the ending.
- [ ] **M13 Front end**: title, intro news frames, pause/settings, ending, credits. Done when: a fresh visitor goes from title to credits with no debug flags.
- [ ] **M14 Art pass**: tune scales, tints and lighting against the designs; replace remaining placeholders. Done when: the gallery shows no fallback boxes and each region matches its board's palette.
- [ ] **M15 Audio + juice**: music per region, SFX, particles, transitions. Done when: every region has music and every core action has an SFX.
- [ ] **M16 Mobile QA + perf + final deploy + a 60-second demo checklist**. Done when: 30+ fps on a mid-range phone, the deploy is green and `docs/DEMO.md` exists.

## Decisions / simplifications
- Fullscreen element = the whole page (`<html>`), not `#game`, so the DOM overlays stay visible. Android uses `pointerup` (touch activation) not `pointerdown`.
- Base Santa model already has a red cap with a dark visor and a small moustache: our hat sits on its crown, the beard starts below the mouth.
- M2: camera bounds clamp is a fixed focus margin (`camera.boundsMargin` in player.json), not exact frustum maths: an iso camera on a rectangular map always shows some void at corners. Minimal pause card now; the real pause/settings menu is M13.
- Outline pass (STYLE recommends it as default) postponed to M14; bloom ships now (pixel filter removed in A2).
- Fog near/far are metres behind the camera focus point (ortho camera); tune in data/lighting.json.
- R1 houses use City Kit suburban houses + procedural window glow panes; cabin-kit cottages are an M9/M14 upgrade.
- Bloom: UnrealBloomPass with a high luminance threshold instead of selective-layer bloom (cheaper; only emissives exceed it).
- Validation: hand-written type guards, no schema library (no new deps).
- Kenney models are ~0.5 m per unit: assets.json scales them ×2 (×2.6 for city buildings). Change per entry in `scale`.
- Kenney characters/holiday/city share one `colormap` atlas: `tints` multiply the whole model. Characters get their look from accessories (render/procedural/acc_*.ts) instead. Per-part palette remap is an M14 option.
- A2: role characters use `tools/recolor-atlas.mjs` (config `tools/recolor-roles.json`, colours = palette.ts names) → `public/assets/models/characters/roles/role_<id>.glb`, each with its own atlas. Role `tints` removed (they multiplied the whole model). Re-run the script after editing the JSON. Accessory size = `attach.scale`; tune against ?gallery=1.
- Accessory placement (`attach` pos/scale on bones head/torso/arm-left/arm-right) is a first guess. Tune it in assets.json against ?gallery=1.
- No CC0 Kerala/city-rooftop/boss music, and no Kerala architecture pack: see docs/ASSETS_TODO.md. Kerala buildings use procedural props.

- M3: gifts counter shows DELIVERED / total (matches board 19). Minimap and the desktop ability bar / pause button from board 19 are left for later (M6 / M13); desktop pause is Esc, touch pause is the existing button. Wreath is procedural (no door position in the house models), placed on the camera-facing wall between the windows.
- M4: "Accept fate" on the arrest screen restarts the region like Retry until the world map exists (M8). Cones turn red when spotted (owner's call; STYLE reserves red for Santa/gifts). Cones use normal alpha, not additive (additive vanishes on bright snow); tune `cone.*` in enemies.json. Legend/props get an `opaque` flag (default = solid for legend, false for props): fences and lamps are solid but see-through. Outdoors only the dash makes noise (movement/toy noise is M5). The HUD shows whole Wanted levels only; a filming kid's partial progress isn't drawn.

## Session log
- 2026-12-20: M4: enemies + detection. `world/sight.ts` (DDA raycast/LOS on a new opaque layer), `world/detection.ts` (reusable watchers: cone + near circle + hearing, awareness 0→1 with centre/distance factors and a spotted latch, DetectionSystem at a fixed 10 Hz), `world/pathfinding.ts` (A* 8-dir, no corner cutting, smoothing). `entities/enemies/`: shared FSM `brain.ts` + one brain per kind (`taxAgent.ts` chase, `youtuberKid.ts` film, `cameraTrap.ts` trigger/rearm), `mover.ts` (throttled repaths), `enemy.ts` (model, cone, facing/scan), `spawn.ts`. `systems/wanted.ts` (heat → level 0–5, decay after a delay, spawn table rows once per attempt). `scenes/exterior/stealthLoop.ts` wires it all + arrest flow (BUSTED beat → `ui/arrest.ts` per board 23, charges in `data/arrestCharges.json`); `stealthDebug.ts` adds per-enemy state/awareness/A* count, path lines, undetectable, Wanted ±. Tunables: `data/enemies.json`; R1 placement + reinforcements in `r1_village.json` (`spawns.enemies`, `wanted`). 41 new tests incl. a headless R1 integration test (agent spots → chases → catches).
- 2026-12-20: M3 fixes: dawn is now a colour shift only (exposure + bloom untouched; hemi/moon/fill multipliers 1.05/1.0/1.5 → total ≤1.3× night, unit-tested; key light swings to a low angle; background navy→purple→orange; fog dusty pink; snow floor + flakes → peach; windows dim to 0.6). All in `delivery.json` `dawn.look`. Debug: slider "dawn 0→1" scrubs it ("sky: auto" returns to the timer). Gifts counter = delivered / total, label DELIVERED. Note: the sky gradient is only seen at the map edge (iso camera looks down), so most of the dawn feel comes from light + fog + snow colour.
- 2026-12-20: M3: delivery loop. `systems/` (DeliveryState, DawnTimer, DeliverySystem: pure + bus, 17 tests), `data/delivery.json` (all numbers + HUD/card text), R1 dawnSeconds 360. Flow: `input:interact` near a pending target → `delivery:start` → (M3: `entities/deliveryAnim.ts` hop + gift into chimney; **M5 deletes it and its interior scene emits `delivery:complete`**) → `delivery:done` → markers/HUD update; all done → `region:complete`; clock 0 → `region:failed`. Markers/wreath/sparkles in `entities/targetMarkers.ts`, sky warming in `render/dawnSky.ts` (last 60 s), HUD `ui/hud.ts` + `styles/hud.css` (board 19), edge arrows `ui/offscreenArrows.ts`, "E — Deliver" chip `ui/prompt.ts`, placeholder cards `ui/regionCards.ts`. HUD already follows `wanted:changed` / `player:damaged` (M4/M6 only need to emit). Wiring lives in `scenes/exterior/regionLoop.ts`. Debug buttons: dawn −50 s / → 61 s / +10 s.
- 2026-12-20: M2c: world scale. `settings.json` `world.characterScale` (0.75, all character models + accessories) and `camera.zoom` (1.25, effective view height = viewHeight / zoom). Santa: hat 0.7× (pivot = crown), beard ≈40% (pivot = chin, ends mid-chest, belt/suit visible), base cap + black fringe recoloured white via `tools/recolor-roles.json` (`hat: beard`, `fringeY` = height above which dark eye-strip cells become hair; re-run `node tools/recolor-atlas.mjs santa`). Other roles unchanged: accessories are children of the scaled model so proportions are preserved.
- 2026-12-20: M2b: fullscreen per platform (Android auto on first tap + landscape lock + pause/resume on exit; desktop button + F; iPhone none + one-time Add-to-Home-Screen tip; PWA manifest `display: fullscreen`, icons from `tools/make-icons.mjs`, relative URLs for the Pages subfolder). Santa redo: floppy hat on the crown + fur band, bigger beard, smaller low sack (neck at shoulder height), smaller belly/belt, `girth` 1.15 (new optional assets.json field: x/z multiplier). Accessories are now in bone-local model units (attach.scale 1); measured with `tools/inspect-bones.mjs`.
- 2026-12-20: M2: Santa on the grid (AABB-vs-tile collision with sub-stepping, accel/decel, dash with i-frames + puff VFX), idle/walk/run weight blend, look-ahead camera clamped to level bounds with `boundsMargin`, floating joystick + thumb-arc buttons + pause (board 19), key hint bar, rotate-phone overlay + minimal pause card. Tunables: `src/data/player.json`; texts: `src/data/ui.json`. Attack/abilities/interact only emit `input:*` events. Debug: `free cam` button toggles the old fly camera.
- 2026-12-20: A2c: role fixes (kid handheld ring light, no cones; yellow vest + short hip net launcher; grandpa cardigan/striped pyjamas/moustache; elf hat 50%; dad tripod chest-high; Santa attach offsets recomputed from bone bboxes: head y 0..0.33, torso back z -0.13, hands at bone-local (±0.26,0,0.08) rotated ∓45° to stay upright). Gallery: roles-only by default, props on demand, Prev/Next + role chips, orbit cam default (Game cam toggle), pan ×3.
- 2026-12-20: A2b: gallery uses the real CameraRig (WASD pans, 'Orbit cam' toggle), Santa centred first, roles 3 m apart, labels follow each head bone, props sections laid out below in screen space. Ground = #B9C8E8 (was near-white → overexposed). New `render.glowMax` (settings.json) caps procedural emissives in gallery and game; ring light 0.8.
- 2026-12-20: A2: pixel filter removed everywhere (code, settings, docs). Gallery: 10 roles in one screen-horizontal row, base models collapsed behind a panel toggle. 10 per-role atlases, per-role scales (santa 1.15×, elite 1.1×, kids 0.8×, elf 0.7×), accessories enlarged 1.3–2.8×.
- 2026-12-20: M1: grid + level loader (regions/r1_village.json, 40×30), instanced builder, iso camera (40°, from board 08), R1 lighting/fog/snow, bloom, grid overlay (G), debug fly (WASD). Next: M2 player.
- 2026-12-20: A1: 13 Kenney packs + 8 OGA CC0 tracks (18 MB), 343 model ids (10 cast roles with accessories, 74 procedural), gallery at ?gallery=1. Inventory in docs/ASSETS_INVENTORY.md.
- 2026-12-20: M0 scaffold: Vite/TS/Three, typed bus, input, save/settings, asset registry with fallbacks, debug overlay, Pages workflow.
- 2026-12-20: S1 docs written; STYLE.md extracted from A1–A4.
