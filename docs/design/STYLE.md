# STYLE.md — extracted once from the Style foundation (A1–A4)

Source: "Santa's Most Wanted — Style foundation" artboards A1 Style guide, A2 Character lineup,
A3 Prop sheet, A4 UI kit. **Do not re-read those boards.** This file is the reference.
Scene boards (05–27) are listed in `INDEX.md`. Read only the one you are implementing.

## 1. Master palette (24). Every 3D material and UI colour comes from here.
| Group | Name | Hex | Group | Name | Hex |
|---|---|---|---|---|---|
| Night | Night navy | `#0F1630` | Festive | Santa red | `#D6342E` |
| Night | Deep blue | `#1E2A55` | Festive | Deep red | `#8E1F23` |
| Night | Dusk blue | `#2E3F78` | Festive | Pine green | `#1F5E43` |
| Night | Moon blue | `#8FA8D8` | Festive | Holly green | `#3F9C5A` |
| Night | Snow shadow | `#B9C8E8` | Festive | Beard white | `#F7F3EA` |
| Night | Snow | `#E8F0FF` | Festive | Skin | `#F2B48C` (shade `#D99A73`) |
| Warmth | Window amber | `#FFB547` | Danger | Danger cyan | `#9FF3FF` |
| Warmth | Fire orange | `#FF7A2F` | G.A.S.T. | G.A.S.T. grey | `#5B6272` (shade `#474D5C`) |
| Warmth | Gold | `#F2C94C` (shade `#CFA632`) | G.A.S.T. | G.A.S.T. dark | `#343946` |
| Warmth | Kraft | `#C9A06A` (shade `#8A6A3E`) | G.A.S.T. | G.A.S.T. yellow | `#F5D90A` (shade `#A89400`) |
| Warmth | Wood | `#7A4A2C` (dark `#5A361F`) | Ink | Ink black | `#23202B` |
| Warmth | Cocoa ink | `#3A2A1A` | Paper | Paper | `#F3F0E6` |

Outline colour `#0A0E20`. Red tone triad: lit `#E8574F` / base `#D6342E` / shade `#A8282A`.

### Region accent palettes
- **R1 Snowy Village**: Ice `#BFE3F2`, Brick `#A8452E` (shade `#7E3322`, dark `#6E2A1C`), Amber `#FFB547`, Pine `#1F5E43` (`#2B7A56`, `#3F9C5A` tiers), Snow `#E8F0FF`. Timber `#DCC9A2`/`#B39C74`, stone plinth `#8A90A0`/`#5B6272`.
- **R2 Big City**: Neon violet `#8A5CFF`, Neon pink `#FF4FA3`, Sodium `#FFA15C`, Concrete `#4A4F63`, Navy `#0F1630`.
- **R3 Kerala Backwaters**: Palm `#2E8B57` (`#246E45`), Magenta `#E0468C` (`#B8336F`), Lantern cyan `#3FD0D4`, Teal night `#10302F` (ground `#0B2423`), Laterite `#B5562E` (`#8E3F20`), Kasavu `#F4EBD6` (`#DCCFB2`), walls `#E8D6B5`/`#C8B48F`.
- **R4 North Pole HQ**: Workshop `#A0673A`, Peppermint `#F08AA8`, Candy red `#D6342E`, Corp grey `#5B6272`, Caution `#F5D90A`.

### Colour budget and reserved meanings
- Per frame: 60% night blues, 22% snow, 12% amber, 6% red. **Red is reserved for Santa and gifts** so the player always finds himself.
- **Danger cyan `#9FF3FF` = can see/hear you.** Nothing else uses it (cones, detection rings, noise rings, sensor beacons).
- **G.A.S.T. yellow `#F5D90A` = the law**: tape, badges, warnings, vests.
- **Lantern cyan `#3FD0D4` is decor only**, never a cone or zone.
- **Fire-orange hatch** (`#FF7A2F` 45° stripes, alternating with 35% alpha) = boss attack zone.
- Mottos: "If it can see you, it's cyan. If it's cozy, it's amber. If it's the law, it's yellow."
- Allowed FX only: fog, bloom, snow / sparkle / smoke / coal dust, outline.

