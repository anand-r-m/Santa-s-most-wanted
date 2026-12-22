# BUGS

# Stability (feature freeze sweep, 2026-12-22)

Sources: owner report, 4 read-only code audits (lifecycle, audio, memory/mobile, data/flow), the playtest bot (`tools/bot`). Audit claims were re-checked
in the code by the lead before being listed. Fix order = list order. Bot failures land in `docs/bot-reports/`.

## CRITICAL
- **S01 White screen after losing a duel (and after every other arrest)** · fixed 3c86b8f
  The duel → arrest transition did work; the arrest screen was hidden behind its own white camera flash. `.arrest-flash` starts opaque and fades with a CSS
  animation, but the arrest screen pauses the game and (since M13) `body.is-paused #ui *` froze every animation. The overlay's "1 calls · 0.0k tris" was a red
  herring: it always showed the last post-processing quad (now it counts the whole frame).
- **S02 Quit / Restart while a house or duel is loading is dropped → stuck** · fixed 8ca4328 (`SceneManager.go` is queued, the half-loaded scene is thrown away)
- **S03 One exception kills the game loop for good** · fixed 8ca4328 (guarded loop + scene enter/exit, fatal screen with "Back to home")
- **S04 iPhone: sound unlock may fail silently and never retry** · fixed · `core/audio/index.ts` unlocks on `pointerdown` and forgets the listeners before it worked. Needs a real iPhone. Now every gesture retries until sound really runs.

- **S26 Region 4 can't be finished on a phone: no USE button next to an elf** · fixed (found by the bot) · `northPoleView.ts` drew its own prompt instead of `interact:prompt`; the Kerala jetty could lose its button the same way.

## HIGH
- **S05 E in a duel / house also drives the suspended exterior** · fixed · caught next to a chimney, then E in the duel → a delivery or riddle starts underneath.
- **S06 WebGL context loss = black screen while the clock runs** · fixed 8ca4328 (pause + message + restore in place, Reload after 6 s)
- **S07 Sound never comes back after a phone call / lock / app switch** · fixed · no resume of the context or the music elements.
- **S08 Howler auto-suspends the shared audio context after 30 s** · fixed · music and ambience use the same context.
- **S09 Hidden tab keeps playing music** · fixed
- **S10 Arrest jingle, stamp and typing are muted** · fixed · the arrest pause mutes all audio.

- **S27 GPU leak: +2 textures (a shadow map) per home / credits visit on desktop** · fixed (found by chaos mode) · `HomeScene` / `CreditsScene` `exit()` never disposed the light.

## MEDIUM
- **S11 The pause menu lets keys through to the riddle / dialogue / letter below** · fixed · `ui/modalKeys.ts`
- **S12 Unknown ability id in a save crashes every duel** · fixed · `core/progress.ts`
- **S13 Kid wakes on the frame the parent catches Santa → dialogue over BUSTED** · fixed
- **S14 Krampus trigger used up while an agent's duel is starting → R4 can't be finished** · fixed
- **S15 Aunty dialogue can open during a duel wipe, and a duel over her dialogue on the ferry** · fixed
- **S16 One E press starts a delivery and boards the ferry / jumps** · fixed
- **S17 Boss music sticks after Restart; footsteps stay silent after quitting mid-ferry / mid-jump** · fixed
- **S18 Outline disappears after the first hit flash / grace blink** · fixed · `render/hitFlash.ts` clones the outline material without its shader patch.
- **S19 ~40 MB of unused MSAA canvas memory on iPhone** · fixed · everything renders through non-MSAA composer targets.

## LOW
- **S20 "Dawn broke" can stack on the parent's arrest** · fixed
- **S21 Wrong-typed settings in a save (volume "loud") → NaN gain; a save from a newer version is overwritten** · fixed
- **S22 Portraits leak a few bone textures per dialogue** · fixed
- **S23 Tutorial chip sits on top of the arrest report** · fixed
- **S24 Drone hum can follow Santa indoors; base music can be dropped when all 4 slots are busy** · fixed
- **S25 Per-frame allocations in the vision cones / emitter list** · deferred (no measured hitch)

# M9–M12 sweep (2026-12-22)

