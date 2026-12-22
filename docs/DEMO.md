# 60-second demo

Live: https://anand-r-m.github.io/Santa-s-most-wanted/

## Before you start (2 minutes)
- [ ] Open three tabs and let each finish loading (the last two are short cuts into the game):
  1. `https://anand-r-m.github.io/Santa-s-most-wanted/` (home screen)
  2. `…/?level=r3_kerala` (the Kerala night)
  3. `…/?level=r4_pole` (the North Pole)
- [ ] In tab 1: Settings → difficulty **Easy**, music and effects up. Click PLAY once and skip the news intro, then come back to the home screen.
- [ ] Click once inside every tab: browsers only play sound after a click. Leave tabs 2 and 3 paused (Esc).
- [ ] Browser zoom 100 %, notifications off, laptop plugged in, no other heavy tabs. F or the corner button = fullscreen.
- [ ] On a phone: hold it sideways, silent switch off, brightness up. Add the page to the home screen for full screen.

## The minute
| Time | Do | Say |
|---|---|---|
| 0:00 | Tab 1, home screen, PLAY | "The Anti-Santa Taskforce, G.A.S.T., wants Santa for trespassing and undeclared income. He still has to deliver every gift before dawn." |
| 0:08 | Follow the nearest gold arrow; wait for a cone to turn away, then cross | "The cones are what G.A.S.T. agents see. The red marks show who is hunting you." |
| 0:18 | **E** at the chimney with the glowing gift | "Every house is a small stealth puzzle." |
| 0:22 | Read the letter by the bed, choose the matching gift at the tree | "The kid's letter only hints at the right gift. Noise wakes the kid, and a parent is walking around." |
| 0:38 | Back up the chimney | "One down." |
| 0:42 | Tab 2, Esc: join the carol singers (they hide you) | "Each region has its own look and rules: rooftops, canals, the North Pole." |
| 0:48 | Tab 3, Esc: let an agent catch you; dodge once with Shift, hit three times | "Getting caught isn't the end: you fight your way out." |
| 0:57 | Stop | "And at the end, Krampus has your sleigh. It runs in any browser, phones too." |

## If something goes wrong
- **Caught by a parent in tab 1:** say "that's the arrest report", choose retry, go on with tab 2.
- **Sound is missing:** click inside the page once.
- **It stutters:** wait a few seconds. The game lowers its resolution by itself.
- **No internet:** `npm run build && npx vite preview`, then open the address it prints.

## Phone check (5 minutes, on a real phone)
- [ ] Turning the phone upright shows "rotate", turning it back continues.
- [ ] Stick, DASH and USE react at once; nothing in the HUD overlaps, also inside a house.
- [ ] Sound plays after the first tap, and comes back after switching apps.
- [ ] `?debug=1&level=r3_kerala` (the heaviest region) shows 30+ FPS. The "resolution" line shows whether the game had to lower it.
- [ ] Reloading the page keeps the progress.