## 2. Typography (`@fontsource`)
| Role | Font | Use | Sizes |
|---|---|---|---|
| Display | **Lilita One** 400 | Title, region names, banners, big numbers, button labels | 64 / 40 / 28 px, min 28; uppercase or Title Case |
| UI | **Nunito** 700–900 | HUD, dialogue, cards, body | 24 / 18 / 16 px; min 16 on phone; weight ≥ 700 |
| Paperwork headers | **Special Elite** | Arrest report, posters, tax notices, G.A.S.T. buttons | 24+ |
| Paperwork body | **Courier Prime** 400/700 | Notice body, spec text | 16 |
| Kids' letters | **Gochi Hand** | Letters, doodles, wish lists only | 22–28 px; line height = ruling (28 px lines, rule `#C9D6EE` on `#F7F3EA`) |

Section labels: Nunito 900, 13–15 px, letter-spacing 2 px, uppercase, `#8FA8D8`. Body on dark: `#B9C8E8`.

## 3. Lighting (Three.js starting values)
- Materials: **MeshLambertMaterial, flatShading: true** + hemisphere light, so every material reads in 3 tones.
- **Exterior night (R1)**: background `#0F1630`. Fog `#1E2A55`, near 18, far 46. Hemi sky `#8FA8D8` / ground `#0F1630`, 0.55. Moon directional `#8FA8D8` 0.6 from the top-left. Windows emissive `#FFB547` at 1.6. Snow particles 400 (mobile 150).
- **Danger / searchlight**: SpotLight `#9FF3FF` 2.0, angle 0.35. Visible cone = additive mesh at 0.16. Ground disc at 0.35 plus a solid edge ring. **The ring pulses at 1 Hz while Santa is inside** (shape + pulse keeps it colour-blind safe).
- **Interior dollhouse**: no fog. Hemi `#FFB547` / `#2A1C14` 0.4. Fireplace point light `#FF7A2F` 1.4, flicker ±10%. Tree lights emissive only. Vision cones = flat mesh on the floor, `#9FF3FF` at 0.2 plus an edge line. Interior bg `#2A1C14`, floor `#5A361F`, skirting `#7A4A2C`, wall `#4A2E22`.
- **Kerala night**: background `#10302F`. Fog `#10302F`, near 14, far 38 (denser). Hemi `#3FD0D4` / `#0B2423` 0.45. Lanterns emissive gold / magenta / cyan. Water reflections = stretched quads.
- Bloom only on emissive. At most 6 real point lights on mobile.

## 4. Render filters
- A Clean / **B Outline (recommended default)**. The pixel-filter variant (C) was dropped in A2: no pixel filter, no toggle.
- Outline: inverted hull or Sobel-on-depth, colour `#0A0E20`, 2 px at 1080p (scales with DPR).

### Role readability (A2)
Each role must be identifiable at gameplay zoom from **colour + silhouette + one big prop**. Colours live in `tools/recolor-roles.json` (palette names), props/scales in `assets.json`. Scales vs base 2.0: Santa 1.15×, Elite 1.1×, kids 0.8×, Elf 0.7×.

## 5. World-building rules
- Snow caps: thick rounded slabs overhanging roof edges 0.2 m, with 2–3 chunky drips. Snow mounds against walls and fences (~80 tris per roof).
- Buildings: stone plinth, timber frame, stepped roof tiles, chunky chimneys. Bevel every edge once. Plank seams are 1–2 modelled grooves, never textures.
- Trees: pine cones (pine green with snow tiers) and round frosted puffs (moon blue `#8FA8D8` + snow), mixed 70/30 in R1.
- Density: busy edges, clear lanes. Props cluster at walls and corners (lamps, crates, barrels, fences). Santa's path stays empty and lighter.
- Props: pivot at base centre, 1 unit = 1 m, snap to a 0.5 m grid. Max 2 materials (+1 emissive). Colours only from this sheet.
- Anything that sees or hears Santa shows a **cyan zone**. Anything Santa can use gets an **[E] prompt and a soft gold outline**.

