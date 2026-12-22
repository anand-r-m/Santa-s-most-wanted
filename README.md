# Santa's Most Wanted

[![Santa's Most Wanted: Santa outside his cabin at night](public/og-image.png)](https://anand-r-m.github.io/Santa-s-most-wanted/)

**[▶ Play it in your browser](https://anand-r-m.github.io/Santa-s-most-wanted/)** (desktop or phone, nothing to install)

The Global Anti-Santa Taskforce (G.A.S.T.) wants Santa for trespassing and undeclared income. It's Christmas Eve, and he still has to deliver every gift before dawn.

Sneak past tax agents, slide down chimneys, read each kid's letter and leave the right gift without waking anyone. If an agent catches you, fight your way out with a candy cane. At the North Pole, Krampus has impounded your sleigh.

| | |
|---|---|
| ![The snowy village](docs/screens/readme/village.jpg) | ![Inside a house](docs/screens/readme/house.jpg) |
| ![The Kerala backwaters](docs/screens/readme/kerala.jpg) | ![The Krampus fight](docs/screens/readme/krampus.jpg) |

## What's in it

- **Four regions:** a snowy village, big-city rooftops, the Kerala backwaters and the North Pole.
- **Stealth outside and inside:** agents, drones and searchlights outdoors; sleeping kids, squeaky toys and a patrolling parent indoors.
- **One-on-one duels** with dodges, abilities and a super move, and a three-phase boss.
- **Riddle locks, upgrades** between regions, and Easy, Normal and Hard.

## Controls

| | Keyboard and mouse | Phone (hold it sideways) |
|---|---|---|
| Move | WASD or arrow keys | Drag on the left |
| Dash | Shift | DASH |
| Use a chimney, letter or tree | E | USE |
| Tiptoe or walk indoors | C to switch | Light or full push on the stick |
| Attack (duels) | Click, J or Space | HIT |
| Abilities (duels) | 1, 2, 3 | 1, 2, 3 |
| Christmas Spirit super (duels) | Q or right-click | The glowing button |
| Pause | Esc | II |

## How it was made

Built for the 72-hour "Slop and Drop" jam. The code was written by Claude Code (AI), with a human making the decisions and playtesting.

It uses TypeScript, [Three.js](https://threejs.org), [Howler.js](https://howlerjs.com) and Vite, with no game engine. Levels, enemies, difficulty and text live in JSON files under `src/data/`.

## Run it yourself

You need [Node.js](https://nodejs.org) 22 or newer.

```sh
npm install
npm run dev     # then open the address it prints
npm run test    # unit tests
npm run build   # production build in dist/
```

## Credits

- **3D models, sound effects and jingles:** [Kenney](https://kenney.nl) (CC0)
- **Music:** 3xBlast, Bobjt, MintoDog, congusbongus, zesona and SkyleTheFrench on [OpenGameArt](https://opengameart.org) (CC0)
- **Fonts:** Lilita One, Nunito, Special Elite, Courier Prime and Gochi Hand (SIL Open Font License)

The full list with links is in [docs/CREDITS.md](docs/CREDITS.md).