Source: 4 read-only region audits (git diff of each milestone, data files, `npx vitest run`, headless Chromium with console capture + debug overlay),
then spot-checked against the code in the main session. Owner bugs: none listed yet (the template's slots were empty).
Baseline: typecheck clean, lint clean, 51 files / 536 tests pass, **zero console errors/warnings in all 4 regions**.

Severity: CRITICAL crash/soft-lock/blocker · HIGH breaks a mechanic · MEDIUM wrong but playable · LOW cosmetic.
Status: `fixed <commit>` · `won't fix` · `not a bug` · `deferred` (belongs to a later milestone).
**Summary (end of sweep): 0 open of 29: 22 fixed · 2 deferred to M15 audio (B11, B19) · 3 won't fix (B07 intended, B27 debug-only, B28 data-only) · 2 not a bug (B23, B25).**

## CRITICAL
None found.

## HIGH
- **B01 [HIGH] R4 — Boss-loss arrest screen does not pause the game** · fixed 768fa88
  Lose to Krampus → arrest paper shows, but `pause` is never set (the normal stealth arrest sets `pause.set('arrest')`), so the dawn
  clock keeps ticking behind it; if it hits 0 the "Dawn broke" card stacks on top of the arrest card. The arrest `close` is also not
  registered in `cleanups` (leaks the layer if the scene exits while it is up). Suspect: `src/scenes/ExteriorScene.ts` `resume()`, `outcome === 'lose'`.
  Fix: mirror `stealthLoop.ts` (`pause.set('arrest', true)`, clear on retry/home/exit, push close to cleanups).
- **B02 [HIGH] R4 — Dawn can run out mid-boss and throws away the boss checkpoint** · fixed 768fa88 (owner: dawn freezes during the boss)
  The dawn clock runs through every duel (GDD rule), including the boss. If it hits 0 during the fight, the fail card pauses the
  duel and Retry restarts all of R4 (5 elves again), not the boss. (The audit's "duel keeps running under the card" was wrong: the
  card pauses the scene stack.) Repro: `?level=r4_pole&debug=1` → `boss` → `dawn → 61 s` → wait.
  Proposed fix: freeze the dawn clock while the Krampus duel is active (the boss is the finale; the GDD only specifies normal duels). ~5 lines.

- **B29 [HIGH] All — GPU memory leak on every retry / scene change** · fixed 86bbcb4
  Found in the full-run check (not by the audits). Each exterior enter leaked ~50 geometries, a 2048² shadow-map depth texture
  (~16 MB) and ~10 bone textures: scene `exit()` detached enemies / region views before the `disposeObject` sweep, and the sweep
  never disposed lights or skeletons. Fix: sweep first; dispose lights + skeletons. Counts now flat across retries (debug overlay `leaks` line).

## MEDIUM
- **B03 [MEDIUM] R1 — Tutorial chip carries over into duels/interiors** · fixed ab31304
  `Tutorial.setScope()` changes scope but keeps the current chip, so "Move with WASD…" sits over a duel for its full duration.
  Repro: `?debug=1`, PLAY, wait for the move chip, `duel: tax agent`. Suspect: `src/systems/tutorial.ts` `setScope`. Fix: `clear()` on a real scope change.
- **B04 [MEDIUM] R1 — A tutorial hint can be marked seen without ever showing** · fixed ab31304
  `enqueue()` adds the id to `save.seen` immediately; `update()` drops queued hints whose scope was left. The interior suppresses its
  own tiptoe toast when the tutorial "wants" tiptoe, so entering a house quickly loses both, forever. Same for duel hints.
  Suspect: `src/systems/tutorial.ts` `enqueue`/`update`. Fix: mark seen when the hint becomes current.
- **B05 [MEDIUM] R1 — No "exit ready" hint in later houses during the first run** · fixed ab31304
  `InteriorScene.ts` uses `if (!ctx.tutorial.active)` for the exit toast; the exit chip is already seen, so houses 2–5 show nothing.
  Fix: `if (!ctx.tutorial.wants('exit'))` (like the tiptoe line).
- **B06 [MEDIUM] R2 — Security guard Baton Combo comes out wrong after a mid-combo stun** · fixed 44e236e
  `DuelSim.comboStep/comboTimer` are only reset after swing 2; a HO HO HO stun mid-combo leaves them set, so the next combo skips swing 1
  and fires swing 2 early (doesn't match its telegraph). Suspect: `src/systems/duel/duelSim.ts` ~381–392. Fix: reset when the AI leaves `active`.
- **B07 [MEDIUM] R2 — Cat meow sets off the smart speaker (indirect parent alert)** · won't fix (owner: intended)
  Cat meow (radius 4.2) is ~3.2 tiles from the speaker (listen 4.5) → "SANTA DETECTED" 12-radius noise. The code comment says the cat
  "never alerts the parent directly"; the relay may or may not be intended. Fix if unwanted: ignore `cat_meow` in `SmartSpeakerHazard.hear`.
- **B08 [MEDIUM] R3 — Tourist houseboat can spot Santa right at spawn** · fixed bbf3685
  Player spawn `[4,11]`, houseboat route starts `[4,14]` (range 6.8, faces the bank). Intermittent "Tourist filming! (+1 Wanted)" with no input.
  Fix (data): start the route further east in `src/data/regions/r3_kerala.json`.
- **B09 [MEDIUM] R4 — Yard gate is visual only; Santa can walk into the yard before freeing the elves** · fixed c6474e6 (owner: gate blocks)
  Row 10 has a walkable 2-tile gap; the gate mesh has no collider. Not a soft-lock (the boss only triggers after the gate opens), but the
  mechanic isn't enforced. Fix: make the gap solid and clear it when the gate opens (grid mutation + collision rebuild; >10 lines).
- **B10 [MEDIUM] R2 — Drone/searchlight alerts and Wanted reinforcements ignore roof reachability** · fixed f2401b4
  Nearest chaser by straight-line distance may be on another roof (abyss is solid) and can never path to Santa. Fix: prefer chasers with an A* path / same roof.
- **B11 [MEDIUM] R4 — `boss:music` / `boss:phase` have no listener (no boss music)** · fixed in M15 (boss tracks per phase via audio.json)

## LOW
- **B12 [LOW] R2 — Jump prompt stays up mid-air; landing pad can bounce Santa straight back** · fixed b7d2db6 (`rooftopView.ts` ~320–340). Fix: clear the prompt on jump start, short landing cooldown.
- **B13 [LOW] R2 — Zipline `z_sw_cn` start pad renders inside the water tower** · fixed b7d2db6 (`r2_city.json`). Usable from the next tile. Fix: move `from` to `[11,19]`.
- **B14 [LOW] R2 — Woken cat walks through walls/furniture** · fixed b7d2db6 (`apartmentHazards.ts` follow branch). Fix: pass an `isSolid` check.
- **B15 [LOW] R2 — Guard `backup` move hard-codes damage 1** · fixed b7d2db6 — instead of `m.damage` (`duelSim.ts` ~399).
- **B16 [LOW] R2 — Flashlight glare is a full-screen 0.72 white flash** · fixed b7d2db6 (0.4 from `duels.json` `timing.glareFlash`, a quarter of that with Reduce Shake).
- **B17 [LOW] R1 — "Stay out of the cones!" chip can fire before "Move with WASD"** · fixed c39478c — the scope's first timed tip always shows first (enemy within 12 tiles of spawn on frame 1; `tutorial.json` `enemyNearTiles`).
- **B18 [LOW] R1 — Hint chip can overlap the duel ability bar on phones** · fixed c39478c — raised above the bar in duels (`interior.css` `.hint-chip` bottom-centre). Unverified on touch.
- **B19 [LOW] R3 — `carol_drum` SFX id is not defined** · fixed in M15 (carol_drum synthesized, spatial). Was: no gameplay SFX id is mapped yet (`lock_click`, `siren_chirp`, `carol_drum` all no-op), so this is the audio milestone's wiring.
- **B20 [LOW] R3 — `KeralaView.dispose()` doesn't dispose its geometries/materials** · fixed 86bbcb4 (the exterior exit sweep now runs first and covers its root) (light pools, mist, reflections, fireflies, sweat drops). Small GPU leak per R3 retry.
- **B21 [LOW] R3/R4 — Hard-coded English strings** · fixed 63258c1 + d7d701d → `data/regionText.json` (Aunty/grandpa pops, sweat barks, "All aboard the vallam!", elf prompts, "All 5 elves rescued!", "ELVES RESCUED"). Breaks the "text in JSON" rule.
- **B22 [LOW] R4 — Elf cage riddle header totals are 0** · fixed d7d701d (`RiddleLock` total = locked houses = 0 in R4). Fix: pass the riddle-elf count.
- **B23 [LOW] R3 — Grandpa has no collider** · not a bug: he sits in the solid `grandpa_chair` slot on the same tile.
- **B24 [LOW] R3 — Ferry ride isn't frozen during an Aunty dialogue** · fixed 63258c1.
- **B25 [LOW] R4 — "SPOTTED!" text in the DOM right after load** · not a bug: the toast element is always in the DOM (hidden); headless innerText reads it.
- **B26 [LOW] Flow — After the route is complete, every later draft goes to the Ending** · fixed f314188 (only the final region's draft leads to the ending).
- **B27 [LOW] Debug only — `complete region` skips `region:complete` (tutorial never finishes); `boss` + win saves `gameComplete` with 0/5 elves.** No player impact · won't fix.
- **B28 [LOW] R2 — `roofs[].height` parsed but unused** (all roofs flat). Data only · won't fix (no gameplay effect; roofs stay flat by design for now).

## Not verified headless (manual playtest)
Real elf rescue + gate opening, a full boss win → ending, ferry ride, Aunty catch, carol hiding, grandpa meter, apartment cat/speaker,
real jumps/ziplines, mobile 844×390 layout of the boss HUD/bark and hint chip. Headless SwiftShader ran at ~20 fps, too slow to walk routes.

## Full-run check (2026-12-22, headless, one session)
Home → R1 → R2 → R3 → R4 → Ending, with a duel + 2 dawn-fail retries per region, a boss loss → arrest → Retry boss → win.
0 console errors/warnings. Debug `leaks` line (listeners · geo · tex · dom) flat across retries in every region
(e.g. R2 50·282·34·248 → 50·285·34·249 → 50·282·34·250; R4 boss in/out 53·350 ↔ 50·252). Dawn frozen during the boss and behind
the boss arrest (419 → 419). Save after the run: all 4 regions completed.