## 6. Characters (A2). Chibi, head ≈ 1/3 of height, oversized hands. Santa ≈ 1.4 m to hat tip.
| Character | Role | Tris | Read key | Colours / accessories / notes |
|---|---|---|---|---|
| Santa | Player | ~2400 | round red body + white beard + sack hump | Coat `#D6342E`/`#A8282A`, fur trim `#F7F3EA`, belt `#23202B` + gold buckle `#F2C94C`, trousers `#8E1F23`, boots `#23202B`, skin `#F2B48C`. Hat red with white bobble. Kraft sack `#C9A06A` on his back. Candy cane = separate mesh (swing). Idle bob 2 Hz, sack bounces on run. Sweat drops in Kerala (particle). |
| Tax Agent | G.A.S.T. melee | ~1400 | grey rectangle + black shades | Suit `#5B6272`/`#474D5C`, trousers `#343946`, white shirt, black tie, yellow lanyard `#F5D90A` + ID card `#F3F0E6`. Black hair, shades `#0F1630` with a cyan glint. Clipboard (wood `#A0673A`, paper) always visible. Stiff walk, no arm swing. Badge glints cyan when he spots you. |
| YouTuber Kid | raises Wanted | ~1100 | ring-light halo above head | Pyjamas `#8FA8D8`/`#6F88BE` with snow dots, pink shoes `#E0468C`, brown hair `#7A4A2C`. Phone `#23202B` with a red rec dot raised high. Ring light = emissive white torus + small cyan cone (counts as a spotter). Never attacks. |
| Camera-Trap Dad | trap / spotter | ~1600 | robe + tripod | Bathrobe `#2E3F78`/`#24336A`, belt `#8FA8D8`, slippers `#C9A06A`, bare legs, stubble. Tripod is a separate prop he plants: camera `#343946`, green emissive lens `#3F9C5A`, red dot. Robe hem flaps. |
| Drone | City spotter | ~600 | cone of cyan light | Body `#5B6272`/`#8A90A0`, arms `#343946`, rotor discs `#8FA8D8` 0.7α, yellow livery band, cyan eye. Hovers 4 m. Cone additive plus a ground ring. Hum cue. |
| The Aunty | Kerala talker | ~1800 | kasavu saree + bun + tiffin | Saree `#F4EBD6` with gold border `#F2C94C`, blouse `#8E1F23`, sleeves `#2E8B57`, skin `#B87A50`, black bun with jasmine `#F7F3EA`, gold round glasses, bindi `#D6342E`. Steel tiffin `#D3DAE5`. Walks up, blocks the path, opens dialogue; no attack. |
| Elite Agent | N. Pole, net | ~1900 | yellow vest band + net launcher | Suit `#5B6272`, black tactical vest with a yellow band, helmet `#343946` with a yellow stripe, visor `#0F1630`, earpiece. Net launcher `#343946` with a paper-white net drum. Net shot telegraphed by a cyan circle, 0.6 s. |
| Krampus | Boss | ~3000 | horns + long tongue + coat | ~2.3× Santa's height. Fur coat `#5A3A28`/`#472C1E`, dark body `#3A2E33`/`#2A2126`, bone horns `#E8DCC4`, **yellow eyes `#F5D90A`** (he's on the payroll), pink tongue `#E0468C`, chains `#8A90A0`, gold bells on the belt, **G.A.S.T. contractor lanyard + ID**. Bells jingle before each attack. |
| Sleeping Kid | interior | ~900 | nightcap + teddy | Pyjamas `#3F9C5A` with white stripes, nightcap `#E8F0FF` with a gold bobble, teddy `#A0673A`. Lies in bed in-game. Floating "zZ" `#8FA8D8`. |
| Patrol Parent | interior | ~1400 | curlers + flashlight | Robe `#1F5E43` with a holly trim, pink slippers, hair `#7A4A2C` with gold curlers. Flashlight = floor vision cone, cyan, 70°, 4 m. |
| Sleepy Dog | interior | ~700 | droopy ears + red collar | Kraft fur, white muzzle, red collar with a gold tag. Sleeps on the rug; wakes on noise ≥ 2. Sniff radius = cyan ring. |
| House Cat | City interior | ~600 | cyan glowing eyes | Kraft with wood stripes, eyes `#9FF3FF`. Sits on furniture, rotates its head to scan. |
| Grandpa | Kerala interior | ~1200 | white mundu + glasses + stick | Mundu `#F7F3EA` with a gold border, skin `#B87A50`, white hair and moustache. Sleeps in the easy chair; when woken he calls the Aunty, not the police. |
| Elf (captured) | N. Pole ally | ~800 | pointy hat + striped tights | Green `#3F9C5A`, red/white tights, gold belt. Freed elves follow Santa and throw toys for 10 s. |

