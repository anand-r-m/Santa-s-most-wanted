# TASKS

Work top to bottom. Tick `[x]` when done (typecheck + test + build pass). Push after each milestone.
**STOP adding features 6 hours before the deadline.**

**Cut order if behind schedule:** Krampus phases 2–3 → Region 4 exterior (boss only) → Chimney Warp → Kerala boat → music polish.
**Never cut:** working mobile controls, a complete start-to-ending loop, the arrest screens, the deploy.

## SETUP
- [x] **S1 Docs**: CLAUDE.md, GDD.md, TASKS.md, design/INDEX.md, design/STYLE.md. Done when: all five exist and STYLE.md holds palette, fonts, lighting, UI and cast notes.
- [x] **M0 Scaffold**: Vite/TS/Three, folders, ESLint, Vitest, scripts, deploy workflow, debug overlay shell. Done when: a blank scene is live on GitHub Pages.
- [x] **A1 Assets**: downloads, optimization, assets.json, CREDITS.md, ASSETS_TODO.md, procedural props, characters, gallery. Done when: `?gallery=1` shows everything live.

## DAY 1 — playable core
- [x] **M1 World + rendering**: grid level loader, iso ortho camera, R1 night lighting, fog, snow, bloom on windows, pixel filter toggle. Done when: the R1 layout renders from JSON at 60 fps.
- [ ] **M2 Player + input**: movement with collision, dash, camera follow, keyboard + virtual joystick + buttons, portrait warning. Done when: playable on desktop and phone.
- [ ] **M3 Delivery loop (exterior)**: target houses, chimney prompt, gifts remaining, dawn timer, DOM HUD per board 19. Done when: delivering every marked house ends the region.
- [ ] **M4 Enemies + detection**: FSM (patrol → suspicious → chase → search → return), A*, ground vision cones, Wanted meter with spawns per level, arrest screen with charges from JSON. Done when: a tax agent can spot, chase and arrest Santa.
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
- Outline pass (STYLE recommends it as default) postponed to M14; bloom + pixel ship now.
- Fog near/far are metres behind the camera focus point (ortho camera); tune in data/lighting.json.
- R1 houses use City Kit suburban houses + procedural window glow panes; cabin-kit cottages are an M9/M14 upgrade.
- Bloom: UnrealBloomPass with a high luminance threshold instead of selective-layer bloom (cheaper; only emissives exceed it).
- Validation: hand-written type guards, no schema library (no new deps).
- Kenney models are ~0.5 m per unit: assets.json scales them ×2 (×2.6 for city buildings). Change per entry in `scale`.
- Kenney characters/holiday/city share one `colormap` atlas: `tints` multiply the whole model. Characters get their look from accessories (render/procedural/acc_*.ts) instead. Per-part palette remap is an M14 option.
- Accessory placement (`attach` pos/scale on bones head/torso/arm-left/arm-right) is a first guess. Tune it in assets.json against ?gallery=1.
- No CC0 Kerala/city-rooftop/boss music, and no Kerala architecture pack: see docs/ASSETS_TODO.md. Kerala buildings use procedural props.

## Session log
- 2026-12-20: M1: grid + level loader (regions/r1_village.json, 40×30), instanced builder, iso camera (40°, from board 08), R1 lighting/fog/snow, bloom, pixel filter (P), grid overlay (G), debug fly (WASD). Next: M2 player.
- 2026-12-20: A1: 13 Kenney packs + 8 OGA CC0 tracks (18 MB), 343 model ids (10 cast roles with accessories, 74 procedural), gallery at ?gallery=1. Inventory in docs/ASSETS_INVENTORY.md.
- 2026-12-20: M0 scaffold: Vite/TS/Three, typed bus, input, save/settings, asset registry with fallbacks, debug overlay, Pages workflow.
- 2026-12-20: S1 docs written; STYLE.md extracted from A1–A4.
