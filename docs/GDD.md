# SANTA'S MOST WANTED — Game Design Document

Jam: "Slop and Drop" (72 h, AI-built). Platform: browser (desktop + phone, landscape).
Tone: cozy Christmas + deadpan bureaucratic comedy. Visuals: see `docs/design/STYLE.md`.

## 1. Premise
The **Global Anti-Santa Taskforce (G.A.S.T.)** has put a bounty on Santa for 2.1 billion counts
of trespassing and undeclared income. On Christmas Eve he must deliver every gift before dawn
while the world hunts him.

## 2. Core loop (one region = one night)
1. **Exterior: stealth + chase.** Santa moves around an isometric town. A dawn timer counts down and target houses are marked.
   Being seen raises the **Naughty (Wanted) meter, levels 0–5**. Higher levels spawn more and tougher chasers.
   If a house parent catches him indoors, the **arrest screen** shows a funny charge and he retries the region. Outside, G.A.S.T. agents and guards always start a **duel** (section 3), civilians only shout for an agent, and only a lost duel or the dawn ends the night.
2. **Chimney.** Each target house has a **riddle lock** (multiple choice) or a trap. A wrong answer makes noise and raises Wanted by 1.
3. **Interior: stealth.** He drops down the chimney into a **dollhouse cut-away** (roof and front walls hidden) of a 1–2 room house.
   - The sleeping kid has a **wake meter**. A patrolling parent or pet has **vision cones**. Toys are noisy. **Milk & cookies** heal.
   - Read the kid's **letter**, pick the right gift from the sack, place it under the tree and leave by the chimney.
   - If the kid wakes, Santa has to **talk his way out** (multiple choice). Success puts the kid back to sleep. Failure means Wanted +2 and an alerted parent.
4. **Region complete.** A dawn summary shows gifts delivered, times spotted and kids woken, with a rating of
   **Nice / Naughty / Legally Questionable**. Then he picks **1 of 3 upgrade cards** and returns to the world map for the next region.

## 3. Combat (1v1 duels)
- **No fighting in the open world.** Outside, Santa only moves, dashes (short invulnerability) and interacts; escaping is stealth, running, dashing and breaking line of sight.
- **A tax agent or elite agent that catches Santa** (touch while chasing, Santa not mid-dash) starts a **duel**: swirl wipe, a VS card with a funny title, then a small circular arena themed per region (R1: the village square with lanterns, string lights and watching villagers). Only one duel runs at a time, every other enemy freezes, the dawn timer keeps running.
- **Santa in a duel:** move, **3-hit candy-cane combo** (third hit knocks back harder), **dash** (its i-frames are the dodge) and 3 abilities that exist only here: **Snowball Volley** (ranged damage), **Coal Bomb** (damage + blinds the enemy 2 s: its attacks miss), **"HO HO HO!"** (stun 2.5 s: a free punish window). Cooldowns shown as a sweep + seconds.
- **Enemies** have an HP bar with their name and a fixed list of moves (data/duels.json). Every move = **windup** (ground telegraph + floating move name) → **active** → **recovery** (the punish window). They never attack without a telegraph.
  - Tax agent, 12 HP: Clipboard Swipe (fast, short, 1), Audit Lunge (long charge, 2, long recovery), Paperwork Barrage (3 thrown forms, 1 each).
  - Elite agent, 20 HP (later regions): Taser Jab, Compliance Charge, **Net Launcher** (slow projectile; netted 1.5 s, mash to escape; a dash dodges it).
- **Health** is **cookies** (5, persists between duels; milk & cookies indoors heal 1). **Lose** all of them: arrest screen with a "resisting arrest" charge.
- **Win:** the enemy is **gift-wrapped** (it stays out for the rest of the region), Wanted +1, and Santa is invisible for 4 s to slip away. **Escape** (button after 8 s): costs 1 cookie, 3 s of grace, the enemy is stunned 4 s.
- Santa never attacks kids or parents; interiors have no combat (a parent who catches him arrests him).
- One unlock per region: **Reindeer Charge**, **Gift Decoy** (enemies chase a fake present), **Chimney Warp** (teleport between marked chimneys).
- The Krampus boss (M12) reuses the duel scene with its own `duels.json` entry and special moves.

## 4. Regions
| # | Region | New enemies / mechanics |
|---|---|---|
| 1 | Snowy Village (tutorial) | Tax agent (melee chaser), YouTuber kid (raises Wanted, never attacks), camera-trap dad (static trap that triggers Wanted) |
| 2 | Big City Rooftops | Surveillance drones (patrol paths, spotlight cones), searchlights, rooftops linked by jump points. Apartment interior with a cat. |
| 3 | Kerala Backwaters | Star lanterns, palms, canals, a boat crossing. **Neighbourhood Aunty** stops Santa and forces a dialogue (bad answers cost time). No snow; Santa "sweats" (HOT status). |
| 4 | North Pole HQ Raid (finale) | Elite agents with net launchers, then **KRAMPUS**: he has impounded the sleigh, taunts Santa after every freed elf, and hunts him down after the last one (the fight can't be avoided); 3 phases with telegraphed attacks drawn on the ground (fire-orange hatch). |

## 5. Progression and screens
- An upgrade draft between regions (cards in `data/upgrades.json`). Unlocked regions and upgrades persist in localStorage.
- Screens: title, intro "breaking news" (3–4 frames), world map, pause/settings (volume), arrest, dawn summary, upgrade draft, ending, credits.

## 6. Controls
- Keyboard: WASD/arrows move, Shift dash, E interact, Esc pause. **In duels only:** J/Space attack, 1/2/3 abilities, E = escape.
- Touch: floating virtual joystick bottom-left, action buttons in a thumb arc bottom-right (≥ 48 px), safe-area insets. Landscape only; portrait shows a "rotate your phone" prompt.

## 7. Detection rules (summary; numbers live in JSON)
- Vision cone = angle + range + grid line-of-sight. Inside the cone, suspicion builds; at full suspicion the enemy is "spotted" and Wanted goes up.
- Enemy FSM: patrol → suspicious → chase → search → return.
- Noise = an event with a radius; enemies or sleepers inside it react.
- Wanted level → spawn table per region.