## 7. Props (A3)
- **Gifts** (~100 tris, box + ribbon + bow). Colours as lit/base/shade, then ribbon:
  - Classic R1 `#E8574F/#D6342E/#A8282A`, ribbon `#F2C94C`
  - Holly R1 `#55B06E/#3F9C5A/#2E7A45`, ribbon `#D6342E` (taller)
  - Snowflake R2 `#B3C6EA/#8FA8D8/#6F88BE`, ribbon `#F7F3EA` (flat)
  - Golden (rare) `#F7DB7A/#F2C94C/#CFA632`, ribbon `#D6342E`; slows run 10%
  - Star R3 `#EC6FA6/#E0468C/#B8336F`, ribbon `#3FD0D4`
- Gift sack: patched kraft, gifts poking out; opens to the gift wheel indoors.
- Chimney: stepped brick rows, snow cap. A gold padlock decal = riddle lock (swaps to open). Smoke = particles.
- Christmas tree: 3 stacked cones, emissive bulbs and star. A **gold dashed ring** = gift drop spot (pulses when holding a gift).
- Milk & cookies: heals 1 cookie; mesh swaps to a bitten cookie. Kerala uses plum cake.
- Noisy toys: train, squeaky duck, blocks. A cyan dashed ring = noise radius, shown on approach. Step = +1 wake.
- Candy cane: twisted stripes as geometry (8 segments), red `#D6342E` on white. Swing trail = sparkles.
- Coal: faceted lumps `#343946`/`#5B6272`/`#23202B`, ember specks `#FF7A2F`. Coal Bomb bursts into coal dust.
- Star lantern (nakshatram): 5-point star, 3 colourways (gold, magenta, lantern cyan), emissive + bloom, gold tassels sway.
- Snowman: 3 stacked faceted balls, red scarf, carrot nose. Variant "informant" wears a G.A.S.T. lanyard and reports you if you stay adjacent for 2 s.
- G.A.S.T. barrier: yellow board with black diagonal stripes (separate quads), dark legs, cyan beacon (sensor: touching = Naughty +1).
- Wanted poster: the only textured prop. Render the DOM to a CanvasTexture once. Paper with a red pin, "WANTED" (Special Elite), Santa portrait on `#B9C8E8`, "2.1 BILLION COUNTS OF TRESPASSING", "REWARD: 1M COOKIES" in red.
- Drone: as in the lineup.
- Later props (scene sheets): plum cake, tender coconut (heals HOT), steel vessels (very loud), hanging cradle (sleeper), easy chair, table fan (clears HOT), houseboat (moving platform), kitchen hearth + clay chimney (Kerala entry), smart speaker (City; hears noise rings), ceiling vent (City "chimney"), water tower, parody neon signs, scanner gate (walk-through = Naughty +2), EVIDENCE tape + elf pen, candy-cane tower, Krampus bell.

