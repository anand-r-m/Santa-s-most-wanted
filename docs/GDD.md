# SANTA'S MOST WANTED — Game Design Document

Jam: "Slop and Drop" (72 h, AI-built). Platform: browser (desktop + phone, landscape).
Tone: cozy Christmas + deadpan bureaucratic comedy. Visuals: see `docs/design/STYLE.md`.

## 1. Premise
The **Global Anti-Santa Taskforce (G.A.S.T.)** has put a bounty on Santa for 2.1 billion counts
of trespassing and undeclared income. On Christmas Eve he must deliver every gift before dawn
while the world hunts him.

## 2. Core loop (one region = one night)
1. **Exterior: chase + combat.** Santa moves around an isometric town. A dawn timer counts down and target houses are marked.
   Being seen raises the **Naughty (Wanted) meter, levels 0–5**. Higher levels spawn more and tougher chasers.
   If he's caught, the **arrest screen** shows a funny charge per enemy type, then he retries the region.
2. **Chimney.** Each target house has a **riddle lock** (multiple choice) or a trap. A wrong answer makes noise and raises Wanted by 1.
3. **Interior: stealth.** He drops down the chimney into a **dollhouse cut-away** (roof and front walls hidden) of a 1–2 room house.
   - The sleeping kid has a **wake meter**. A patrolling parent or pet has **vision cones**. Toys are noisy. **Milk & cookies** heal.
   - Read the kid's **letter**, pick the right gift from the sack, place it under the tree and leave by the chimney.
   - If the kid wakes, Santa has to **talk his way out** (multiple choice). Success puts the kid back to sleep. Failure means Wanted +2 and an alerted parent.
4. **Region complete.** A dawn summary shows gifts delivered, times spotted and kids woken, with a rating of
   **Nice / Naughty / Legally Questionable**. Then he picks **1 of 3 upgrade cards** and returns to the world map for the next region.

## 3. Combat
- Candy-cane melee, **dash** (short invulnerability), **3 ability slots** with cooldowns.
- Starting abilities: **Snowball Volley** (ranged), **Coal Bomb** (area damage + slow), **"HO HO HO!"** (area stun).
- One unlock per region: **Reindeer Charge**, **Gift Decoy** (enemies chase a fake present), **Chimney Warp** (teleport between marked chimneys).
- Health is shown as **cookies** (half-cookie steps).

## 4. Regions
| # | Region | New enemies / mechanics |
|---|---|---|
| 1 | Snowy Village (tutorial) | Tax agent (melee chaser), YouTuber kid (raises Wanted, never attacks), camera-trap dad (static trap that triggers Wanted) |
| 2 | Big City Rooftops | Surveillance drones (patrol paths, spotlight cones), searchlights, rooftops linked by jump points. Apartment interior with a cat. |
| 3 | Kerala Backwaters | Star lanterns, palms, canals, a boat crossing. **Neighbourhood Aunty** stops Santa and forces a dialogue (bad answers cost time). No snow; Santa "sweats" (HOT status). |
| 4 | North Pole HQ Raid (finale) | Elite agents with net launchers, then **KRAMPUS**: 3 phases with telegraphed attacks drawn on the ground (fire-orange hatch). |

## 5. Progression and screens
- An upgrade draft between regions (cards in `data/upgrades.json`). Unlocked regions and upgrades persist in localStorage.
- Screens: title, intro "breaking news" (3–4 frames), world map, pause/settings (volume, pixel filter), arrest, dawn summary, upgrade draft, ending, credits.

## 6. Controls
- Keyboard: WASD/arrows move, J/Space attack, Shift dash, 1/2/3 abilities, E interact, Esc pause.
- Touch: floating virtual joystick bottom-left, action buttons in a thumb arc bottom-right (≥ 48 px), safe-area insets. Landscape only; portrait shows a "rotate your phone" prompt.

## 7. Detection rules (summary; numbers live in JSON)
- Vision cone = angle + range + grid line-of-sight. Inside the cone, suspicion builds; at full suspicion the enemy is "spotted" and Wanted goes up.
- Enemy FSM: patrol → suspicious → chase → search → return.
- Noise = an event with a radius; enemies or sleepers inside it react.
- Wanted level → spawn table per region.
