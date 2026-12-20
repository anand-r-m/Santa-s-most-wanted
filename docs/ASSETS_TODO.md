# Assets: missing or to verify

- **Kerala / Indian architecture**: none in any CC0 pack used. Workaround: recolour/modify city-kit-suburban houses (bright paint colours), nature `tree_palm*` for coconut palms, procedural tiled roofs / houseboat / church. By hand: search Sketchfab (filter CC0/downloadable), Poly Pizza (CC0 filter) https://poly.pizza, Quaternius https://quaternius.com (CC0), itch.io.
- **Rooftop details (AC units, antennas, water tower)** : city-kit-commercial has none as separate models (only awnings/parasols; skyscrapers carry details baked in). Build procedurally.
- **Santa-specific items** (sack, hat, beard, suit): none; build as accessories on character `head`/`torso` nodes or tint the `colormap` material.
- **Animations**: Mini Characters have 32 clips but no "sneak/crouch-walk" loop (`crouch` is a 0.17 s pose) and no "carry" loop; use `crouch` pose plus walk speed scaling, or `holding-both` + `walk` blended. Reindeer (holiday/reindeer.glb) is static.
- **Music moods were not auditioned**: titles/BPM only. Listen once and reassign village/chase/title/boss. No CC0 boss, city or Kerala-flavoured tracks were found (searched keys christmas, winter, snow with type=music, license=CC0). Dramatic Cinema (https://opengameart.org/content/dramatic-cinema, CC0) was found but skipped (38 MB WAV); re-encode it if a boss theme is wanted. Snow City Theme (https://opengameart.org/content/snow-city-theme, CC0, mp3) was also skipped for the city level; fetch if wanted.
- **Jingle roles unverified**: 6 Kenney jingles in audio/music/jingle_*.ogg are mapped to win/lose by guess.
- **Ambient loops** (wind, crowd, traffic, Kerala backwaters) are not covered; synthesize with WebAudio or fetch from https://freesound.org (filter CC0).
- **Blocky Characters** pack downloaded for comparison only; not shipped (Mini Characters are rigged and animated).
- **FBX/OBJ-only models**: none skipped; every shipped model had a GLB.
- **Textures not downsized**: the particle sprites were downscaled to 256 px; model textures were already 512 px or smaller.
- **Non-CC0 files**: none found; all 13 Kenney packs and 8 OGA tracks verified CC0.
- **Fireplace** (interior): no pack has one. Procedural `fireplace` factory (render/procedural/a_fireplace.ts). Interior walls/floors are procedural boxes too (the Kenney furniture-kit wall pieces can't be cut to knee height).