## 8. UI kit (A4). All HTML/CSS over the canvas. Touch targets ≥ 48 px.
- **Buttons**: Lilita One 22 px, height 56, padding 0 26, radius 16.
  - Primary: bg `#D6342E`, text `#F7F3EA`, `box-shadow: 0 6px 0 #8E1F23, inset 0 2px 0 #E8574F`. Pressed bg `#B02B28`.
  - Kraft: bg `#C9A06A`, text `#3A2A1A`, shadow `#8A6A3E`, inset `#E2C190`. Pressed `#B88F5A`.
  - G.A.S.T.: bg `#F5D90A`, text `#23202B`, shadow `#A89400`, **Special Elite 20 px, radius 6**. Pressed `#DCC309`.
  - Disabled: bg `#343946`, text `#9AA1B2`, shadow `#23202B`.
  - Press = drop 5 px, shadow 6 → 1 px, 80 ms. Hover = lift 2 px. Focus = 3 px `#FFB547` ring.
- **Panels** (solid 8 px offset shadow in the panel's own dark tone, never blurred):
  - Gift-wrap (rewards, upgrades, region complete): red diagonal stripes `#D6342E`/`#C42F2A` 14 px, a gold ribbon strip, inner card `#F7F3EA` radius 10, shadow `#8E1F23`, radius 18.
  - Kraft (menus, settings, letters, pause): `#C9A06A`, radius 14, shadow `#8A6A3E`, green ribbon banner `#3F9C5A` across the top.
  - G.A.S.T. document (arrests, posters, notices): paper `#F3F0E6`, radius 3, shadow `#B9B4A4`, yellow tape corner, red rotated stamp ("DENIED") in Special Elite with a 3 px border.
- **Meters**
  - Health = cookies (40 px): full / bitten half / empty (dashed `#2E3F78` circle). Cookie `#C9A06A` with a `#A0673A` rim and `#3A2A1A` chips. Hit = crumb burst + 150 ms shake.
  - Naughty meter = 5 stars (34 px). Lv 1–2 amber `#FFB547`, 3–4 orange `#FF7A2F`, 5 red and flashing. Empty = `#2E3F78` outline. Each new star stamps in.
  - Dawn timer: pill bar `linear-gradient(90deg,#0F1630 0%,#2E3F78 45%,#E0468C 78%,#FFB547 100%)`, `#2E3F78` 2 px border, 22 px high. Red Santa knob (32 px, `#F7F3EA` 3 px border) moves along it. Text "04:12 TO DAWN" (Nunito 900 20 / label 14 `#8FA8D8`).
  - Gifts remaining: gift icon plus "3 / 8" in Lilita 34 (total `#8FA8D8` 24). On delivery the number pops and a "+1" toast shows.
  - Wake meter (world-space): "Zzz" Lilita `#8FA8D8`, a 14 px bar on `#0F1630` filled `#FF7A2F`. Tags: ASLEEP `#2E3F78`, STIRRING `#FF7A2F`, AWAKE! `#D6342E`.
- **Mobile controls**: a floating joystick appears where the left thumb lands (lower-left 40%): 150 px base `rgba(232,240,255,.12)` with a 3 px `.35` border, 62 px knob `#E8F0FF` with a `#8FA8D8` shadow. Right thumb arc: **Attack 96 px** red; **Dash 68** kraft; **abilities 68 / 68 / 52** `#2E3F78` with a `#0F1630` shadow. Cooldown = conic sweep `rgba(15,22,48,.78)` plus seconds in Lilita 24. Ready = one gold ring pulse. Keep the centre ~44% of the screen clear. Safe-area: `env(safe-area-inset-*) + 16px`.
- **Desktop keycaps**: 34 px, radius 8, bg `#E8F0FF`, text `#0F1630` Nunito 900 15, `box-shadow 0 4px 0 #8FA8D8`. The interact key "E" is gold `#F2C94C`/`#CFA632`. Keycaps sit under each ability slot on desktop. In-world prompts float an [E] keycap above the object.
- **Upgrade cards**: 220 px wide, kraft bg, 4 px rarity border, rarity strip on top, dark icon well `#0F1630` 110 px, title Lilita 21, sub Nunito 800 13 at .75α, desc 800 15. Rarity: COMMON `#3F9C5A`, RARE `#8FA8D8`, EPIC `#E0468C`, LEGENDARY `#F2C94C`. Examples: "Cardio (Santa has never done this): +20% move speed. He is wheezing." / "Milk & Cookies: each gift delivered restores ½ cookie." / "Diplomatic Immunity (Paperwork pending): ignore your first arrest this run."
- **Dialogue box**: kraft outer (radius 18, shadow `#8A6A3E`). Inner speaker card `#F7F3EA`: 84 px portrait well `#1E2A55`, name tag 12 px 900 letter-spacing 2 red, line Nunito 900 20. Choices are buttons, min-height 52, `#F7F3EA`, keycap number on the left, Nunito 800 17. A risky choice is yellow `#F5D90A` with a "RISKY" tag.
- **Toasts** (top-centre below the HUD; slide 12 px + fade, 2.2 s; max 2):
  - Success: pill `#3F9C5A` with text `#0F1630`, white "+1" disc, shadow `#1F5E43`.
  - Spotted: `#0F1630` with cyan text and a 3 px cyan border, "SPOTTED! · Naughty meter ↑".
  - G.A.S.T. notice: paper with Courier Prime 16 and a red "NOTICE:" in Special Elite. This is the comedy channel.
- **Icons**: 24 grid, stroke 2.5, round caps/joins, legible at 32 px. Path data:
  - Attack `M8 21V8a4 4 0 0 1 8 0v1`
  - Dash `M3 12h11M3 7h7M3 17h7M14 6l6 6-6 6`
  - Snowballs `M5 12a3 3 0 1 0 6 0a3 3 0 1 0 -6 0M14 7a2.5 2.5 0 1 0 5 0a2.5 2.5 0 1 0 -5 0M14 17a2.5 2.5 0 1 0 5 0a2.5 2.5 0 1 0 -5 0`
  - Coal bomb `M5 15a6 6 0 1 0 12 0a6 6 0 1 0 -12 0M14 9l3-4M19 4l1-1M20 7h1`
  - HO HO HO `M4 12a2 2 0 1 0 4 0a2 2 0 1 0 -4 0M11 7a7 7 0 0 1 0 10M15 4a11 11 0 0 1 0 16`
  - Reindeer `M8 21l4-6 4 6M12 15V9M12 9L8 4M8 4L6 6M8 4V2M12 9l4-5M16 4l2 2M16 4V2`
  - Gift decoy `M4 10h16v10H4zM3 7h18v3H3zM12 7v13M12 7c-2-4-6-4-5-1M12 7c2-4 6-4 5-1`
  - Chimney warp `M7 21V9h10v12M5 9h14M9 15l3-3 3 3M12 12v6`
  - Interact `M8 12V6a1.5 1.5 0 0 1 3 0v5M11 11V4.5a1.5 1.5 0 0 1 3 0V11M14 11V6a1.5 1.5 0 0 1 3 0v8a6 6 0 0 1-6 6h-1a5 5 0 0 1-4-2l-3-4a1.5 1.5 0 0 1 2.5-1.5L8 14`
  - Letter `M3 6h18v12H3zM3 6l9 7 9-7`
  - Target house `M4 11l8-7 8 7M6 10v10h12V10M10 20v-5h4v5`
  - Map `M9 4L3 6v14l6-2 6 2 6-2V4l-6 2zM9 4v14M15 6v14`
  - Pause `M8 5v14M16 5v14`
  - Settings `M9 12a3 3 0 1 0 6 0a3 3 0 1 0 -6 0M12 2v3M12 19v3M2 12h3M19 12h3M5 5l2 2M17 17l2 2M19 5l-2 2M7 17l-2 2`
  - Cardio `M3 12h4l2-5 4 10 2-5h6`
  - Milk `M7 3h10l-1 18H8zM7.5 9h9`
  - Shield `M12 3l8 3v6c0 5-4 8-8 9-4-1-8-4-8-9V6zM8.5 12l2.5 2.5 4.5-5`
- Comedy voice: G.A.S.T. paperwork, e.g. "FORM 27-B · NOTICE OF UNDECLARED COOKIES: Subject consumed 600,000,000,000 cookies. None were declared as income."
